import 'server-only'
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

export async function createProduct(ctxVenueId: string | null, input: Record<string, unknown>) {
  const venueId = await resolveVenueId(ctxVenueId)
  const name = text(input.name, '商品名稱')
  const sku = text(input.sku, 'SKU', 50)
  const categoryId = await assertCategory(input.categoryId)
  const price = money(input.price, '售價')
  const msrp = optionalMoney(input.msrp, '原價')
  const stock = optionalMoney(input.initialStock, '期初庫存') ?? 0
  await assertSkuFree(sku)

  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const code = `PD-${date}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`

  return prisma.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: { code, name, sku, categoryId, price, msrp, description: optionalText(input.description), venueId, status: 'INACTIVE' },
    })
    const inventory = await tx.productInventory.create({
      data: { productId: product.id, currentQuantity: stock, availableQuantity: stock },
    })
    if (stock > 0) {
      await tx.inventoryTransaction.create({
        data: { inventoryId: inventory.id, type: 'ADJUSTMENT', quantity: stock, balanceAfter: stock, note: '建立商品時的期初庫存' },
      })
    }
    return tx.product.findUniqueOrThrow({ where: { id: product.id }, include: { images: true, inventory: true } })
  })
}

export async function updateProduct(id: string, input: Record<string, unknown>) {
  const data: Record<string, unknown> = {}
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
  if ('published' in input) {
    const on = input.published === true
    Object.assign(data, { published: on, visible: on, status: on ? 'ACTIVE' : 'INACTIVE' })
  }
  return prisma.product.update({ where: { id }, data, include: { images: { orderBy: { sortOrder: 'asc' } }, inventory: true } })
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
