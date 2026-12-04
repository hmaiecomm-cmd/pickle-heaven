import { NextRequest, NextResponse } from 'next/server'
import { getCartToken, getSessionUser } from '@/lib/session'
import { createProductOrderFromCart, ShopError } from '@/server/shop-inventory'
import { prisma } from '@/lib/db'

/**
 * POST /api/product-orders
 * 由目前的商城購物車建立商品訂單。前端只送收件資料；品名、SKU、價格、總額一律由伺服器依資料庫計算，
 * 並在同一交易內保留庫存（庫存不足時整筆失敗）。
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: '請先登入' }, { status: 401 })

    const body = await request.json()
    const order = await createProductOrderFromCart(user.id, await getCartToken(), body)
    return NextResponse.json(order)
  } catch (error) {
    if (error instanceof ShopError) return NextResponse.json({ error: error.message }, { status: 400 })
    console.error('[API] POST product-orders error:', error)
    return NextResponse.json({ error: '建立訂單失敗' }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: '請先登入' }, { status: 401 })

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
    return NextResponse.json({ error: '取得訂單失敗' }, { status: 500 })
  }
}
