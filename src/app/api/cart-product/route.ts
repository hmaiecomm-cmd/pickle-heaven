import { NextRequest, NextResponse } from 'next/server'
import { ensureCartToken, getCartToken } from '@/lib/session'
import { addToShopCart, getShopCart, removeShopCartItem, setShopCartQuantity, ShopError } from '@/server/shop-inventory'

function fail(error: unknown, label: string) {
  if (error instanceof ShopError) return NextResponse.json({ error: error.message }, { status: 400 })
  console.error(`[API] ${label} /cart-product error:`, error)
  return NextResponse.json({ error: '購物車操作失敗' }, { status: 500 })
}

/** POST /api/cart-product — 加入商品（數量會與購物車既有數量合併後檢查可用庫存） */
export async function POST(request: NextRequest) {
  try {
    const { productId, quantity } = await request.json()
    if (typeof productId !== 'string' || !productId) return NextResponse.json({ error: '缺少必要資訊' }, { status: 400 })
    const token = await ensureCartToken()
    await addToShopCart(token, productId, quantity)
    return NextResponse.json({ success: true, cart: await getShopCart(token) })
  } catch (error) {
    return fail(error, 'POST')
  }
}

/** PATCH /api/cart-product?id=:itemId — 更新數量 */
export async function PATCH(request: NextRequest) {
  try {
    const token = await getCartToken()
    const itemId = new URL(request.url).searchParams.get('id')
    if (!token || !itemId) return NextResponse.json({ error: '購物車項目不存在' }, { status: 400 })
    const { quantity } = await request.json()
    await setShopCartQuantity(token, itemId, quantity)
    return NextResponse.json({ success: true, cart: await getShopCart(token) })
  } catch (error) {
    return fail(error, 'PATCH')
  }
}

/** DELETE /api/cart-product?id=:itemId — 移除商品 */
export async function DELETE(request: NextRequest) {
  try {
    const token = await getCartToken()
    const itemId = new URL(request.url).searchParams.get('id')
    if (!token || !itemId) return NextResponse.json({ error: '購物車項目不存在' }, { status: 400 })
    await removeShopCartItem(token, itemId)
    return NextResponse.json({ success: true, cart: await getShopCart(token) })
  } catch (error) {
    return fail(error, 'DELETE')
  }
}
