import 'server-only'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'

/**
 * 商城商品、購物車與庫存的唯一規則來源。
 *
 * 庫存公式：availableQuantity = currentQuantity - reservedQuantity，每次異動都在同一個交易內重算。
 * 生命週期：建單保留（RESERVATION）→ 出貨扣除（OUTBOUND，見 product-orders-admin）
 *          → 未出貨前取消／逾時釋放（UNRESERVATION）→ 已出貨退貨回補（ADJUSTMENT）。
 */

export class ShopError extends Error {}

type Tx = Prisma.TransactionClient

export const SHOP_VISIBLE: Prisma.ProductWhereInput = { published: true }

/** 未付款商品訂單保留庫存的時間（分鐘）；逾時自動取消並釋放 */
export const PRODUCT_ORDER_HOLD_MINUTES = Number(process.env.PRODUCT_ORDER_HOLD_MINUTES ?? 24 * 60)

/* ─────────────────────────── 商品目錄 ─────────────────────────── */

const catalogInclude = {
  category: { select: { name: true } },
  inventory: { select: { availableQuantity: true } },
  images: { orderBy: [{ isCover: 'desc' as const }, { sortOrder: 'asc' as const }], select: { url: true, isCover: true } },
}

type CatalogRow = Prisma.ProductGetPayload<{ include: typeof catalogInclude }>

export interface ShopProductDTO {
  id: string
  name: string
  sku: string
  description: string | null
  imageUrl: string | null
  images: string[]
  price: number
  msrp: number | null
  categoryId: string
  categoryName: string | null
  availableQuantity: number
}

function toDTO(p: CatalogRow): ShopProductDTO {
  const images = p.images.map((i) => i.url)
  return {
    id: p.id,
    name: p.name,
    sku: p.sku,
    description: p.description,
    imageUrl: images[0] ?? p.imageUrl ?? null,
    images: images.length ? images : p.imageUrl ? [p.imageUrl] : [],
    price: p.price,
    msrp: p.msrp,
    categoryId: p.categoryId,
    categoryName: p.category?.name ?? null,
    availableQuantity: Math.max(0, p.inventory?.availableQuantity ?? 0),
  }
}

export async function listShopProducts(opts: { categoryId?: string | null; q?: string | null; page?: number; pageSize?: number } = {}) {
  const page = Math.max(1, opts.page ?? 1)
  const pageSize = Math.min(100, Math.max(1, opts.pageSize ?? 50))
  const where: Prisma.ProductWhereInput = { ...SHOP_VISIBLE }
  if (opts.categoryId) where.categoryId = opts.categoryId
  if (opts.q) where.OR = [{ name: { contains: opts.q } }, { description: { contains: opts.q } }, { sku: { contains: opts.q } }]
  const [rows, total] = await Promise.all([
    prisma.product.findMany({ where, include: catalogInclude, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.product.count({ where }),
  ])
  return { data: rows.map(toDTO), total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) }
}

export async function getShopProduct(id: string): Promise<ShopProductDTO | null> {
  const p = await prisma.product.findFirst({ where: { id, ...SHOP_VISIBLE }, include: catalogInclude })
  return p ? toDTO(p) : null
}

/* ─────────────────────────── 購物車（CartProduct） ─────────────────────────── */

export interface ShopCartItem {
  id: string
  productId: string
  name: string
  sku: string
  imageUrl: string | null
  unitPrice: number
  quantity: number
  subtotal: number
  availableQuantity: number
  problem: string | null
}

export async function getShopCart(cartToken: string | null) {
  if (!cartToken) return { items: [] as ShopCartItem[], subtotal: 0, hasProblem: false }
  const rows = await prisma.cartProduct.findMany({ where: { cartToken }, include: { product: { include: catalogInclude } }, orderBy: { createdAt: 'asc' } })
  const items: ShopCartItem[] = rows.map((r) => {
    const p = toDTO(r.product)
    const problem = !r.product.published ? '商品已下架' : p.availableQuantity < r.quantity ? `庫存不足，目前可購買 ${p.availableQuantity} 件` : null
    return { id: r.id, productId: p.id, name: p.name, sku: p.sku, imageUrl: p.imageUrl, unitPrice: p.price, quantity: r.quantity, subtotal: p.price * r.quantity, availableQuantity: p.availableQuantity, problem }
  })
  return { items, subtotal: items.reduce((n, i) => n + i.subtotal, 0), hasProblem: items.some((i) => i.problem) }
}

function qty(v: unknown): number {
  const n = Number(v)
  if (!Number.isInteger(n) || n < 1 || n > 999) throw new ShopError('數量需為 1～999 的整數')
  return n
}

async function sellable(productId: string) {
  const p = await prisma.product.findFirst({ where: { id: productId, ...SHOP_VISIBLE }, include: { inventory: true } })
  if (!p) throw new ShopError('商品不存在或已下架')
  return { product: p, available: Math.max(0, p.inventory?.availableQuantity ?? 0) }
}

export async function addToShopCart(cartToken: string, productId: string, quantity: unknown) {
  const n = qty(quantity)
  const { product, available } = await sellable(productId)
  const existing = await prisma.cartProduct.findUnique({ where: { cartToken_productId: { cartToken, productId } } })
  const next = (existing?.quantity ?? 0) + n
  if (next > available) throw new ShopError(`「${product.name}」庫存不足，可購買 ${available} 件${existing ? `（購物車已有 ${existing.quantity} 件）` : ''}`)
  await prisma.cartProduct.upsert({ where: { cartToken_productId: { cartToken, productId } }, update: { quantity: next }, create: { cartToken, productId, quantity: n } })
}

export async function setShopCartQuantity(cartToken: string, itemId: string, quantity: unknown) {
  const n = qty(quantity)
  const item = await prisma.cartProduct.findUnique({ where: { id: itemId } })
  if (!item || item.cartToken !== cartToken) throw new ShopError('購物車項目不存在')
  const { product, available } = await sellable(item.productId)
  if (n > available) throw new ShopError(`「${product.name}」庫存不足，可購買 ${available} 件`)
  await prisma.cartProduct.update({ where: { id: itemId }, data: { quantity: n } })
}

export async function removeShopCartItem(cartToken: string, itemId: string) {
  const item = await prisma.cartProduct.findUnique({ where: { id: itemId } })
  if (!item || item.cartToken !== cartToken) throw new ShopError('購物車項目不存在')
  await prisma.cartProduct.delete({ where: { id: itemId } })
}

/* ─────────────────────────── 庫存異動 ─────────────────────────── */

async function inventoryOf(tx: Tx, productId: string) {
  return tx.productInventory.findUnique({ where: { productId } })
}

/** 保留庫存：只有可用數量足夠時才成功（單一條件式 UPDATE，並發下不會超賣） */
async function reserve(tx: Tx, productId: string, productName: string, quantity: number, orderCode: string, operator: string) {
  const inv = await inventoryOf(tx, productId)
  if (!inv) throw new ShopError(`「${productName}」尚未建立庫存`)
  const r = await tx.productInventory.updateMany({
    where: { id: inv.id, availableQuantity: { gte: quantity } },
    data: { reservedQuantity: { increment: quantity }, availableQuantity: { decrement: quantity } },
  })
  if (r.count === 0) {
    const now = await inventoryOf(tx, productId)
    throw new ShopError(`「${productName}」庫存不足，目前可購買 ${Math.max(0, now?.availableQuantity ?? 0)} 件`)
  }
  const after = (await inventoryOf(tx, productId))!
  await tx.inventoryTransaction.create({
    data: { inventoryId: inv.id, type: 'RESERVATION', quantity, balanceAfter: after.currentQuantity, orderReference: orderCode, note: `訂單 ${orderCode} 下單保留`, operator },
  })
}

/** 釋放保留（未出貨的取消或逾時）；最多只釋放目前實際保留的數量 */
export async function releaseReservation(tx: Tx, order: { code: string; items: { productId: string | null; quantity: number }[] }, reason: string, operator: string) {
  for (const item of order.items) {
    if (!item.productId) continue
    const inv = await inventoryOf(tx, item.productId)
    if (!inv) continue
    const release = Math.min(inv.reservedQuantity, item.quantity)
    if (release <= 0) continue
    const reserved = inv.reservedQuantity - release
    await tx.productInventory.update({ where: { id: inv.id }, data: { reservedQuantity: reserved, availableQuantity: inv.currentQuantity - reserved } })
    await tx.inventoryTransaction.create({
      data: { inventoryId: inv.id, type: 'UNRESERVATION', quantity: release, balanceAfter: inv.currentQuantity, orderReference: order.code, note: `訂單 ${order.code} ${reason}，釋放保留`, operator },
    })
  }
}

/** 出貨扣庫存：目前數量與保留數量同時減少 */
export async function deductForShipment(tx: Tx, order: { code: string; items: { productId: string | null; quantity: number }[] }, operator: string) {
  for (const item of order.items) {
    if (!item.productId) continue
    const inv = await inventoryOf(tx, item.productId)
    if (!inv) continue
    const current = inv.currentQuantity - item.quantity
    const reserved = Math.max(0, inv.reservedQuantity - item.quantity)
    await tx.productInventory.update({ where: { id: inv.id }, data: { currentQuantity: current, reservedQuantity: reserved, availableQuantity: current - reserved } })
    await tx.inventoryTransaction.create({
      data: { inventoryId: inv.id, type: 'OUTBOUND', quantity: -item.quantity, balanceAfter: current, orderReference: order.code, note: `訂單 ${order.code} 出貨扣庫存`, operator },
    })
  }
}

/** 已出貨的退貨回補 */
export async function restockReturned(tx: Tx, order: { code: string; items: { productId: string | null; quantity: number }[] }, operator: string) {
  for (const item of order.items) {
    if (!item.productId) continue
    const inv = await inventoryOf(tx, item.productId)
    if (!inv) continue
    const current = inv.currentQuantity + item.quantity
    await tx.productInventory.update({ where: { id: inv.id }, data: { currentQuantity: current, availableQuantity: current - inv.reservedQuantity } })
    await tx.inventoryTransaction.create({
      data: { inventoryId: inv.id, type: 'ADJUSTMENT', quantity: item.quantity, balanceAfter: current, orderReference: order.code, note: `訂單 ${order.code} 退款退貨回補庫存`, operator },
    })
  }
}

/* ─────────────────────────── 建單、付款、取消、逾時 ─────────────────────────── */

function orderCode() {
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  return `SO-${d}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
}

function text(v: unknown, label: string, max: number): string {
  const s = typeof v === 'string' ? v.trim() : ''
  if (!s) throw new ShopError(`請填寫${label}`)
  if (s.length > max) throw new ShopError(`${label}最多 ${max} 個字`)
  return s
}

/**
 * 由購物車建立商品訂單：價格、品名、SKU 一律以資料庫為準，並在同一交易內保留庫存、清空購物車。
 * 重送同一請求時購物車已清空，不會建立第二筆訂單。
 */
export async function createProductOrderFromCart(userId: string, cartToken: string | null, input: { recipientName?: unknown; recipientPhone?: unknown; recipientAddress?: unknown; shippingMethod?: unknown }) {
  if (!cartToken) throw new ShopError('購物車是空的')
  const recipientName = text(input.recipientName, '收件人姓名', 50)
  const recipientPhone = text(input.recipientPhone, '收件人電話', 30)
  const recipientAddress = text(input.recipientAddress, '收件地址或取貨說明', 200)
  const shippingMethod = typeof input.shippingMethod === 'string' && input.shippingMethod.trim() ? input.shippingMethod.trim().slice(0, 50) : null
  const operator = `customer:${userId}`

  return prisma.$transaction(async (tx) => {
    const cart = await tx.cartProduct.findMany({ where: { cartToken }, include: { product: true }, orderBy: { createdAt: 'asc' } })
    if (cart.length === 0) throw new ShopError('購物車是空的')
    for (const c of cart) if (!c.product.published) throw new ShopError(`「${c.product.name}」已下架，請從購物車移除`)
    const venueId = cart[0].product.venueId
    const code = orderCode()
    for (const c of cart) await reserve(tx, c.productId, c.product.name, c.quantity, code, operator)
    const subtotal = cart.reduce((n, c) => n + c.product.price * c.quantity, 0)
    const order = await tx.productOrder.create({
      data: {
        code, userId, venueId, status: 'PENDING', paymentStatus: 'PENDING', shippingStatus: 'PENDING',
        recipientName, recipientPhone, recipientAddress, shippingMethod, subtotal, discount: 0, total: subtotal,
        items: { create: cart.map((c) => ({ productId: c.productId, productName: c.product.name, productSku: c.product.sku, quantity: c.quantity, unitPrice: c.product.price, subtotal: c.product.price * c.quantity })) },
      },
      include: { items: true },
    })
    await tx.cartProduct.deleteMany({ where: { cartToken } })
    await tx.auditLog.create({ data: { actor: operator, action: 'PRODUCT_ORDER_CREATED', target: `product-order:${order.id}`, detail: { code, total: subtotal, items: cart.length } } })
    return order
  })
}

/**
 * 標記付款成功（冪等）：只有待付款的訂單會被更新，重複的付款回呼回傳 claimed=false 且不做任何事。
 * 付款不動庫存數量——保留已在建單時完成，出貨時才正式扣除。
 */
export async function markProductOrderPaid(orderId: string, opts: { transactionId?: string | null; actor: string }) {
  return prisma.$transaction(async (tx) => {
    const now = new Date()
    const r = await tx.productOrder.updateMany({ where: { id: orderId, status: 'PENDING', paymentStatus: 'PENDING' }, data: { status: 'PAID', paymentStatus: 'SUCCESS', paidAt: now } })
    if (r.count === 0) return { claimed: false }
    const pending = await tx.productPayment.findFirst({ where: { orderId, status: 'PENDING' }, orderBy: { createdAt: 'desc' } })
    if (pending) await tx.productPayment.update({ where: { id: pending.id }, data: { status: 'SUCCESS', paidAt: now, transactionId: opts.transactionId ?? pending.transactionId } })
    return { claimed: true }
  })
}

/** 取消尚未出貨的訂單：釋放保留；已付款者建立待處理退款 */
export async function cancelProductOrder(tx: Tx, order: { id: string; code: string; status: string; paymentStatus: string; total: number; items: { productId: string | null; quantity: number }[]; refunds: { amount: number; status: string }[] }, reason: string, operator: string) {
  if (!['PENDING', 'PAID', 'PROCESSING'].includes(order.status)) throw new ShopError('已出貨、已取消或退款中的訂單不能取消')
  const paid = order.paymentStatus === 'SUCCESS'
  const r = await tx.productOrder.updateMany({
    where: { id: order.id, status: order.status as 'PENDING' | 'PAID' | 'PROCESSING' },
    data: { status: paid ? 'REFUND_PENDING' : 'CANCELLED', shippingStatus: 'CANCELLED', cancelledAt: new Date() },
  })
  if (r.count === 0) throw new ShopError('訂單狀態已變更，請重新整理')
  await releaseReservation(tx, order, '取消', operator)
  const refunded = order.refunds.filter((x) => x.status !== 'FAILED').reduce((n, x) => n + x.amount, 0)
  if (paid && order.total - refunded > 0) await tx.productRefund.create({ data: { orderId: order.id, amount: order.total - refunded, reason: `取消訂單：${reason}` } })
  return { paid }
}

/** 未付款逾時的訂單自動取消並釋放保留；可重複呼叫 */
export async function expireStaleProductOrders(now = new Date()) {
  const cutoff = new Date(now.getTime() - PRODUCT_ORDER_HOLD_MINUTES * 60_000)
  const stale = await prisma.productOrder.findMany({ where: { status: 'PENDING', paymentStatus: 'PENDING', createdAt: { lt: cutoff } }, select: { id: true }, take: 200 })
  let expired = 0
  for (const { id } of stale) {
    await prisma.$transaction(async (tx) => {
      const order = await tx.productOrder.findUnique({ where: { id }, include: { items: true } })
      if (!order || order.status !== 'PENDING' || order.paymentStatus !== 'PENDING') return
      const r = await tx.productOrder.updateMany({ where: { id, status: 'PENDING', paymentStatus: 'PENDING' }, data: { status: 'CANCELLED', shippingStatus: 'CANCELLED', cancelledAt: now } })
      if (r.count === 0) return
      await releaseReservation(tx, order, '逾時未付款', 'system:expire')
      await tx.auditLog.create({ data: { actor: 'system:expire', action: 'PRODUCT_ORDER_EXPIRED', target: `product-order:${id}`, detail: { code: order.code, holdMinutes: PRODUCT_ORDER_HOLD_MINUTES } } })
      expired++
    })
  }
  return expired
}
