import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

/**
 * GET /api/shop/products
 * 取得前台商城的已發布商品清單
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get('page') || '1')
    const pageSize = parseInt(searchParams.get('pageSize') || '12')
    const category = searchParams.get('category')
    const search = searchParams.get('q')
    const skip = (page - 1) * pageSize

    const where: any = { published: true }
    if (category) where.categoryId = category
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { description: { contains: search } },
      ]
    }

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: { inventory: true, category: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
      prisma.product.count({ where }),
    ])

    const formatted = products.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      imageUrl: p.imageUrl,
      price: p.price,
      categoryId: p.categoryId,
      categoryName: p.category?.name,
      stock: p.inventory?.availableQuantity ?? 0,
    }))

    return NextResponse.json({
      data: formatted,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    })
  } catch (error) {
    console.error('[API] GET /shop/products error:', error)
    return NextResponse.json({ error: '取得商品失敗' }, { status: 500 })
  }
}
