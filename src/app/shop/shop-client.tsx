'use client'

import * as React from 'react'
import Link from 'next/link'
import { ShoppingCart } from 'lucide-react'
import { useToast } from '@/components/ui/toast'
import { addToCart, cartCount, Price, StockBadge, type ShopProduct } from './shop-ui'

export function ShopClient() {
  const { toast } = useToast()
  const [products, setProducts] = React.useState<ShopProduct[]>([])
  const [count, setCount] = React.useState(0)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState<string | null>(null)

  React.useEffect(() => {
    fetch('/api/shop/products?pageSize=60', { cache: 'no-store' })
      .then(async (r) => {
        const body = await r.json()
        if (!r.ok) throw new Error(body.error || '取得商品失敗')
        setProducts(body.data)
      })
      .catch((e) => setError(e instanceof Error ? e.message : '取得商品失敗'))
      .finally(() => setLoading(false))
    void cartCount().then(setCount)
  }, [])

  const add = async (p: ShopProduct) => {
    setBusy(p.id)
    try {
      setCount(await addToCart(p.id, 1))
      toast(`已將「${p.name}」加入購物車`, 'success')
    } catch (e) {
      toast(e instanceof Error ? e.message : '加入購物車失敗', 'error')
    } finally {
      setBusy(null)
    }
  }

  if (loading) return <div className="py-12 text-center">載入商品中...</div>
  if (error) return <div className="py-12 text-center text-red-700">{error}</div>

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Link href="/shop/cart" className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-white hover:bg-green-700">
          <ShoppingCart className="h-4 w-4" aria-hidden />
          購物車（{count}）
        </Link>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => (
          <div key={p.id} className="overflow-hidden rounded-lg border border-gray-200 bg-white transition-shadow hover:shadow-lg">
            <Link href={`/shop/products/${p.id}`} className="block h-48 bg-gray-100">
              {p.imageUrl ? <img src={p.imageUrl} alt={p.name} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-gray-400">無圖片</div>}
            </Link>
            <div className="space-y-3 p-4">
              <Link href={`/shop/products/${p.id}`} className="line-clamp-2 font-semibold text-gray-900 hover:underline">{p.name}</Link>
              <p className="text-xs text-gray-500">{p.categoryName ?? '未分類'}・SKU {p.sku}</p>
              {p.description && <p className="line-clamp-2 text-sm text-gray-600">{p.description}</p>}
              <div className="flex items-center justify-between">
                <Price price={p.price} msrp={p.msrp} />
                <StockBadge available={p.availableQuantity} />
              </div>
              <button
                type="button"
                onClick={() => void add(p)}
                disabled={p.availableQuantity <= 0 || busy === p.id}
                className="w-full rounded-lg bg-green-600 py-2 font-medium text-white hover:bg-green-700 disabled:opacity-50"
              >
                {p.availableQuantity <= 0 ? '已售完' : '加入購物車'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {products.length === 0 && <div className="py-12 text-center text-gray-600">目前沒有商品</div>}
    </div>
  )
}
