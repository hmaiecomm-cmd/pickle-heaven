import { NextRequest, NextResponse } from 'next/server'
import { pagePermission } from '@/lib/admin-auth'
import { prisma } from '@/lib/db'
import { ProductOrderActionError, runProductOrderAction } from '@/server/product-orders-admin'
import { expireStaleProductOrders } from '@/server/shop-inventory'

/**
 * GET /api/admin/product-orders
 * 取得商品訂單列表（後台）支援搜尋、篩選、分頁
 */
export async function GET(request: NextRequest) {
  try {
    if ((await pagePermission('marketing')) === 'forbidden') {
      return NextResponse.json({ error: '無權限' }, { status: 403 })
    }

    await expireStaleProductOrders()

    const { searchParams } = new URL(request.url)
    const q = searchParams.get('q') || ''
    const status = searchParams.get('status')
    const paymentStatus = searchParams.get('paymentStatus')
    const shippingStatus = searchParams.get('shippingStatus')
    const page = parseInt(searchParams.get('page') || '1', 10)
    const pageSize = parseInt(searchParams.get('pageSize') || '20', 10)

    const where: any = {}
    if (status) where.status = status
    if (paymentStatus) where.paymentStatus = paymentStatus
    if (shippingStatus) where.shippingStatus = shippingStatus

    // 搜尋：訂單號、客人名稱、Email
    if (q) {
      where.OR = [
        { code: { contains: q } },
        { user: { displayName: { contains: q } } },
        { user: { email: { contains: q } } },
        { recipientName: { contains: q } },
      ]
    }

    const [total, orders] = await Promise.all([
      prisma.productOrder.count({ where }),
      prisma.productOrder.findMany({
        where,
        include: {
          user: { select: { id: true, displayName: true, email: true } },
          items: { include: { product: { select: { id: true, name: true, sku: true } } } },
          payments: { orderBy: { createdAt: 'desc' }, take: 1 },
          refunds: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ])

    return NextResponse.json({
      data: orders,
      total,
      page,
      pageSize,
      pages: Math.ceil(total / pageSize),
    })
  } catch (error) {
    console.error('[API] GET /admin/product-orders error:', error)
    return NextResponse.json({ error: '取得訂單失敗' }, { status: 500 })
  }
}

/**
 * PATCH /api/admin/product-orders/:id
 * 更新訂單狀態（標記出貨、完成等）
 */
export async function PATCH(request: NextRequest) {
  try {
    const ctx = await pagePermission('marketing')
    if (ctx === 'forbidden') {
      return NextResponse.json({ error: '無權限' }, { status: 403 })
    }

    const orderId = new URL(request.url).searchParams.get('id')
    const { shippingStatus, trackingNumber, shippingMethod } = await request.json()
    if (!orderId) {
      return NextResponse.json({ error: '缺少訂單 ID' }, { status: 400 })
    }

    // 與商品訂單頁的操作共用同一套狀態與庫存規則（出貨扣庫存只會發生一次）
    const action =
      shippingStatus === 'SHIPPED' ? ({ action: 'MARK_SHIPPED', shippingCompany: shippingMethod, trackingNumber } as const)
      : shippingStatus === 'DELIVERED' ? ({ action: 'MARK_DELIVERED' } as const)
      : shippingStatus === 'PROCESSING' ? ({ action: 'START_PROCESSING' } as const)
      : null
    if (!action) {
      return NextResponse.json({ error: '不支援的出貨狀態' }, { status: 400 })
    }

    try {
      await runProductOrderAction(orderId, action, ctx.username)
    } catch (e) {
      if (e instanceof ProductOrderActionError) {
        return NextResponse.json({ error: e.message }, { status: e.message === '訂單不存在' ? 404 : 400 })
      }
      throw e
    }

    const updated = await prisma.productOrder.findUnique({
      where: { id: orderId },
      include: { items: { include: { product: true } }, payments: true, refunds: true },
    })
    return NextResponse.json(updated)
  } catch (error) {
    console.error('[API] PATCH /admin/product-orders error:', error)
    return NextResponse.json({ error: '更新訂單失敗' }, { status: 500 })
  }
}
