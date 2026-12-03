import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

/**
 * GET /api/shop/products/[id]
 * 取得單個商品詳情
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const product = await prisma.product.findUnique({
      where: { id },
      include: { inventory: true, category: true },
    })

    if (!product || !product.published) {
      return NextResponse.json({ error: '商品不存在' }, { status: 404 })
    }

    return NextResponse.json({
      id: product.id,
      name: product.name,
      description: product.description,
      imageUrl: product.imageUrl,
      price: product.price,
      categoryId: product.categoryId,
      categoryName: product.category?.name,
      sku: product.sku,
      stock: product.inventory?.availableQuantity ?? 0,
    })
  } catch (error) {
    console.error('[API] GET /shop/products/[id] error:', error)
    return NextResponse.json({ error: '取得商品失敗' }, { status: 500 })
  }
}
