import { NextRequest, NextResponse } from 'next/server'
import { ensureCartToken, getCartToken } from '@/lib/session'
import { addToShopCart, getShopCart, ShopError } from '@/server/shop-inventory'

/**
 * 商城購物車：存在資料庫（CartProduct），以購物車 Cookie 識別；價格與庫存每次都以資料庫為準。
 * GET 讀取購物車；POST { productId, quantity } 加入商品。
 */
export async function GET() {
  try {
    return NextResponse.json(await getShopCart(await getCartToken()))
  } catch (error) {
    console.error('[API] GET /shop/cart error:', error)
    return NextResponse.json({ error: '取得購物車失敗' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { productId, quantity } = await request.json()
    if (typeof productId !== 'string' || !productId) return NextResponse.json({ error: '無效的商品' }, { status: 400 })
    const token = await ensureCartToken()
    await addToShopCart(token, productId, quantity ?? 1)
    return NextResponse.json({ success: true, cart: await getShopCart(token) })
  } catch (error) {
    if (error instanceof ShopError) return NextResponse.json({ error: error.message }, { status: 400 })
    console.error('[API] POST /shop/cart error:', error)
    return NextResponse.json({ error: '加入購物車失敗' }, { status: 500 })
  }
}
