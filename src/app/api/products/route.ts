import { NextRequest, NextResponse } from 'next/server'
import { listShopProducts } from '@/server/shop-inventory'

/**
 * GET /api/products
 * 前台上架商品清單（與 /api/shop/products 使用同一個查詢與上架條件）
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const category = searchParams.get('categoryId') ?? searchParams.get('category')
    const { data } = await listShopProducts({ categoryId: category && category !== 'ALL' ? category : null, q: searchParams.get('q'), pageSize: 100 })
    return NextResponse.json(
      data.map((p) => ({ ...p, category: p.categoryName, stockQuantity: p.availableQuantity })),
    )
  } catch (error) {
    console.error('[API] GET /products error:', error)
    return NextResponse.json({ error: '取得商品失敗' }, { status: 500 })
  }
}
