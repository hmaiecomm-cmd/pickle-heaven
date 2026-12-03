'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

interface Product {
  id: string
  name: string
  category: string
  description: string
  imageUrl: string | null
  price: number
  sku: string
  stock: number
}

export default function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [product, setProduct] = React.useState<Product | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [quantity, setQuantity] = React.useState(1)
  const [addingToCart, setAddingToCart] = React.useState(false)
  const router = useRouter()

  React.useEffect(() => {
    params.then(async ({ id }) => {
      try {
        const res = await fetch(`/api/shop/products/${id}`)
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
      const res = await fetch('/api/shop/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: product.id, quantity }),
      })
      if (!res.ok) throw new Error('添加失敗')
      router.push('/shop/cart')
    } catch (err) {
      alert(err instanceof Error ? err.message : '添加購物車失敗')
      setAddingToCart(false)
    }
  }

  return (
    <main className="min-h-screen bg-white">
      <div className="mx-auto max-w-4xl px-4 py-8">
        <Link href="/shop/products" className="text-blue-600 hover:underline mb-6 inline-block">
          ← 返回商品列表
        </Link>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* 圖片 */}
          <div className="aspect-square rounded-lg bg-zinc-100 flex items-center justify-center overflow-hidden">
            {product.imageUrl ? (
              <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover" />
            ) : (
              <div className="text-zinc-400 text-4xl">📦</div>
            )}
          </div>

          {/* 商品資訊 */}
          <div className="space-y-6">
            <div>
              <h1 className="text-3xl font-bold mb-2">{product.name}</h1>
              <p className="text-zinc-600">{product.category}</p>
            </div>

            <div>
              <div className="text-4xl font-bold text-green-600 mb-2">NT${product.price.toLocaleString()}</div>
              <div className={`text-sm font-semibold ${product.stock > 0 ? 'text-green-600' : 'text-red-600'}`}>
                {product.stock > 0 ? `有貨（${product.stock} 件）` : '缺貨'}
              </div>
            </div>

            <p className="text-zinc-700 leading-relaxed">
              {product.description}
            </p>

            {product.stock > 0 && (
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
                      max={product.stock}
                      className="w-16 h-10 border border-zinc-300 rounded-lg text-center"
                    />
                    <button
                      onClick={() => setQuantity(Math.min(product.stock, quantity + 1))}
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

            {product.stock === 0 && (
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
