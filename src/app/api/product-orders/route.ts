import { NextRequest, NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/session'
import { prisma } from '@/lib/db'

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: '请登录' }, { status: 401 })

    const body = await request.json()
    const { items, recipientName, recipientPhone, recipientAddress, paymentMethod, total } = body

    if (!items?.length || !recipientName || !recipientPhone || !recipientAddress) {
      return NextResponse.json({ error: '缺少必要信息' }, { status: 400 })
    }

    // 生成订单号
    const code = `PO-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString().slice(2, 7)}`

    // 创建订单
    const order = await prisma.productOrder.create({
      data: {
        code,
        userId: user.id,
        venueId: (await prisma.venue.findFirst())?.id || '',
        status: 'PENDING',
        paymentStatus: 'PENDING',
        shippingStatus: 'PENDING',
        recipientName,
        recipientPhone,
        recipientAddress,
        shippingMethod: paymentMethod,
        subtotal: total,
        total,
        items: {
          create: items.map((item: any) => ({
            productId: item.id,
            productName: item.name,
            productSku: item.id,
            quantity: item.qty,
            unitPrice: item.price,
            subtotal: item.price * item.qty,
          })),
        },
      },
      include: { items: true },
    })

    return NextResponse.json(order)
  } catch (error) {
    console.error('[API] POST product-orders error:', error)
    return NextResponse.json({ error: '创建订单失败' }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: '请登录' }, { status: 401 })

    const q = new URL(request.url).searchParams.get('q') || ''
    const where: any = { userId: user.id }
    if (q) where.code = { contains: q }

    const orders = await prisma.productOrder.findMany({
      where,
      include: { items: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    })

    return NextResponse.json(orders)
  } catch (error) {
    console.error('[API] GET product-orders error:', error)
    return NextResponse.json({ error: '获取订单失败' }, { status: 500 })
  }
}
