'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useToast } from '@/components/ui/toast'
import { addToCart, Price, type ShopProduct } from '../../shop-ui'

type Product = ShopProduct

export default function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [product, setProduct] = React.useState<Product | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [quantity, setQuantity] = React.useState(1)
  const [addingToCart, setAddingToCart] = React.useState(false)
  const router = useRouter()
  const { toast } = useToast()


  React.useEffect(() => {
    params.then(async ({ id }) => {
      try {
        const res = await fetch(`/api/shop/products/${id}`, { cache: 'no-store' })
        if (!res.ok) throw new Error('商品不存在')
        const data = await res.json()
        setProduct(data)
      } catch (err) {
        console.error('載入商品失敗:', err)
      } finally {
        setLoading(false)
      }
    })
  }, [params])

  if (loading) {
    return (
      <main className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-zinc-600">載入中...</div>
      </main>
    )
  }

  if (!product) {
    return (
      <main className="min-h-screen bg-white">
        <div className="mx-auto max-w-4xl px-4 py-8 text-center">
          <div className="text-zinc-600 mb-4">商品不存在</div>
          <Link href="/shop/products" className="text-blue-600 hover:underline">
            返回商品列表
          </Link>
        </div>
      </main>
    )
  }

  const handleAddToCart = async () => {
    setAddingToCart(true)
    try {
      await addToCart(product.id, quantity)
      router.push('/shop/cart')
    } catch (err) {
      toast(err instanceof Error ? err.message : '加入購物車失敗', 'error')
      setAddingToCart(false)
    }
  }

  const stock = product.availableQuantity
  const src = product.imageUrl

  return (
    <main className="min-h-screen bg-white">
      <div className="mx-auto max-w-4xl px-4 py-8">
        <Link href="/shop/products" className="text-blue-600 hover:underline mb-6 inline-block">
          ← 返回商品列表
        </Link>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* 圖片 */}
          <div className="aspect-square rounded-lg bg-zinc-100 flex items-center justify-center overflow-hidden">
            {src ? (
              <img src={src} alt={product.name} className="w-full h-full object-cover" />
            ) : (
              <div className="text-zinc-400 text-4xl">📦</div>
            )}
          </div>

          {/* 商品資訊 */}
          <div className="space-y-6">
            <div>
              <h1 className="text-3xl font-bold mb-2">{product.name}</h1>
              <p className="text-zinc-600">{product.categoryName ?? '未分類'}</p>
            </div>

            <div>
              <div className="mb-2"><Price price={product.price} msrp={product.msrp} size="lg" /></div>
              <div className={`text-sm font-semibold ${stock > 0 ? 'text-green-600' : 'text-red-600'}`}>
                {stock > 0 ? `有貨（${stock} 件）` : '缺貨'}
              </div>
            </div>

            <p className="whitespace-pre-line text-zinc-700 leading-relaxed">
              {product.description ?? ''}
            </p>

            {stock > 0 && (
              <div className="space-y-3">
                <div>
                  <label className="text-sm font-semibold mb-2 block">數量</label>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setQuantity(Math.max(1, quantity - 1))}
                      className="h-10 w-10 rounded-lg border border-zinc-300 hover:bg-zinc-50"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      value={quantity}
                      onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                      min="1"
                      max={stock}
                      className="w-16 h-10 border border-zinc-300 rounded-lg text-center"
                    />
                    <button
                      onClick={() => setQuantity(Math.min(stock, quantity + 1))}
                      className="h-10 w-10 rounded-lg border border-zinc-300 hover:bg-zinc-50"
                    >
                      +
                    </button>
                  </div>
                </div>

                <button
                  onClick={handleAddToCart}
                  disabled={addingToCart}
                  className="w-full h-12 rounded-lg bg-green-600 text-white font-semibold hover:bg-green-700 disabled:opacity-50"
                >
                  {addingToCart ? '添加中...' : '加入購物車'}
                </button>
              </div>
            )}

            {stock === 0 && (
              <button disabled className="w-full h-12 rounded-lg bg-zinc-300 text-white font-semibold opacity-50 cursor-not-allowed">
                缺貨
              </button>
            )}

            {/* 商品詳情 */}
            <div className="border-t pt-6 space-y-4">
              <div>
                <div className="text-sm font-semibold text-zinc-600 mb-1">商品編號</div>
                <div className="font-mono text-sm">{product.sku}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
