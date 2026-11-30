import { NextRequest, NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/session'
import { prisma } from '@/lib/db'

/**
 * 購物車存儲：使用 Cookie + 會話儲存
 * 返回 OK，前端負責管理購物車狀態
 */

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser()
    // 返回空購物車，前端使用 localStorage 管理購物車
    return NextResponse.json({ items: [], total: 0 })
  } catch (error) {
    console.error('[API] GET /shop/cart error:', error)
    return NextResponse.json({ error: '取得購物車失敗' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: '未登入' }, { status: 401 })

    const { productId, quantity } = await request.json()

    if (!productId || !quantity || quantity < 1) {
      return NextResponse.json({ error: '無效的商品或數量' }, { status: 400 })
    }

    // 驗證商品存在且已發布
    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { inventory: true },
    })

    if (!product || !product.published) {
      return NextResponse.json({ error: '商品不存在或已下架' }, { status: 404 })
    }

    // 驗證庫存
    const availableStock = product.inventory?.availableQuantity ?? 0
    if (quantity > availableStock) {
      return NextResponse.json({ error: '超過可用庫存' }, { status: 400 })
    }

    // 返回成功，購物車由前端管理
    return NextResponse.json({
      success: true,
      product: {
        id: product.id,
        name: product.name,
        price: product.price,
        imageUrl: product.imageUrl,
      },
    })
  } catch (error) {
    console.error('[API] POST /shop/cart error:', error)
    return NextResponse.json({ error: '添加購物車失敗' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    // 刪除由前端負責，API 只驗證
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[API] DELETE /shop/cart error:', error)
    return NextResponse.json({ error: '移除購物車失敗' }, { status: 500 })
  }
}
