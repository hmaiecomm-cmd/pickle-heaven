import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ADMIN_NAV, ALIAS_PATHS, activeHref } from '@/app/admin/admin-nav'
import { can } from '@/lib/admin-permissions'
import { normalizeProductSection, PRODUCT_SECTIONS } from '@/lib/product-order-labels'

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

describe('左側導覽列：預約與訂單', () => {
  const courts = ADMIN_NAV.find((g) => g.key === 'courts')!

  test('只保留預約行事曆、場地設定、維護與封場、訂單紀錄', () => {
    assert.deepEqual(courts.items?.map((i) => i.label), ['預約行事曆', '場地設定', '維護與封場', '訂單紀錄'])
    assert.deepEqual(courts.items?.map((i) => i.href), ['/admin/schedule', '/admin/courts', '/admin/maintenance', '/admin/bookings'])
  })

  test('整個側欄都沒有商品訂單、進貨、出貨、庫存異動入口', () => {
    const labels = ADMIN_NAV.flatMap((g) => (g.items ?? []).map((i) => i.label))
    for (const bad of ['商品訂單查詢', '商品進貨管理', '商品出貨管理', '庫存異動紀錄']) assert.ok(!labels.includes(bad), bad)
    const hrefs = ADMIN_NAV.flatMap((g) => (g.items ?? []).map((i) => i.href))
    assert.ok(!hrefs.some((h) => h.includes('tab=products')), '側欄不應連到商品訂單分頁')
    assert.ok(!ADMIN_NAV.some((g) => g.label.includes('商品管理')))
  })

  test('商品上架只在系統設定', () => {
    const settings = ADMIN_NAV.find((g) => g.key === 'settings')!
    assert.ok(settings.items?.some((i) => i.href === '/admin/settings/products'))
  })

  test('商品訂單各分頁在側欄標示為「訂單紀錄」', () => {
    for (const s of ['', 'tab=products', 'tab=products&section=orders', 'tab=products&section=inbound', 'tab=products&section=outbound', 'tab=products&section=inventory']) {
      assert.equal(activeHref('/admin/bookings', s), '/admin/bookings', s)
    }
  })

  test('舊網址在側欄也標示為「訂單紀錄」', () => {
    for (const p of ['/admin/bookings/products', '/admin/product-orders', '/admin/inventory/inbound', '/admin/inventory/outbound', '/admin/inbound', '/admin/outbound']) {
      assert.equal(ALIAS_PATHS[p], '/admin/bookings', p)
      assert.equal(activeHref(p), '/admin/bookings', p)
    }
  })
})

describe('舊網址相容（轉到商品訂單內頁，不會 404）', () => {
  const cases: [string, string][] = [
    ['src/app/admin/product-orders/page.tsx', '/admin/bookings?tab=products'],
    ['src/app/admin/inventory/inbound/page.tsx', '/admin/bookings?tab=products&section=inbound'],
    ['src/app/admin/inventory/outbound/page.tsx', '/admin/bookings?tab=products&section=outbound'],
    ['src/app/admin/bookings/products/inbound/page.tsx', '/admin/bookings?tab=products&section=inbound'],
    ['src/app/admin/bookings/products/outbound/page.tsx', '/admin/bookings?tab=products&section=outbound'],
    ['src/app/admin/bookings/products/inventory/page.tsx', '/admin/bookings?tab=products&section=inventory'],
  ]
  for (const [file, target] of cases) {
    test(file, async () => {
      const mod = await import(new URL(`../${file}`, import.meta.url).href)
      await assert.rejects(async () => mod.default(), (e: { digest?: string }) => String(e.digest).includes(`;${target};`))
    })
  }
})

describe('商品訂單頁面內的分頁', () => {
  test('四個分頁：訂單列表、進貨、出貨、庫存異動', () => {
    assert.deepEqual([...PRODUCT_SECTIONS], ['orders', 'inbound', 'outbound', 'inventory'])
  })
  test('舊的 section=list 與未知值都回到訂單列表', () => {
    assert.equal(normalizeProductSection('list'), 'orders')
    assert.equal(normalizeProductSection(undefined), 'orders')
    assert.equal(normalizeProductSection('bogus'), 'orders')
    assert.equal(normalizeProductSection('inventory'), 'inventory')
  })
  test('頁面不再有上方金額統計卡片，列表仍顯示訂單金額', () => {
    const tc = src('src/app/admin/bookings/transactions-client.tsx')
    const po = src('src/app/admin/bookings/product-orders.tsx')
    for (const s of [tc, po]) {
      for (const bad of ['訂單總額', 'pendingCount', 'paidCount', 'shippedCount', 'deliveredCount']) assert.ok(!s.includes(bad), bad)
    }
    assert.ok(po.includes('訂單金額'))
    assert.ok(po.includes('付款紀錄') && po.includes('退款'))
    assert.ok(tc.includes('<InboundTab />') && tc.includes('<OutboundTab />') && tc.includes('<InventoryTab />'))
  })
})

describe('權限', () => {
  test('商品訂單需要商品權限；退款操作另需退款核准', async () => {
    assert.equal(can('SUPER_ADMIN', 'marketing'), true)
    assert.equal(can('SUPER_ADMIN', 'refund'), true)
    assert.equal(can('MANAGER', 'marketing'), false)
    assert.equal(can('ENGINEER', 'marketing'), false)
    const route = src('src/app/api/admin/product-orders/[id]/route.ts')
    assert.ok(route.includes("pagePermission('marketing')"))
    assert.ok(route.includes("can(ctx.role, 'refund')"))
    for (const f of ['product-orders/route.ts', 'purchase-orders/route.ts', 'shipments/route.ts', 'product-inventory/route.ts']) {
      assert.ok(src(`src/app/api/admin/${f}`).includes("pagePermission('marketing')"), f)
    }
  })
})

const host = process.env.TURSO_DATABASE_URL?.split('//')[1]?.split('.')[0] ?? ''
const onDev = host.includes('-dev-')

describe('商品訂單流程（開發資料庫）', { skip: onDev ? false : `只在開發資料庫執行（目前：${host || '未設定'}）` }, () => {
  let prisma: typeof import('@/lib/db').prisma
  let P: typeof import('@/server/product-orders-admin')
  const tag = `ZZTEST${Date.now().toString(36)}`
  const ids = { category: '', product: '', order: '', order2: '' }
  const actor = 'test-runner'

  before(async () => {
    ;({ prisma } = await import('@/lib/db'))
    P = await import('@/server/product-orders-admin')
    const venue = await prisma.venue.findFirstOrThrow({ where: { active: true }, select: { id: true } })
    const user = await prisma.user.findFirstOrThrow({ select: { id: true } })
    const cat = await prisma.productCategory.create({ data: { name: `${tag}分類`, venueId: venue.id } })
    const product = await prisma.product.create({
      data: { code: `${tag}-P`, sku: `${tag}-SKU`, name: `${tag} 測試球`, price: 300, venueId: venue.id, categoryId: cat.id, inventory: { create: { currentQuantity: 10, availableQuantity: 10 } } },
    })
    const mk = (suffix: string) =>
      prisma.productOrder.create({
        data: {
          code: `${tag}-${suffix}`, userId: user.id, venueId: venue.id, subtotal: 600, total: 600, recipientName: '測試收件人', recipientPhone: '0900000000', recipientAddress: '測試地址',
          items: { create: [{ productId: product.id, productName: product.name, productSku: product.sku, quantity: 2, unitPrice: 300, subtotal: 600 }] },
          payments: { create: [{ method: 'CREDIT_CARD', amount: 600 }] },
        },
      })
    Object.assign(ids, { category: cat.id, product: product.id, order: (await mk('A')).id, order2: (await mk('B')).id })
  })

  after(async () => {
    if (!prisma) return
    const orderIds = [ids.order, ids.order2].filter(Boolean)
    await prisma.shipment.deleteMany({ where: { orderId: { in: orderIds } } })
    await prisma.productOrder.deleteMany({ where: { id: { in: orderIds } } })
    await prisma.auditLog.deleteMany({ where: { target: { in: orderIds.map((i) => `product-order:${i}`) } } })
    if (ids.product) await prisma.product.delete({ where: { id: ids.product } })
    if (ids.category) await prisma.productCategory.delete({ where: { id: ids.category } })
  })

  const stock = async () => (await prisma.productInventory.findUniqueOrThrow({ where: { productId: ids.product } })).currentQuantity
  const order = () => prisma.productOrder.findUniqueOrThrow({ where: { id: ids.order } })

  test('付款 → 處理 → 建立出貨 → 出貨扣庫存 → 完成', async () => {
    await assert.rejects(P.runProductOrderAction(ids.order, { action: 'START_PROCESSING' }, actor), /只有已付款/)
    await P.runProductOrderAction(ids.order, { action: 'MARK_PAID' }, actor)
    assert.equal((await order()).paymentStatus, 'SUCCESS')
    await P.runProductOrderAction(ids.order, { action: 'START_PROCESSING' }, actor)
    await P.runProductOrderAction(ids.order, { action: 'CREATE_SHIPMENT', shippingCompany: '黑貓宅配' }, actor)
    await assert.rejects(P.runProductOrderAction(ids.order, { action: 'CREATE_SHIPMENT' }, actor), /已經建立過/)
    await P.runProductOrderAction(ids.order, { action: 'UPDATE_RECIPIENT', recipientName: '改名收件人', recipientPhone: '0911111111', recipientAddress: '新地址', shippingMethod: '黑貓宅配' }, actor)
    assert.equal(await stock(), 10)
    await P.runProductOrderAction(ids.order, { action: 'MARK_SHIPPED', trackingNumber: 'T123' }, actor)
    assert.equal(await stock(), 8, '出貨扣 2 件')
    await assert.rejects(P.runProductOrderAction(ids.order, { action: 'UPDATE_RECIPIENT', recipientName: 'x', recipientPhone: 'x', recipientAddress: 'x' }, actor), /已出貨/)
    await P.runProductOrderAction(ids.order, { action: 'MARK_DELIVERED' }, actor)
    const o = await order()
    assert.equal(o.status, 'DELIVERED')
    assert.equal(o.recipientName, '改名收件人')
  })

  test('退款：金額檢查、完成退款並回補庫存', async () => {
    await assert.rejects(P.runProductOrderAction(ids.order, { action: 'REQUEST_REFUND', amount: 9999, reason: '測試' }, actor), /不可超過/)
    await P.runProductOrderAction(ids.order, { action: 'REQUEST_REFUND', amount: 600, reason: '商品退回' }, actor)
    assert.equal((await order()).status, 'REFUND_PENDING')
    const refund = await prisma.productRefund.findFirstOrThrow({ where: { orderId: ids.order } })
    await P.runProductOrderAction(ids.order, { action: 'COMPLETE_REFUND', refundId: refund.id, transactionId: 'R-1', restock: true }, actor)
    const o = await order()
    assert.equal(o.status, 'REFUNDED')
    assert.equal(o.paymentStatus, 'REFUNDED')
    assert.equal(await stock(), 10, '退款回補 2 件')
  })

  test('明細含付款、退款、出貨、庫存異動與操作紀錄', async () => {
    await P.runProductOrderAction(ids.order, { action: 'ADD_NOTE', note: '客人要求週末送達' }, actor)
    const d = (await P.getProductOrderDetail(ids.order))!
    assert.equal(d.payments.length, 1)
    assert.equal(d.payments[0].status, 'SUCCESS')
    assert.equal(d.refunds[0].status, 'COMPLETED')
    assert.equal(d.shipment?.status, 'DELIVERED')
    assert.deepEqual(d.inventoryTx.map((t) => t.type).sort(), ['ADJUSTMENT', 'OUTBOUND'])
    const actions = d.logs.map((l) => l.action)
    for (const a of ['MARK_PAID', 'START_PROCESSING', 'CREATE_SHIPMENT', 'UPDATE_RECIPIENT', 'MARK_SHIPPED', 'MARK_DELIVERED', 'REQUEST_REFUND', 'COMPLETE_REFUND', 'ADD_NOTE']) assert.ok(actions.includes(`PRODUCT_ORDER_${a}`), a)
    assert.equal(d.items[0].product?.category?.name, `${tag}分類`)
  })

  test('已付款訂單取消時自動建立退款申請；不能再取消', async () => {
    await P.runProductOrderAction(ids.order2, { action: 'MARK_PAID' }, actor)
    await assert.rejects(P.runProductOrderAction(ids.order2, { action: 'CANCEL', reason: '' }, actor), /取消原因/)
    await P.runProductOrderAction(ids.order2, { action: 'CANCEL', reason: '客人取消' }, actor)
    const o = await prisma.productOrder.findUniqueOrThrow({ where: { id: ids.order2 }, include: { refunds: true } })
    assert.equal(o.status, 'REFUND_PENDING')
    assert.equal(o.refunds[0].amount, 600)
    await assert.rejects(P.runProductOrderAction(ids.order2, { action: 'CANCEL', reason: '再取消' }, actor), /不能取消/)
    await P.runProductOrderAction(ids.order2, { action: 'COMPLETE_REFUND', refundId: o.refunds[0].id }, actor)
    assert.equal((await prisma.productOrder.findUniqueOrThrow({ where: { id: ids.order2 } })).status, 'REFUNDED')
    assert.equal(await stock(), 10, '未出貨的取消不動庫存')
  })

  test('列表 API 的查詢仍回傳訂單金額與狀態（資料格式不變）', async () => {
    const rows = await prisma.productOrder.findMany({ where: { code: { startsWith: tag } }, include: { user: { select: { id: true, displayName: true, email: true } }, items: true } })
    assert.equal(rows.length, 2)
    for (const r of rows) assert.equal(r.total, 600)
  })
})
