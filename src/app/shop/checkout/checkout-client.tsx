'use client'

import React from 'react'
import Link from 'next/link'
import { useToast } from '@/components/ui/toast'
import { LoginButtons } from '@/components/login-buttons'
import { loadCart, type Cart } from '../cart/cart-client'

const METHODS = ['宅配', '到場取貨'] as const

export function CheckoutClient() {
  const { toast } = useToast()
  const [cart, setCart] = React.useState<Cart | null>(null)
  const [name, setName] = React.useState('')
  const [phone, setPhone] = React.useState('')
  const [address, setAddress] = React.useState('')
  const [method, setMethod] = React.useState<(typeof METHODS)[number]>('宅配')
  const [loading, setLoading] = React.useState(false)
  const [needLogin, setNeedLogin] = React.useState(false)

  React.useEffect(() => {
    loadCart().then(setCart).catch((e) => toast(e.message, 'error'))
  }, [toast])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const res = await fetch('/api/product-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipientName: name, recipientPhone: phone, recipientAddress: method === '到場取貨' ? address || '到場取貨' : address, shippingMethod: method }),
      })
      const body = await res.json().catch(() => ({}))
      if (res.status === 401) {
        setNeedLogin(true)
        throw new Error('請先登入會員再結帳')
      }
      if (!res.ok) throw new Error(body.error || '建立訂單失敗')
      toast(`訂單 ${body.code} 已建立`, 'success')
      window.location.href = `/shop/order/${body.id}`
    } catch (err) {
      toast(err instanceof Error ? err.message : '建立訂單失敗', 'error')
      setLoading(false)
    }
  }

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
    <form onSubmit={submit} className="max-w-2xl space-y-6">
      <div className="rounded-lg bg-gray-50 p-4">
        <h3 className="mb-3 font-semibold">訂單摘要</h3>
        {cart.items.map((item) => (
          <div key={item.id} className="flex justify-between border-b py-2 text-sm">
            <span>{item.name} × {item.quantity}</span>
            <span>NT${item.subtotal.toLocaleString()}</span>
          </div>
        ))}
        <div className="flex justify-between pt-2 text-lg font-bold">
          <span>合計</span>
          <span>NT${cart.subtotal.toLocaleString()}</span>
        </div>
        <p className="mt-2 text-xs text-gray-500">金額以送出當下的商品價格與庫存為準。</p>
      </div>

      <div className="space-y-3">
        <h3 className="font-semibold">取貨方式</h3>
        <div className="flex gap-2">
          {METHODS.map((m) => (
            <label key={m} className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2 ${method === m ? 'border-green-600 bg-green-50' : 'hover:bg-gray-50'}`}>
              <input type="radio" name="method" value={m} checked={method === m} onChange={() => setMethod(m)} />
              <span>{m}</span>
            </label>
          ))}
        </div>
        <input type="text" placeholder="收件人姓名" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border px-3 py-2 text-sm" maxLength={50} required />
        <input type="tel" placeholder="電話" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-lg border px-3 py-2 text-sm" maxLength={30} required />
        <textarea
          placeholder={method === '宅配' ? '收件地址' : '備註（選填，例如預計取貨日期）'}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          rows={3}
          maxLength={200}
          className="w-full rounded-lg border px-3 py-2 text-sm"
          required={method === '宅配'}
        />
      </div>

      <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
        送出後訂單為「待付款」，並會為你保留商品庫存。場館確認收款後安排出貨或通知取貨；逾時未付款會自動取消並釋放庫存。
      </div>

      {needLogin && (
        <div className="space-y-2 text-sm">
          <p>登入會員後即可送出訂單，購物車內容會保留。</p>
          <LoginButtons next="/shop/checkout" label="登入後結帳" />
        </div>
      )}

      <div className="flex gap-2">
        <button type="submit" disabled={loading || cart.hasProblem} className="flex-1 rounded-lg bg-green-600 py-3 font-semibold text-white hover:bg-green-700 disabled:opacity-50">
          {loading ? '處理中…' : '確認訂單'}
        </button>
        <Link href="/shop/cart" className="rounded-lg border px-4 py-3 text-center hover:bg-gray-50">返回購物車</Link>
      </div>
    </form>
  )
}
