import 'server-only'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'

export class ProductInputError extends Error {}

export async function resolveVenueId(ctxVenueId: string | null): Promise<string> {
  if (ctxVenueId) return ctxVenueId
  const venue = await prisma.venue.findFirst({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true } })
  if (!venue) throw new ProductInputError('尚未建立場館，無法新增商品')
  return venue.id
}

function text(v: unknown, label: string, max = 100): string {
  const s = typeof v === 'string' ? v.trim() : ''
  if (!s) throw new ProductInputError(`請填寫${label}`)
  if (s.length > max) throw new ProductInputError(`${label}最多 ${max} 個字`)
  return s
}

function optionalText(v: unknown, max = 2000): string | null {
  if (v === undefined || v === null) return null
  const s = String(v).trim()
  if (s.length > max) throw new ProductInputError(`描述最多 ${max} 個字`)
  return s || null
}

function money(v: unknown, label: string): number {
  const n = typeof v === 'number' ? v : Number(v)
  if (!Number.isInteger(n) || n < 0 || n > 10_000_000) throw new ProductInputError(`${label}需為 0 以上的整數`)
  return n
}

function optionalMoney(v: unknown, label: string): number | null {
  if (v === undefined || v === null || v === '') return null
  return money(v, label)
}

export async function listCategories(venueId: string | null) {
  return prisma.productCategory.findMany({
    where: venueId ? { venueId } : {},
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    include: { _count: { select: { products: true } } },
  })
}

export async function createCategory(ctxVenueId: string | null, input: { name?: unknown }) {
  const venueId = await resolveVenueId(ctxVenueId)
  const name = text(input.name, '分類名稱', 30)
  const dup = await prisma.productCategory.findFirst({ where: { venueId, name } })
  if (dup) throw new ProductInputError('已有同名分類')
  const last = await prisma.productCategory.findFirst({ where: { venueId }, orderBy: { sortOrder: 'desc' }, select: { sortOrder: true } })
  return prisma.productCategory.create({ data: { name, venueId, sortOrder: (last?.sortOrder ?? 0) + 1 } })
}

export async function renameCategory(id: string, input: { name?: unknown }) {
  const name = text(input.name, '分類名稱', 30)
  const cat = await prisma.productCategory.findUnique({ where: { id } })
  if (!cat) throw new ProductInputError('分類不存在')
  const dup = await prisma.productCategory.findFirst({ where: { venueId: cat.venueId, name, NOT: { id } } })
  if (dup) throw new ProductInputError('已有同名分類')
  return prisma.productCategory.update({ where: { id }, data: { name } })
}

export async function deleteCategory(id: string) {
  const count = await prisma.product.count({ where: { categoryId: id } })
  if (count > 0) throw new ProductInputError(`此分類還有 ${count} 個商品，請先移到其他分類`)
  await prisma.productCategory.delete({ where: { id } })
}

async function assertCategory(categoryId: unknown): Promise<string> {
  const id = text(categoryId, '商品分類')
  const cat = await prisma.productCategory.findUnique({ where: { id }, select: { id: true } })
  if (!cat) throw new ProductInputError('商品分類不存在')
  return id
}

async function assertSkuFree(sku: string, exceptId?: string) {
  const dup = await prisma.product.findFirst({ where: { sku, ...(exceptId ? { NOT: { id: exceptId } } : {}) }, select: { id: true } })
  if (dup) throw new ProductInputError('SKU 已被其他商品使用')
}

/* ─────────────────────────── 商品來源（自有／供應商／聯盟導流） ─────────────────────────── */

const SOURCE_TYPES = ['OWN', 'SUPPLIER', 'AFFILIATE'] as const
type SourceType = (typeof SOURCE_TYPES)[number]
const FLAGS = ['showThirdPartyShippingLabel', 'showSupplierName', 'autoDelistOnLowStock', 'autoDelistOnSupplierDelist', 'priceChangeRequiresReview', 'autoSyncStock'] as const

function optionalShort(v: unknown, label: string, max: number): string | null {
  if (v === undefined || v === null) return null
  const s = String(v).trim()
  if (s.length > max) throw new ProductInputError(`${label}最多 ${max} 個字`)
  return s || null
}

function optionalInt(v: unknown, label: string, min: number, max: number): number | null {
  if (v === undefined || v === null || v === '') return null
  const n = typeof v === 'number' ? v : Number(v)
  if (!Number.isInteger(n) || n < min || n > max) throw new ProductInputError(`${label}需為 ${min}～${max} 的整數`)
  return n
}

/**
 * 解析來源相關欄位。`current` 為更新前的值，用來檢查「改完之後」的整體是否合法
 * （例如只改 sourceType 為 SUPPLIER 但沒帶 supplierId 時，沿用原本的 supplierId）。
 */
async function parseSource(input: Record<string, unknown>, current?: { sourceType: SourceType; supplierId: string | null; externalUrl: string | null }) {
  const d: Record<string, unknown> = {}
  if ('sourceType' in input) {
    if (!SOURCE_TYPES.includes(input.sourceType as SourceType)) throw new ProductInputError('商品來源不正確')
    d.sourceType = input.sourceType
  }
  if ('supplierId' in input) d.supplierId = optionalShort(input.supplierId, '供應商', 40)
  if ('externalProductId' in input) d.externalProductId = optionalShort(input.externalProductId, '外部商品編號', 100)
  if ('externalVariantId' in input) d.externalVariantId = optionalShort(input.externalVariantId, '外部規格編號', 100)
  if ('externalUrl' in input) {
    const u = optionalShort(input.externalUrl, '供應商商品連結', 500)
    if (u && !/^https?:\/\//i.test(u)) throw new ProductInputError('供應商商品連結必須是 http 或 https 網址')
    d.externalUrl = u
  }
  if ('supplierCost' in input) d.supplierCost = optionalMoney(input.supplierCost, '供應商成本價')
  if ('commissionRateOverride' in input) d.commissionRateOverride = optionalInt(input.commissionRateOverride, '佣金比例（萬分比）', 0, 10_000)
  if ('estimatedShipDays' in input) d.estimatedShipDays = optionalInt(input.estimatedShipDays, '預計出貨天數', 0, 365)
  for (const f of FLAGS) if (f in input) d[f] = input[f] === true

  const sourceType = (d.sourceType ?? current?.sourceType ?? 'OWN') as SourceType
  const supplierId = (('supplierId' in d ? d.supplierId : current?.supplierId) ?? null) as string | null
  const externalUrl = (('externalUrl' in d ? d.externalUrl : current?.externalUrl) ?? null) as string | null
  if (sourceType === 'OWN') {
    if ('sourceType' in d) d.supplierId = null
  } else {
    if (sourceType === 'SUPPLIER' && !supplierId) throw new ProductInputError('供應商商品請選擇供應商')
    if (sourceType === 'AFFILIATE' && !externalUrl) throw new ProductInputError('聯盟導流商品請填寫導流連結')
    if (supplierId) {
      const s = await prisma.supplier.findUnique({ where: { id: supplierId }, select: { status: true } })
      if (!s) throw new ProductInputError('供應商不存在')
      if (s.status === 'TERMINATED') throw new ProductInputError('此供應商已結束合作')
    }
  }
  return d
}

type Tx = Prisma.TransactionClient

/**
 * 驗證新商品輸入（只讀，放在交易外：遠端資料庫每次查詢都有往返延遲，放進交易容易超過 5 秒上限）。
 * 供應商商品導入審核也走這裡，確保驗證規則一致。
 */
export async function prepareProduct(venueId: string, input: Record<string, unknown>) {
  const name = text(input.name, '商品名稱')
  const sku = text(input.sku, 'SKU', 50)
  const categoryId = await assertCategory(input.categoryId)
  const price = money(input.price, '售價')
  const msrp = optionalMoney(input.msrp, '原價')
  const stock = optionalMoney(input.initialStock, '期初庫存') ?? 0
  const source = await parseSource(input)
  await assertSkuFree(sku)
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const code = `PD-${date}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
  return {
    data: { code, name, sku, categoryId, price, msrp, description: optionalText(input.description), venueId, status: 'INACTIVE', ...source } as Prisma.ProductUncheckedCreateInput,
    stock,
    stockNote: typeof input.initialStockNote === 'string' ? input.initialStockNote : '建立商品時的期初庫存',
  }
}

/** 寫入商品＋庫存（呼叫端負責交易） */
export async function insertProduct(tx: Tx, prepared: Awaited<ReturnType<typeof prepareProduct>>) {
  const { data, stock, stockNote } = prepared
  const product = await tx.product.create({ data })
  const inventory = await tx.productInventory.create({
    data: { productId: product.id, currentQuantity: stock, availableQuantity: stock },
  })
  if (stock > 0) {
    await tx.inventoryTransaction.create({
      data: { inventoryId: inventory.id, type: 'ADJUSTMENT', quantity: stock, balanceAfter: stock, note: stockNote },
    })
  }
  return tx.product.findUniqueOrThrow({ where: { id: product.id }, include: { images: true, inventory: true } })
}

export async function createProduct(ctxVenueId: string | null, input: Record<string, unknown>) {
  const venueId = await resolveVenueId(ctxVenueId)
  const prepared = await prepareProduct(venueId, input)
  return prisma.$transaction((tx) => insertProduct(tx, prepared))
}

export async function updateProduct(id: string, input: Record<string, unknown>) {
  const current = await prisma.product.findUnique({ where: { id }, select: { sourceType: true, supplierId: true, externalUrl: true, supplierReviewStatus: true, published: true } })
  if (!current) throw new ProductInputError('商品不存在')
  const data: Record<string, unknown> = await parseSource(input, current)
  if ('name' in input) data.name = text(input.name, '商品名稱')
  if ('sku' in input) {
    const sku = text(input.sku, 'SKU', 50)
    await assertSkuFree(sku, id)
    data.sku = sku
  }
  if ('categoryId' in input) data.categoryId = await assertCategory(input.categoryId)
  if ('price' in input) data.price = money(input.price, '售價')
  if ('msrp' in input) data.msrp = optionalMoney(input.msrp, '原價')
  if ('description' in input) data.description = optionalText(input.description)
  // 以「改完之後」是否上架判斷，避免把已上架商品改成供應商來源而繞過限制
  const willBePublished = 'published' in input ? input.published === true : current.published
  if (willBePublished) assertCanPublish((data.sourceType as SourceType | undefined) ?? current.sourceType, current.supplierReviewStatus)
  if ('published' in input) {
    const on = input.published === true
    Object.assign(data, { published: on, visible: on, status: on ? 'ACTIVE' : 'INACTIVE' })
  }
  return prisma.product.update({ where: { id }, data, include: { images: { orderBy: { sortOrder: 'asc' } }, inventory: true } })
}

/**
 * 供應商／聯盟商品暫不允許上架：目前結帳只會建立平台自己的訂單，
 * 不會通知供應商出貨，也沒有導流按鈕，上架後顧客付了錢卻沒人出貨。
 * 前台顯示（第二階段）與代下單（第三階段）完成後再放行。
 */
function assertCanPublish(sourceType: SourceType, reviewStatus: string) {
  if (sourceType === 'OWN') return
  if (reviewStatus !== 'APPROVED') throw new ProductInputError('此商品尚未通過審核，不能上架')
  throw new ProductInputError('供應商／聯盟導流商品目前還不能上架：前台顯示與自動傳單給供應商尚未完成，上架後顧客下單不會有人出貨')
}

export async function deleteProduct(id: string) {
  const used = await prisma.product.findUnique({
    where: { id },
    select: { _count: { select: { orderItems: true, purchaseItems: true, shipmentItems: true } } },
  })
  if (!used) throw new ProductInputError('商品不存在')
  const { orderItems, purchaseItems, shipmentItems } = used._count
  if (orderItems + purchaseItems + shipmentItems > 0) throw new ProductInputError('此商品已有訂單或進出貨紀錄，不能刪除，請改為下架')
  await prisma.product.delete({ where: { id } })
}
