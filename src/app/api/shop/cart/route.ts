import { NextRequest, NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/session'
import { prisma } from '@/lib/db'

/**
 * GET /api/shop/cart
 * 取得購物車內容
 */
export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: '未登入' }, { status: 401 })

    const cart = await prisma.cart.findUnique({
      where: { userId: user.id },
      include: {
        items: {
          include: { product: true },
        },
      },
    })

    return NextResponse.json(cart || { items: [], total: 0 })
  } catch (error) {
    console.error('[API] GET /shop/cart error:', error)
    return NextResponse.json({ error: '取得購物車失敗' }, { status: 500 })
  }
}

/**
 * POST /api/shop/cart
 * 添加商品到購物車
 */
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
    })

    if (!product || !product.published) {
      return NextResponse.json({ error: '商品不存在或已下架' }, { status: 404 })
    }

    // 取得或建立購物車
    let cart = await prisma.cart.findUnique({
      where: { userId: user.id },
    })

    if (!cart) {
      cart = await prisma.cart.create({
        data: { userId: user.id, total: 0 },
      })
    }

    // 檢查商品是否已在購物車
    const existingItem = await prisma.cartItem.findUnique({
      where: { cartId_productId: { cartId: cart.id, productId } },
    })

    if (existingItem) {
      // 更新數量
      await prisma.cartItem.update({
        where: { cartId_productId: { cartId: cart.id, productId } },
        data: { quantity: existingItem.quantity + quantity },
      })
    } else {
      // 新增項目
      await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId,
          quantity,
          unitPrice: product.price,
        },
      })
    }

    // 更新購物車總額
    const items = await prisma.cartItem.findMany({
      where: { cartId: cart.id },
      include: { product: true },
    })

    const total = items.reduce((sum, item) => sum + (item.unitPrice * item.quantity), 0)
    await prisma.cart.update({
      where: { id: cart.id },
      data: { total },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[API] POST /shop/cart error:', error)
    return NextResponse.json({ error: '添加購物車失敗' }, { status: 500 })
  }
}

/**
 * DELETE /api/shop/cart
 * 從購物車移除商品
 */
export async function DELETE(request: NextRequest) {
  try {
    const user = await getSessionUser()
    if (!user) return NextResponse.json({ error: '未登入' }, { status: 401 })

    const { productId } = await request.json()

    const cart = await prisma.cart.findUnique({
      where: { userId: user.id },
    })

    if (!cart) return NextResponse.json({ error: '購物車不存在' }, { status: 404 })

    await prisma.cartItem.deleteMany({
      where: { cartId: cart.id, productId },
    })

    // 更新購物車總額
    const items = await prisma.cartItem.findMany({
      where: { cartId: cart.id },
      include: { product: true },
    })

    const total = items.reduce((sum, item) => sum + (item.unitPrice * item.quantity), 0)
    await prisma.cart.update({
      where: { id: cart.id },
      data: { total },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[API] DELETE /shop/cart error:', error)
    return NextResponse.json({ error: '移除購物車失敗' }, { status: 500 })
  }
}
