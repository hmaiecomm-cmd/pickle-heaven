import { NextRequest, NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/session'
import { prisma } from '@/lib/db'
import { pagePermission } from '@/lib/admin-auth'
import { can } from '@/lib/admin-permissions'
import { ProductOrderActionError, runProductOrderAction } from '@/server/product-orders-admin'

/**
 * POST /api/refunds
 * 顧客申請退款（商品訂單）：只限已付款訂單；申請不會改變付款或取消狀態，由後台完成退款。
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: '需要登入' }, { status: 401 })

    const { orderId, reason, amount } = await request.json()
    const n = Number(amount)
    if (!orderId || typeof reason !== 'string' || !reason.trim() || !Number.isInteger(n) || n <= 0) {
      return NextResponse.json({ error: '缺少必要資訊' }, { status: 400 })
    }

    const order = await prisma.productOrder.findUnique({ where: { id: orderId }, include: { refunds: true } })
    if (!order || order.userId !== user.id) return NextResponse.json({ error: '訂單不存在或無權限' }, { status: 404 })
    if (order.paymentStatus !== 'SUCCESS') return NextResponse.json({ error: '尚未付款的訂單請直接取消，不需要申請退款' }, { status: 400 })
    if (order.refunds.some((r) => r.status === 'PENDING' || r.status === 'PROCESSING')) return NextResponse.json({ error: '已有處理中的退款申請' }, { status: 400 })

    const refunded = order.refunds.filter((r) => r.status !== 'FAILED').reduce((sum, r) => sum + r.amount, 0)
    if (refunded + n > order.total) {
      return NextResponse.json({ error: `退款金額超過可退金額 NT$${(order.total - refunded).toLocaleString()}` }, { status: 400 })
    }

    const refund = await prisma.$transaction(async (tx) => {
      const created = await tx.productRefund.create({ data: { orderId, reason: reason.trim().slice(0, 200), amount: n } })
      await tx.productOrder.update({ where: { id: orderId }, data: { status: 'REFUND_PENDING' } })
      await tx.auditLog.create({ data: { actor: `customer:${user.id}`, action: 'PRODUCT_ORDER_REQUEST_REFUND', target: `product-order:${orderId}`, detail: { code: order.code, amount: n, reason } } })
      return created
    })

    return NextResponse.json({ success: true, refund, message: '退款申請已提交，請稍候處理' })
  } catch (error) {
    console.error('[API] POST /refunds error:', error)
    return NextResponse.json({ error: '申請退款失敗' }, { status: 500 })
  }
}

/**
 * GET /api/refunds
 * 取得個人退款清單
 */
export async function GET() {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: '需要登入' }, { status: 401 })

    const refunds = await prisma.productRefund.findMany({
      where: { order: { userId: user.id } },
      include: { order: { select: { code: true, total: true, status: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    })
    return NextResponse.json(refunds)
  } catch (error) {
    console.error('[API] GET /refunds error:', error)
    return NextResponse.json({ error: '取得退款清單失敗' }, { status: 500 })
  }
}

/**
 * PATCH /api/refunds?id=:refundId
 * 後台處理退款：需後台登入且有退款核准權限。完成退款走與商品訂單頁相同的流程（狀態、庫存、操作紀錄一致）。
 */
export async function PATCH(request: NextRequest) {
  try {
    const ctx = await pagePermission('marketing')
    if (ctx === 'forbidden' || !can(ctx.role, 'refund')) return NextResponse.json({ error: '無權限' }, { status: 403 })

    const refundId = new URL(request.url).searchParams.get('id')
    const { status, transactionId, restock } = await request.json()
    if (!refundId) return NextResponse.json({ error: '缺少退款 ID' }, { status: 400 })
    if (!['PROCESSING', 'COMPLETED', 'FAILED'].includes(status)) return NextResponse.json({ error: '無效的狀態' }, { status: 400 })

    const refund = await prisma.productRefund.findUnique({ where: { id: refundId } })
    if (!refund) return NextResponse.json({ error: '退款不存在' }, { status: 404 })
    if (refund.status === 'COMPLETED' || refund.status === 'FAILED') return NextResponse.json({ error: '這筆退款已經結案' }, { status: 400 })

    if (status === 'COMPLETED') {
      await runProductOrderAction(refund.orderId, { action: 'COMPLETE_REFUND', refundId, transactionId, restock: restock === true }, ctx.username)
    } else {
      await prisma.$transaction(async (tx) => {
        await tx.productRefund.update({ where: { id: refundId }, data: { status, transactionId: transactionId || undefined } })
        if (status === 'FAILED') {
          const order = await tx.productOrder.findUniqueOrThrow({ where: { id: refund.orderId } })
          if (order.status === 'REFUND_PENDING') {
            const back = order.cancelledAt ? 'CANCELLED' : order.shippingStatus === 'DELIVERED' ? 'DELIVERED' : order.shippingStatus === 'SHIPPED' ? 'SHIPPED' : order.shippingStatus === 'PROCESSING' ? 'PROCESSING' : 'PAID'
            await tx.productOrder.update({ where: { id: order.id }, data: { status: back } })
          }
        }
        await tx.auditLog.create({ data: { actor: ctx.username, action: `PRODUCT_REFUND_${status}`, target: `product-order:${refund.orderId}`, detail: { refundId, transactionId: transactionId ?? null } } })
      })
    }

    const updated = await prisma.productRefund.findUnique({ where: { id: refundId }, include: { order: true } })
    return NextResponse.json({ success: true, refund: updated, message: `退款已${status === 'COMPLETED' ? '完成' : status === 'FAILED' ? '標記失敗' : '處理中'}` })
  } catch (error) {
    if (error instanceof ProductOrderActionError) return NextResponse.json({ error: error.message }, { status: 400 })
    console.error('[API] PATCH /refunds error:', error)
    return NextResponse.json({ error: '處理退款失敗' }, { status: 500 })
  }
}
