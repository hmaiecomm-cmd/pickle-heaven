'use client'

import React from 'react'
import Link from 'next/link'
import { Minus, Plus, Trash2 } from 'lucide-react'
import { useToast } from '@/components/ui/toast'

export interface CartItem {
  id: string
  productId: string
  name: string
  sku: string
  imageUrl: string | null
  unitPrice: number
  quantity: number
  subtotal: number
  availableQuantity: number
  problem: string | null
}

export interface Cart {
  items: CartItem[]
  subtotal: number
  hasProblem: boolean
}

export async function loadCart(): Promise<Cart> {
  const res = await fetch('/api/shop/cart', { cache: 'no-store' })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error || '取得購物車失敗')
  return body
}

export function CartClient() {
  const { toast } = useToast()
  const [cart, setCart] = React.useState<Cart | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    loadCart().then(setCart).catch((e) => setError(e.message))
  }, [])

  const call = async (url: string, init: RequestInit) => {
    setBusy(true)
    try {
      const res = await fetch(url, init.body ? { ...init, headers: { 'Content-Type': 'application/json' } } : init)
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || '更新購物車失敗')
      setCart(body.cart)
    } catch (e) {
      toast(e instanceof Error ? e.message : '更新購物車失敗', 'error')
    } finally {
      setBusy(false)
    }
  }

  const setQty = (item: CartItem, quantity: number) =>
    quantity <= 0
      ? call(`/api/cart-product?id=${item.id}`, { method: 'DELETE' })
      : call(`/api/cart-product?id=${item.id}`, { method: 'PATCH', body: JSON.stringify({ quantity }) })

  if (error) return <div className="py-12 text-center text-red-700">{error}</div>
  if (!cart) return <div className="py-12 text-center">載入中…</div>

  if (cart.items.length === 0) {
    return (
      <div className="py-12 text-center text-gray-600">
        <p className="mb-4">購物車是空的</p>
        <Link href="/shop" className="text-green-600 hover:underline">返回商城</Link>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table className="w-full text-sm">
          <thead className="border-b bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left font-semibold">商品</th>
              <th className="px-4 py-3 text-right font-semibold">單價</th>
              <th className="px-4 py-3 text-center font-semibold">數量</th>
              <th className="px-4 py-3 text-right font-semibold">小計</th>
              <th className="px-4 py-3 text-center font-semibold">移除</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {cart.items.map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-3">
                  <div className="font-medium">{item.name}</div>
                  <div className="text-xs text-gray-500">SKU {item.sku}・可購買 {item.availableQuantity} 件</div>
                  {item.problem && <div className="text-xs font-semibold text-red-600">{item.problem}</div>}
                </td>
                <td className="px-4 py-3 text-right">NT${item.unitPrice.toLocaleString()}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-center gap-2">
                    <button type="button" disabled={busy} onClick={() => void setQty(item, item.quantity - 1)} className="rounded p-1 hover:bg-gray-100" aria-label="減少數量">
                      <Minus className="h-4 w-4" aria-hidden />
                    </button>
                    <span className="w-8 text-center">{item.quantity}</span>
                    <button type="button" disabled={busy || item.quantity >= item.availableQuantity} onClick={() => void setQty(item, item.quantity + 1)} className="rounded p-1 hover:bg-gray-100 disabled:opacity-40" aria-label="增加數量">
                      <Plus className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                </td>
                <td className="px-4 py-3 text-right font-semibold">NT${item.subtotal.toLocaleString()}</td>
                <td className="px-4 py-3 text-center">
                  <button type="button" disabled={busy} onClick={() => void call(`/api/cart-product?id=${item.id}`, { method: 'DELETE' })} className="rounded p-1 text-red-600 hover:bg-red-50" aria-label={`移除 ${item.name}`}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end">
        <div className="w-full max-w-xs space-y-2">
          <div className="flex justify-between text-lg font-bold">
            <span>合計</span>
            <span>NT${cart.subtotal.toLocaleString()}</span>
          </div>
          {cart.hasProblem ? (
            <p className="rounded-lg bg-red-50 p-3 text-center text-sm text-red-700">請先調整標示紅字的商品，才能結帳</p>
          ) : (
            <Link href="/shop/checkout" className="block w-full rounded-lg bg-green-600 py-3 text-center font-semibold text-white hover:bg-green-700">前往結帳</Link>
          )}
          <Link href="/shop" className="block w-full rounded-lg border border-gray-300 py-3 text-center hover:bg-gray-50">繼續購物</Link>
        </div>
      </div>
    </div>
  )
}
