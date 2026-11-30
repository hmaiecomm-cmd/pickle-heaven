'use client'

import * as React from 'react'
import Link from 'next/link'
import { Search, ShoppingCart } from 'lucide-react'

export default function ProductsPage() {
  const [products, setProducts] = React.useState<any[]>([])
  const [loading, setLoading] = React.useState(true)
  const [search, setSearch] = React.useState('')
  const [page, setPage] = React.useState(1)
  const [total, setTotal] = React.useState(0)
  const pageSize = 12

  React.useEffect(() => {
    setLoading(true)
    const params = new URLSearchParams()
    params.append('page', String(page))
    params.append('pageSize', String(pageSize))
    if (search) params.append('q', search)

    fetch(`/api/shop/products?${params}`)
      .then(r => r.json())
      .then(data => {
        setProducts(data.data)
        setTotal(data.total)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [page, search])

  return (
    <main className="min-h-screen bg-white">
      <div className="mx-auto max-w-6xl px-4 py-8 space-y-8">
        {/* 標題和搜尋 */}
        <div className="space-y-4">
          <h1 className="text-3xl font-bold text-gray-900">商城商品</h1>
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1) }}
              placeholder="搜尋商品..."
              className="w-full h-10 rounded-lg border border-zinc-300 pl-9 pr-3 text-sm"
            />
          </div>
        </div>

        {/* 商品網格 */}
        {loading ? (
          <div className="text-center py-12 text-zinc-600">載入中...</div>
        ) : products.length === 0 ? (
          <div className="text-center py-12 text-zinc-600">沒有商品</div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {products.map(p => (
                <Link
                  key={p.id}
                  href={`/shop/products/${p.id}`}
                  className="rounded-lg border border-zinc-200 overflow-hidden hover:shadow-lg transition-shadow"
                >
                  <div className="aspect-square bg-zinc-100 relative">
                    {p.imageUrl ? (
                      <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-400">📦</div>
                    )}
                    {p.stock === 0 && (
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                        <span className="text-white font-semibold">缺貨</span>
                      </div>
                    )}
                  </div>
                  <div className="p-4 space-y-2">
                    <h3 className="font-semibold text-sm line-clamp-2">{p.name}</h3>
                    <p className="text-xs text-zinc-500 line-clamp-2">{p.description}</p>
                    <div className="flex items-end justify-between pt-2">
                      <div className="text-lg font-bold text-green-600">NT${p.price.toLocaleString()}</div>
                      <button
                        onClick={async (e) => {
                          e.preventDefault()
                          try {
                            const res = await fetch('/api/shop/cart', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ productId: p.id, quantity: 1 }),
                            })
                            if (!res.ok) throw new Error('添加失敗')
                            alert('已添加到購物車')
                          } catch (err) {
                            alert(err instanceof Error ? err.message : '添加購物車失敗')
                          }
                        }}
                        disabled={p.stock === 0}
                        className="h-8 w-8 rounded-lg bg-green-600 text-white flex items-center justify-center hover:bg-green-700 disabled:opacity-50"
                      >
                        <ShoppingCart className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </Link>
              ))}
            </div>

            {/* 分頁 */}
            {total > pageSize && (
              <div className="flex items-center justify-center gap-4 pt-4">
                <button
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="h-9 px-4 rounded-lg border border-zinc-300 text-sm hover:bg-zinc-50 disabled:opacity-50"
                >
                  上一頁
                </button>
                <div className="text-sm text-zinc-600">
                  第 {page} / {Math.ceil(total / pageSize)} 頁
                </div>
                <button
                  onClick={() => setPage(p => p + 1)}
                  disabled={page >= Math.ceil(total / pageSize)}
                  className="h-9 px-4 rounded-lg border border-zinc-300 text-sm hover:bg-zinc-50 disabled:opacity-50"
                >
                  下一頁
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  )
}
