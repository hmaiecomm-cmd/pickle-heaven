import 'server-only'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'

export class ProductOrderActionError extends Error {}

const auditTarget = (orderId: string) => `product-order:${orderId}`

export type ProductOrderAction =
  | { action: 'MARK_PAID' }
  | { action: 'START_PROCESSING' }
  | { action: 'CREATE_SHIPMENT'; shippingCompany?: string; trackingNumber?: string; estimatedAt?: string }
  | { action: 'MARK_SHIPPED'; shippingCompany?: string; trackingNumber?: string }
  | { action: 'MARK_DELIVERED' }
  | { action: 'CANCEL'; reason?: string }
  | { action: 'REQUEST_REFUND'; amount?: number; reason?: string }
  | { action: 'COMPLETE_REFUND'; refundId?: string; transactionId?: string; restock?: boolean }
  | { action: 'UPDATE_RECIPIENT'; recipientName?: string; recipientPhone?: string; recipientAddress?: string; shippingMethod?: string }
  | { action: 'ADD_NOTE'; note?: string }

/** 需要退款核准權限的操作；其他操作需要商品權限 */
export const REFUND_ACTIONS = new Set<ProductOrderAction['action']>(['REQUEST_REFUND', 'COMPLETE_REFUND'])

function str(v: unknown, label: string, max = 200, required = true): string {
  const s = typeof v === 'string' ? v.trim() : ''
  if (required && !s) throw new ProductOrderActionError(`請填寫${label}`)
  if (s.length > max) throw new ProductOrderActionError(`${label}最多 ${max} 個字`)
  return s
}

function shipCode() {
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  return `SHIP-${d}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
}

export async function getProductOrderDetail(id: string) {
  const order = await prisma.productOrder.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, displayName: true, phone: true, email: true, adminNote: true } },
      items: {
        orderBy: { createdAt: 'asc' },
        include: {
          product: {
            select: {
              id: true, name: true, sku: true,
              category: { select: { name: true } },
              inventory: { select: { currentQuantity: true, reservedQuantity: true, availableQuantity: true } },
              images: { orderBy: [{ isCover: 'desc' }, { sortOrder: 'asc' }], take: 1, select: { url: true } },
            },
          },
        },
      },
      payments: { orderBy: { createdAt: 'desc' } },
      refunds: { orderBy: { createdAt: 'desc' } },
      shipment: { include: { items: true } },
    },
  })
  if (!order) return null

  const productIds = order.items.map((i) => i.productId).filter((x): x is string => !!x)
  const [inventoryTx, purchaseItems, logs] = await Promise.all([
    prisma.inventoryTransaction.findMany({
      where: { orderReference: order.code },
      orderBy: { createdAt: 'desc' },
      include: { inventory: { select: { product: { select: { name: true } } } } },
    }),
    productIds.length
      ? prisma.purchaseOrderItem.findMany({
          where: { productId: { in: productIds } },
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: { product: { select: { name: true } }, order: { select: { code: true, status: true, receivedAt: true, supplier: { select: { name: true } } } } },
        })
      : Promise.resolve([]),
    prisma.auditLog.findMany({ where: { target: auditTarget(order.id) }, orderBy: { createdAt: 'desc' }, take: 100 }),
  ])
  return { ...order, inventoryTx, purchaseItems, logs }
}

export type ProductOrderDetail = NonNullable<Awaited<ReturnType<typeof getProductOrderDetail>>>

type Tx = Prisma.TransactionClient

async function deductStock(tx: Tx, order: { code: string; items: { productId: string | null; quantity: number }[] }) {
  for (const item of order.items) {
    if (!item.productId) continue
    const inv = await tx.productInventory.findUnique({ where: { productId: item.productId } })
    if (!inv) continue
    const current = inv.currentQuantity - item.quantity
    const reserved = Math.max(0, inv.reservedQuantity - item.quantity)
    await tx.productInventory.update({ where: { id: inv.id }, data: { currentQuantity: current, reservedQuantity: reserved, availableQuantity: current - reserved } })
    await tx.inventoryTransaction.create({
      data: { inventoryId: inv.id, type: 'OUTBOUND', quantity: -item.quantity, balanceAfter: current, orderReference: order.code, note: `訂單 ${order.code} 出貨扣庫存` },
    })
  }
}

async function restoreStock(tx: Tx, order: { code: string; items: { productId: string | null; quantity: number }[] }) {
  for (const item of order.items) {
    if (!item.productId) continue
    const inv = await tx.productInventory.findUnique({ where: { productId: item.productId } })
    if (!inv) continue
    const current = inv.currentQuantity + item.quantity
    await tx.productInventory.update({ where: { id: inv.id }, data: { currentQuantity: current, availableQuantity: current - inv.reservedQuantity } })
    await tx.inventoryTransaction.create({
      data: { inventoryId: inv.id, type: 'ADJUSTMENT', quantity: item.quantity, balanceAfter: current, orderReference: order.code, note: `訂單 ${order.code} 退款回補庫存` },
    })
  }
}

const isShipped = (s: string) => s === 'SHIPPED' || s === 'DELIVERED'

export async function runProductOrderAction(id: string, input: ProductOrderAction, actor: string) {
  const order = await prisma.productOrder.findUnique({ where: { id }, include: { items: true, refunds: true, shipment: true, payments: true } })
  if (!order) throw new ProductOrderActionError('訂單不存在')
  const deny = (msg: string): never => {
    throw new ProductOrderActionError(msg)
  }
  const now = new Date()
  let detail: Record<string, unknown> = {}

  await prisma.$transaction(async (tx) => {
    switch (input.action) {
      case 'MARK_PAID': {
        if (order.paymentStatus !== 'PENDING' || order.status !== 'PENDING') deny('只有待付款的訂單可以標記為已付款')
        await tx.productOrder.update({ where: { id }, data: { paymentStatus: 'SUCCESS', status: 'PAID', paidAt: now } })
        const pending = order.payments.find((p) => p.status === 'PENDING')
        if (pending) await tx.productPayment.update({ where: { id: pending.id }, data: { status: 'SUCCESS', paidAt: now } })
        break
      }
      case 'START_PROCESSING': {
        if (order.status !== 'PAID') deny('只有已付款的訂單可以開始處理')
        await tx.productOrder.update({ where: { id }, data: { status: 'PROCESSING', shippingStatus: 'PROCESSING' } })
        break
      }
      case 'CREATE_SHIPMENT': {
        if (order.status !== 'PAID' && order.status !== 'PROCESSING') deny('只有已付款或處理中的訂單可以建立出貨')
        if (order.shipment) deny('這筆訂單已經建立過出貨單')
        const shippingCompany = str(input.shippingCompany, '物流公司', 50, false) || null
        const trackingNumber = str(input.trackingNumber, '物流單號', 80, false) || null
        const estimatedAt = input.estimatedAt ? new Date(input.estimatedAt) : null
        if (estimatedAt && isNaN(estimatedAt.getTime())) deny('預計送達日期格式不正確')
        const items = order.items.filter((i) => i.productId)
        const shipment = await tx.shipment.create({
          data: {
            venueId: order.venueId, orderId: id, code: shipCode(), shippingCompany, trackingNumber, estimatedAt, createdBy: actor,
            items: { create: items.map((i) => ({ orderItemId: i.id, productId: i.productId!, quantity: i.quantity })) },
          },
        })
        await tx.productOrder.update({ where: { id }, data: { status: 'PROCESSING', shippingStatus: 'PROCESSING', shippingMethod: shippingCompany ?? order.shippingMethod, trackingNumber: trackingNumber ?? order.trackingNumber } })
        detail = { shipmentCode: shipment.code, shippingCompany, trackingNumber }
        break
      }
      case 'MARK_SHIPPED': {
        if (order.status !== 'PAID' && order.status !== 'PROCESSING') deny('只有已付款或處理中的訂單可以標記出貨')
        const shippingCompany = str(input.shippingCompany, '物流公司', 50, false) || order.shipment?.shippingCompany || order.shippingMethod || null
        const trackingNumber = str(input.trackingNumber, '物流單號', 80, false) || order.shipment?.trackingNumber || order.trackingNumber || null
        if (order.shipment) {
          await tx.shipment.update({ where: { id: order.shipment.id }, data: { status: 'SHIPPED', shippedAt: now, shippingCompany, trackingNumber } })
        } else {
          const items = order.items.filter((i) => i.productId)
          await tx.shipment.create({
            data: {
              venueId: order.venueId, orderId: id, code: shipCode(), status: 'SHIPPED', shippedAt: now, shippingCompany, trackingNumber, createdBy: actor,
              items: { create: items.map((i) => ({ orderItemId: i.id, productId: i.productId!, quantity: i.quantity })) },
            },
          })
        }
        await tx.productOrder.update({ where: { id }, data: { status: 'SHIPPED', shippingStatus: 'SHIPPED', shippedAt: now, shippingMethod: shippingCompany, trackingNumber } })
        await deductStock(tx, order)
        detail = { shippingCompany, trackingNumber }
        break
      }
      case 'MARK_DELIVERED': {
        if (order.status !== 'SHIPPED') deny('只有已出貨的訂單可以標記為已完成')
        await tx.productOrder.update({ where: { id }, data: { status: 'DELIVERED', shippingStatus: 'DELIVERED', deliveredAt: now } })
        if (order.shipment) await tx.shipment.update({ where: { id: order.shipment.id }, data: { status: 'DELIVERED', deliveredAt: now } })
        break
      }
      case 'CANCEL': {
        if (!['PENDING', 'PAID', 'PROCESSING'].includes(order.status)) deny('已出貨、已取消或退款中的訂單不能取消')
        const reason = str(input.reason, '取消原因', 200)
        const paid = order.paymentStatus === 'SUCCESS'
        await tx.productOrder.update({ where: { id }, data: { status: paid ? 'REFUND_PENDING' : 'CANCELLED', shippingStatus: 'CANCELLED', cancelledAt: now } })
        if (order.shipment) await tx.shipment.update({ where: { id: order.shipment.id }, data: { status: 'CANCELLED' } })
        if (paid) await tx.productRefund.create({ data: { orderId: id, amount: order.total - refundedTotal(order.refunds), reason: `取消訂單：${reason}` } })
        detail = { reason, refundCreated: paid }
        break
      }
      case 'REQUEST_REFUND': {
        if (order.paymentStatus !== 'SUCCESS') deny('只有已付款的訂單可以申請退款')
        if (order.refunds.some((r) => r.status === 'PENDING' || r.status === 'PROCESSING')) deny('已有處理中的退款，請先完成')
        const remaining = order.total - refundedTotal(order.refunds)
        const amount = Number(input.amount)
        if (!Number.isInteger(amount) || amount <= 0) deny('退款金額需為正整數')
        if (amount > remaining) deny(`退款金額不可超過可退金額 NT$${remaining.toLocaleString()}`)
        const reason = str(input.reason, '退款原因', 200)
        await tx.productRefund.create({ data: { orderId: id, amount, reason } })
        await tx.productOrder.update({ where: { id }, data: { status: 'REFUND_PENDING' } })
        detail = { amount, reason }
        break
      }
      case 'COMPLETE_REFUND': {
        const refund = order.refunds.find((r) => r.id === input.refundId)
        if (!refund) deny('找不到這筆退款')
        if (refund!.status === 'COMPLETED' || refund!.status === 'FAILED') deny('這筆退款已經結案')
        const transactionId = str(input.transactionId, '退款交易編號', 100, false) || null
        await tx.productRefund.update({ where: { id: refund!.id }, data: { status: 'COMPLETED', completedAt: now, transactionId } })
        const refunded = order.refunds.filter((r) => r.status === 'COMPLETED').reduce((n, r) => n + r.amount, 0) + refund!.amount
        const full = refunded >= order.total
        const status = full ? 'REFUNDED' : order.cancelledAt ? 'CANCELLED' : order.shippingStatus === 'DELIVERED' ? 'DELIVERED' : order.shippingStatus === 'SHIPPED' ? 'SHIPPED' : order.shippingStatus === 'PROCESSING' ? 'PROCESSING' : 'PAID'
        await tx.productOrder.update({ where: { id }, data: { status, paymentStatus: full ? 'REFUNDED' : 'SUCCESS' } })
        const restock = input.restock === true && isShipped(order.shippingStatus)
        if (restock) await restoreStock(tx, order)
        detail = { refundId: refund!.id, amount: refund!.amount, transactionId, restock }
        break
      }
      case 'UPDATE_RECIPIENT': {
        if (isShipped(order.shippingStatus)) deny('已出貨的訂單不能修改收件資料')
        const data = {
          recipientName: str(input.recipientName, '收件人', 50),
          recipientPhone: str(input.recipientPhone, '收件電話', 30),
          recipientAddress: str(input.recipientAddress, '收件地址', 200),
          shippingMethod: str(input.shippingMethod, '取貨或配送方式', 50, false) || null,
        }
        await tx.productOrder.update({ where: { id }, data })
        detail = { before: { recipientName: order.recipientName, recipientPhone: order.recipientPhone, recipientAddress: order.recipientAddress, shippingMethod: order.shippingMethod }, after: data }
        break
      }
      case 'ADD_NOTE': {
        detail = { note: str(input.note, '備註內容', 1000) }
        break
      }
      default:
        deny('不支援的操作')
    }
    await tx.auditLog.create({ data: { actor, action: `PRODUCT_ORDER_${input.action}`, target: auditTarget(id), detail: { code: order.code, ...detail } as Prisma.InputJsonValue } })
  })
}

function refundedTotal(refunds: { amount: number; status: string }[]) {
  return refunds.filter((r) => r.status !== 'FAILED').reduce((s, r) => s + r.amount, 0)
}
