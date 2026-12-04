import { NextRequest, NextResponse } from 'next/server'
import { listShopProducts } from '@/server/shop-inventory'

/**
 * GET /api/shop/products
 * 前台商城的已發布商品清單
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const result = await listShopProducts({
      categoryId: searchParams.get('category'),
      q: searchParams.get('q'),
      page: Number(searchParams.get('page') || 1),
      pageSize: Number(searchParams.get('pageSize') || 12),
    })
    return NextResponse.json({ ...result, data: result.data.map((p) => ({ ...p, stock: p.availableQuantity })) })
  } catch (error) {
    console.error('[API] GET /shop/products error:', error)
    return NextResponse.json({ error: '取得商品失敗' }, { status: 500 })
  }
}
