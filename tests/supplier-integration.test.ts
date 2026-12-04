import { after, before, beforeEach, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

process.env.SUPPLIER_ENCRYPTION_KEY ??= 'a'.repeat(64)
process.env.SUPPLIER_API_BACKOFF_MS = '5'

const host = process.env.TURSO_DATABASE_URL?.split('//')[1]?.split('.')[0] ?? ''

/**
 * 假供應商 API：Bearer GOOD-KEY 才放行；可設定接下來幾次回 503 以測試重試。
 */
const fake = {
  products: [] as unknown[],
  failNext: 0,
  calls: 0,
  reset() {
    this.products = []
    this.failNext = 0
    this.calls = 0
  },
}

describe('第三方供應商第一階段：供應商管理 → 授權 → 商品同步 → 審核（開發資料庫）', { skip: host.includes('-dev-') ? false : `只在開發資料庫執行（目前：${host || '未設定'}）` }, () => {
  let prisma: typeof import('@/lib/db').prisma
  let admin: typeof import('@/server/supplier-admin')
  let integ: typeof import('@/server/supplier-integration')
  let products: typeof import('@/server/product-admin')
  let server: Server
  let baseUrl = ''
  const tag = `ZZSUP${Date.now().toString(36)}`
  const supplierIds: string[] = []
  let categoryId = ''

  before(async () => {
    ;({ prisma } = await import('@/lib/db'))
    admin = await import('@/server/supplier-admin')
    integ = await import('@/server/supplier-integration')
    products = await import('@/server/product-admin')
    server = createServer((req, res) => {
      fake.calls++
      res.setHeader('Content-Type', 'application/json')
      if (req.headers.authorization !== 'Bearer GOOD-KEY') {
        res.statusCode = 401
        return res.end(JSON.stringify({ error: 'invalid api key' }))
      }
      if (fake.failNext > 0) {
        fake.failNext--
        res.statusCode = 503
        return res.end(JSON.stringify({ error: 'busy' }))
      }
      const url = new URL(req.url ?? '/', 'http://x')
      if (url.pathname !== '/v1/products') {
        res.statusCode = 404
        return res.end('{}')
      }
      const limit = Number(url.searchParams.get('limit') ?? 0)
      res.end(JSON.stringify({ products: limit ? fake.products.slice(0, limit) : fake.products }))
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`
    categoryId = (await products.createCategory(null, { name: `${tag}球拍` })).id
  })

  after(async () => {
    server?.close()
    if (!prisma) return
    const imported = await prisma.product.findMany({ where: { supplierId: { in: supplierIds } }, select: { id: true } })
    await prisma.product.deleteMany({ where: { id: { in: imported.map((p) => p.id) } } })
    await prisma.product.deleteMany({ where: { sku: { startsWith: tag } } })
    await prisma.auditLog.deleteMany({ where: { target: { in: supplierIds.map((i) => `supplier:${i}`) } } })
    await prisma.supplier.deleteMany({ where: { id: { in: supplierIds } } })
    if (categoryId) await prisma.productCategory.deleteMany({ where: { id: categoryId } })
  })

  beforeEach(() => fake.reset())

  const newSupplier = async (extra: Record<string, unknown> = {}) => {
    const s = await admin.createSupplier({ name: `${tag}供應商`, apiBaseUrl: baseUrl, apiAuthType: 'API_KEY', secrets: { apiKey: 'GOOD-KEY' }, commissionRate: 1250, ...extra }, 'tester')
    supplierIds.push(s.id)
    return s
  }
  const lastLog = (supplierId: string) => prisma.supplierApiLog.findFirstOrThrow({ where: { supplierId }, orderBy: { createdAt: 'desc' } })

  test('1. 新增供應商成功；金鑰加密儲存，對外資料只看得到遮罩', async () => {
    const s = await newSupplier()
    assert.equal(s.status, 'DRAFT')
    assert.match(s.code, /^SUP-\d{8}-/)
    assert.equal(s.secrets.apiKey, '••••-KEY')
    assert.ok(!JSON.stringify(s).includes('GOOD-KEY'), '對外資料不可含金鑰明文')
    assert.ok(!('apiKeyEncrypted' in s), '對外資料不可含金鑰密文')
    const row = await prisma.supplier.findUniqueOrThrow({ where: { id: s.id } })
    assert.ok(row.apiKeyEncrypted?.startsWith('enc:v1:'))
    assert.ok(!row.apiKeyEncrypted?.includes('GOOD-KEY'))
    const audit = await prisma.auditLog.findFirst({ where: { target: `supplier:${s.id}`, action: 'SUPPLIER_CREATE' } })
    assert.ok(audit, '建立供應商要留稽核紀錄')
  })

  test('欄位驗證：統一編號、網址、佣金上限', async () => {
    await assert.rejects(admin.createSupplier({ name: 'x', taxId: '123' }, 't'), /統一編號/)
    await assert.rejects(admin.createSupplier({ name: 'x', apiBaseUrl: 'ftp://a' }, 't'), /http/)
    await assert.rejects(admin.createSupplier({ name: 'x', commissionRate: 10_001 }, 't'), /100%/)
  })

  test('2. API 認證成功：寫入成功 log、更新最後成功時間', async () => {
    const s = await newSupplier()
    const r = await integ.testConnection(s.id)
    assert.equal(r.httpStatus, 200)
    const log = await lastLog(s.id)
    assert.equal(log.success, true)
    assert.equal(log.action, 'testConnection')
    assert.ok((log.durationMs ?? -1) >= 0)
    assert.ok(!JSON.stringify(log.requestPayload).includes('GOOD-KEY'), 'log 不可記錄金鑰')
    const row = await prisma.supplier.findUniqueOrThrow({ where: { id: s.id } })
    assert.ok(row.lastSuccessAt)
    assert.equal(row.failureCount, 0)
  })

  test('3. API 認證失敗：明確錯誤、不重試、失敗次數累加', async () => {
    const s = await newSupplier()
    await admin.updateSupplier(s.id, { secrets: { apiKey: 'WRONG' } }, 'tester')
    await assert.rejects(integ.testConnection(s.id), (e: InstanceType<typeof integ.SupplierIntegrationError>) => {
      assert.equal(e.category, 'AUTH')
      assert.equal(e.httpStatus, 401)
      assert.match(e.message, /認證失敗/)
      return true
    })
    assert.equal(fake.calls, 1, '認證錯誤不應重試')
    const row = await prisma.supplier.findUniqueOrThrow({ where: { id: s.id } })
    assert.equal(row.failureCount, 1)
    assert.match(row.lastErrorMessage ?? '', /認證失敗/)
    const log = await lastLog(s.id)
    assert.equal(log.success, false)
    assert.equal(log.httpStatus, 401)
  })

  test('19. API 暫時失敗會重試（指數退避）並成功', async () => {
    const s = await newSupplier()
    fake.failNext = 2
    await integ.testConnection(s.id)
    assert.equal(fake.calls, 3)
    const log = await lastLog(s.id)
    assert.equal(log.success, true)
    assert.equal((log.requestPayload as { attempts: number }).attempts, 3)
  })

  test('20. 重試用盡後顯示明確錯誤；已授權供應商連續失敗會轉為 API 異常', async () => {
    const s = await newSupplier()
    await integ.testConnection(s.id)
    await admin.runSupplierAction(s.id, 'AUTHORIZE', 'tester')
    for (let i = 0; i < 3; i++) {
      fake.failNext = 99
      await assert.rejects(integ.testConnection(s.id), /供應商伺服器錯誤（HTTP 503/)
    }
    const row = await prisma.supplier.findUniqueOrThrow({ where: { id: s.id } })
    assert.equal(row.failureCount, 3)
    assert.equal(row.status, 'API_ERROR')
    fake.failNext = 0
    await integ.testConnection(s.id)
    assert.equal((await prisma.supplier.findUniqueOrThrow({ where: { id: s.id } })).status, 'AUTHORIZED', '恢復連線後回到已授權')
  })

  test('授權流程：未測試成功不能授權；停用與結束合作後不能呼叫', async () => {
    const s = await newSupplier()
    await assert.rejects(admin.runSupplierAction(s.id, 'AUTHORIZE', 'tester'), /測試連接/)
    await assert.rejects(integ.syncProducts(s.id, 'PRODUCTION'), /已授權/)
    await integ.testConnection(s.id)
    assert.equal((await admin.runSupplierAction(s.id, 'AUTHORIZE', 'tester')).status, 'AUTHORIZED')
    await admin.runSupplierAction(s.id, 'SUSPEND', 'tester')
    await assert.rejects(integ.testConnection(s.id), /停用/)
    const ended = await admin.runSupplierAction(s.id, 'TERMINATE', 'tester')
    assert.equal(ended.status, 'TERMINATED')
    assert.equal(ended.active, false, '結束合作只標記，不刪除資料')
    assert.ok(await prisma.supplier.findUnique({ where: { id: s.id } }))
  })

  test('沒有 API 的供應商（導流／人工）不能自動呼叫', async () => {
    const s = await newSupplier({ integrationMode: 'AFFILIATE' })
    await assert.rejects(integ.testConnection(s.id), /沒有 API 串接/)
    assert.equal(fake.calls, 0)
  })

  test('4. 商品從供應商同步到導入佇列（不直接建立商品）；格式錯誤列出原因；供應商刪除的商品會被標記', async () => {
    const s = await newSupplier()
    fake.products = [
      { id: 'P1', name: '碳纖維球拍', cost: 1800, stock: 12, images: ['https://img.example.com/p1.jpg'], brand: 'Joola' },
      { id: 'P2', variantId: 'RED', title: '匹克球（紅）', price: '90', quantity: 300 },
      { name: '沒有編號' },
    ]
    const r = await integ.syncProducts(s.id)
    assert.deepEqual({ fetched: r.fetched, created: r.created, updated: r.updated }, { fetched: 3, created: 2, updated: 0 })
    assert.equal(r.failed.length, 1)
    assert.match(r.failed[0].reason, /編號/)
    const rows = await prisma.supplierProductImport.findMany({ where: { supplierId: s.id }, orderBy: { externalProductId: 'asc' } })
    assert.equal(rows.length, 2)
    assert.equal(rows[0].status, 'PENDING_REVIEW')
    assert.equal(rows[0].supplierCost, 1800)
    assert.equal(rows[1].externalVariantId, 'RED')
    assert.equal(rows[1].supplierStock, 300)
    assert.equal(await prisma.product.count({ where: { supplierId: s.id } }), 0, '同步不可直接建立商品')
    assert.ok((await prisma.supplier.findUniqueOrThrow({ where: { id: s.id } })).lastSyncAt)

    fake.products = [{ id: 'P1', name: '碳纖維球拍', cost: 1700, stock: 10 }]
    const again = await integ.syncProducts(s.id)
    assert.equal(again.updated, 1)
    assert.equal(again.markedDeleted, 1)
    const p1 = await prisma.supplierProductImport.findFirstOrThrow({ where: { supplierId: s.id, externalProductId: 'P1' } })
    assert.equal(p1.supplierCost, 1700, '重同步更新快照，不重複建立')
    const p2 = await prisma.supplierProductImport.findFirstOrThrow({ where: { supplierId: s.id, externalProductId: 'P2' } })
    assert.equal(p2.status, 'SUPPLIER_DELETED')
  })

  test('5. 審核通過才建立商品（草稿、供應商來源、帶入成本與圖片）；供應商商品目前不能上架', async () => {
    const s = await newSupplier()
    fake.products = [{ id: 'R1', name: '球拍袋', cost: 500, stock: 7, images: ['https://img.example.com/r1.jpg'] }]
    await integ.syncProducts(s.id)
    const imp = await prisma.supplierProductImport.findFirstOrThrow({ where: { supplierId: s.id } })

    await assert.rejects(admin.approveImport(imp.id, { price: 990 }, null, 'tester'), /分類/)
    assert.equal((await prisma.supplierProductImport.findUniqueOrThrow({ where: { id: imp.id } })).status, 'PENDING_REVIEW', '失敗時不改狀態')

    const p = await admin.approveImport(imp.id, { categoryId, price: 990 }, null, 'tester')
    assert.equal(p.sourceType, 'SUPPLIER')
    assert.equal(p.supplierId, s.id)
    assert.equal(p.externalProductId, 'R1')
    assert.equal(p.supplierCost, 500)
    assert.equal(p.price, 990)
    assert.equal(p.published, false)
    assert.equal(p.showThirdPartyShippingLabel, true)
    assert.equal(p.inventory?.currentQuantity, 7)
    assert.equal((await prisma.productImage.count({ where: { productId: p.id, isCover: true } })), 1)
    const after = await prisma.supplierProductImport.findUniqueOrThrow({ where: { id: imp.id } })
    assert.equal(after.status, 'APPROVED')
    assert.equal(after.productId, p.id)
    assert.equal(after.reviewedBy, 'tester')

    await assert.rejects(admin.approveImport(imp.id, { categoryId, price: 990 }, null, 'tester'), /待審核/, '不可重複審核')
    await assert.rejects(products.updateProduct(p.id, { published: true }), /還不能上架/)
  })

  test('不採用：狀態改為已下架，不建立商品', async () => {
    const s = await newSupplier()
    fake.products = [{ id: 'X1', name: '不要的商品' }]
    await integ.syncProducts(s.id)
    const imp = await prisma.supplierProductImport.findFirstOrThrow({ where: { supplierId: s.id } })
    await admin.rejectImport(imp.id, '品質不符', 'tester')
    assert.equal((await prisma.supplierProductImport.findUniqueOrThrow({ where: { id: imp.id } })).status, 'DELISTED')
    assert.equal(await prisma.product.count({ where: { supplierId: s.id } }), 0)
  })

  test('商品來源欄位：供應商商品必須選供應商、聯盟商品必須有連結', async () => {
    const s = await newSupplier()
    await assert.rejects(products.createProduct(null, { name: '甲', sku: `${tag}-A`, categoryId, price: 100, sourceType: 'SUPPLIER' }), /選擇供應商/)
    await assert.rejects(products.createProduct(null, { name: '乙', sku: `${tag}-B`, categoryId, price: 100, sourceType: 'AFFILIATE' }), /導流連結/)
    const p = await products.createProduct(null, { name: '丙', sku: `${tag}-C`, categoryId, price: 100, sourceType: 'SUPPLIER', supplierId: s.id, supplierCost: 60, commissionRateOverride: 800 })
    assert.equal(p.commissionRateOverride, 800)
    const own = await products.updateProduct(p.id, { sourceType: 'OWN' })
    assert.equal(own.supplierId, null, '改回自有商品時清除供應商')
  })

  test('已上架的自有商品不能直接改成供應商／聯盟來源；下架後才可以改', async () => {
    const s = await newSupplier()
    const p = await products.createProduct(null, { name: '上架中', sku: `${tag}-PUB`, categoryId, price: 300 })
    await products.updateProduct(p.id, { published: true })
    await assert.rejects(products.updateProduct(p.id, { sourceType: 'SUPPLIER', supplierId: s.id }), /還不能上架/)
    await assert.rejects(products.updateProduct(p.id, { sourceType: 'AFFILIATE', externalUrl: 'https://example.com/x' }), /還不能上架/)
    const still = await prisma.product.findUniqueOrThrow({ where: { id: p.id } })
    assert.equal(still.sourceType, 'OWN')
    assert.equal(still.published, true)
    const renamed = await products.updateProduct(p.id, { name: '上架中改名' })
    assert.equal(renamed.name, '上架中改名', '已上架自有商品的一般編輯不受影響')
    await assert.rejects(products.updateProduct(p.id, { published: false, sourceType: 'SUPPLIER' }), /選擇供應商/)
    const off = await products.updateProduct(p.id, { published: false, sourceType: 'SUPPLIER', supplierId: s.id })
    assert.equal(off.sourceType, 'SUPPLIER')
    assert.equal(off.published, false)
  })

  test('25. 既有自有商品：新增、上架流程不受影響', async () => {
    const p = await products.createProduct(null, { name: '自有毛巾', sku: `${tag}-OWN`, categoryId, price: 200, initialStock: 5 })
    assert.equal(p.sourceType, 'OWN')
    const pub = await products.updateProduct(p.id, { published: true })
    assert.equal(pub.published, true)
    assert.equal(pub.inventory?.availableQuantity, 5)
  })
})
