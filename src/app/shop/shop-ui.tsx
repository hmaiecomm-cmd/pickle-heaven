'use client'

export interface ShopProduct {
  id: string
  name: string
  sku: string
  description: string | null
  imageUrl: string | null
  images: string[]
  price: number
  msrp: number | null
  categoryId: string
  categoryName: string | null
  availableQuantity: number
}

export async function addToCart(productId: string, quantity = 1): Promise<number> {
  const res = await fetch('/api/shop/cart', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ productId, quantity }) })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || '加入購物車失敗')
  return (body.cart?.items ?? []).reduce((n: number, i: { quantity: number }) => n + i.quantity, 0)
}

export async function cartCount(): Promise<number> {
  const res = await fetch('/api/shop/cart', { cache: 'no-store' })
  if (!res.ok) return 0
  const body = await res.json()
  return (body.items ?? []).reduce((n: number, i: { quantity: number }) => n + i.quantity, 0)
}

export function Price({ price, msrp, size = 'md' }: { price: number; msrp: number | null; size?: 'md' | 'lg' }) {
  return (
    <span className="inline-flex items-baseline gap-2">
      <span className={size === 'lg' ? 'text-3xl font-bold text-green-600' : 'text-lg font-bold text-green-600'}>NT${price.toLocaleString()}</span>
      {msrp != null && msrp > price && <span className="text-sm text-zinc-400 line-through">NT${msrp.toLocaleString()}</span>}
    </span>
  )
}

export function StockBadge({ available }: { available: number }) {
  return (
    <span className={`rounded-full px-2 py-1 text-xs ${available > 0 ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
      {available > 0 ? `庫存 ${available}` : '缺貨'}
    </span>
  )
}
