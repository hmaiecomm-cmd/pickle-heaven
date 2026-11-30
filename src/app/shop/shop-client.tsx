"use client"

import * as React from "react"
import { ShoppingCart, Heart } from "lucide-react"
import Link from "next/link"

export function ShopClient() {
  const [products, setProducts] = React.useState<any[]>([])
  const [cart, setCart] = React.useState<any[]>([])
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    fetch("/api/products")
      .then(r => r.json())
      .then(data => {
        setProducts(data.filter((p: any) => p.published))
        setLoading(false)
      })
  }, [])

  const addToCart = (product: any) => {
    const existing = cart.find(c => c.id === product.id)
    if (existing) {
      setCart(cart.map(c => c.id === product.id ? { ...c, qty: c.qty + 1 } : c))
    } else {
      setCart([...cart, { ...product, qty: 1 }])
    }
  }

  if (loading) return <div className="text-center py-12">載入商品中...</div>

  return (
    <div className="space-y-6">
      {/* 購物車按鈕 */}
      <div className="flex justify-end">
        <Link
          href="/shop/cart"
          className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-white hover:bg-green-700"
        >
          <ShoppingCart className="h-4 w-4" />
          購物車 ({cart.length})
        </Link>
      </div>

      {/* 商品網格 */}
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((product) => (
          <div key={product.id} className="rounded-lg border border-gray-200 bg-white overflow-hidden hover:shadow-lg transition-shadow">
            {/* 商品圖片 */}
            <div className="relative h-48 bg-gray-100">
              {product.imageUrl ? (
                <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" />
              ) : (
                <div className="h-full flex items-center justify-center text-gray-400">無圖片</div>
              )}
              <button className="absolute top-2 right-2 rounded-full bg-white p-2 hover:bg-gray-100">
                <Heart className="h-4 w-4 text-gray-400" />
              </button>
            </div>

            {/* 商品資訊 */}
            <div className="p-4 space-y-3">
              <h3 className="font-semibold text-gray-900 line-clamp-2">{product.name}</h3>
              <p className="text-xs text-gray-500">{product.category}</p>
              <div className="flex items-center justify-between">
                <span className="text-lg font-bold text-green-600">NT${product.price.toLocaleString()}</span>
                <span className={`text-xs px-2 py-1 rounded-full ${
                  product.status === "ACTIVE" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-700"
                }`}>
                  {product.status === "ACTIVE" ? "有貨" : "缺貨"}
                </span>
              </div>
              <button
                onClick={() => addToCart(product)}
                disabled={product.status !== "ACTIVE"}
                className="w-full rounded-lg bg-green-600 py-2 text-white font-medium hover:bg-green-700 disabled:opacity-50"
              >
                加入購物車
              </button>
            </div>
          </div>
        ))}
      </div>

      {products.length === 0 && (
        <div className="text-center py-12 text-gray-600">
          目前沒有商品
        </div>
      )}
    </div>
  )
}
