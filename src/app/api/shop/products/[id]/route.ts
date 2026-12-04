import { NextRequest, NextResponse } from 'next/server'
import { getShopProduct } from '@/server/shop-inventory'

/**
 * GET /api/shop/products/[id]
 * 單一商品詳情；未上架的商品一律回 404
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const product = await getShopProduct((await params).id)
    if (!product) return NextResponse.json({ error: '商品不存在' }, { status: 404 })
    return NextResponse.json({ ...product, stock: product.availableQuantity })
  } catch (error) {
    console.error('[API] GET /shop/products/[id] error:', error)
    return NextResponse.json({ error: '取得商品失敗' }, { status: 500 })
  }
}
