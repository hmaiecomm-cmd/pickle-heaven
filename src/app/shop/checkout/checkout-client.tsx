"use client"
import React from "react"
import Link from "next/link"
import { useToast } from "@/components/ui/toast"

interface CartItem {
  id: string
  name: string
  price: number
  qty: number
}

export function CheckoutClient() {
  const [items, setItems] = React.useState<CartItem[]>([])
  const [name, setName] = React.useState("")
  const [phone, setPhone] = React.useState("")
  const [address, setAddress] = React.useState("")
  const [method, setMethod] = React.useState("tappay")
  const [loading, setLoading] = React.useState(false)
  const { toast } = useToast()

  React.useEffect(() => {
    const saved = localStorage.getItem("cart")
    if (saved) setItems(JSON.parse(saved))
  }, [])

  const total = items.reduce((sum, i) => sum + i.price * i.qty, 0)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name || !phone || !address) {
      toast("请填写完整收货信息", "error")
      return
    }

    setLoading(true)
    try {
      const res = await fetch("/api/product-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items,
          recipientName: name,
          recipientPhone: phone,
          recipientAddress: address,
          paymentMethod: method,
          total,
        }),
      })

      if (!res.ok) throw new Error("创建订单失败")
      const order = await res.json()

      localStorage.removeItem("cart")
      toast(`订单 ${order.code} 创建成功`, "success")

      setTimeout(() => {
        window.location.href = `/shop/order/${order.id}`
      }, 1000)
    } catch (err) {
      toast(err instanceof Error ? err.message : "错误", "error")
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={submit} className="max-w-2xl space-y-6">
      {/* 订单摘要 */}
      <div className="bg-gray-50 p-4 rounded-lg">
        <h3 className="font-semibold mb-3">订单摘要</h3>
        {items.map(item => (
          <div key={item.id} className="flex justify-between text-sm py-2 border-b">
            <span>{item.name} × {item.qty}</span>
            <span>NT${(item.price * item.qty).toLocaleString()}</span>
          </div>
        ))}
        <div className="flex justify-between font-bold text-lg pt-2">
          <span>合计</span>
          <span>NT${total.toLocaleString()}</span>
        </div>
      </div>

      {/* 收货信息 */}
      <div className="space-y-3">
        <h3 className="font-semibold">收货信息</h3>
        <input
          type="text"
          placeholder="收件人姓名"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full px-3 py-2 border rounded-lg text-sm"
          required
        />
        <input
          type="tel"
          placeholder="电话"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="w-full px-3 py-2 border rounded-lg text-sm"
          required
        />
        <textarea
          placeholder="收货地址"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          rows={3}
          className="w-full px-3 py-2 border rounded-lg text-sm"
          required
        />
      </div>

      {/* 付款方式 */}
      <div className="space-y-3">
        <h3 className="font-semibold">付款方式</h3>
        <label className="flex items-center gap-2 p-2 border rounded-lg cursor-pointer hover:bg-gray-50">
          <input type="radio" name="method" value="tappay" checked={method === "tappay"} onChange={(e) => setMethod(e.target.value)} />
          <span>信用卡 (TapPay)</span>
        </label>
        <label className="flex items-center gap-2 p-2 border rounded-lg cursor-pointer hover:bg-gray-50">
          <input type="radio" name="method" value="linepay" checked={method === "linepay"} onChange={(e) => setMethod(e.target.value)} />
          <span>LINE Pay</span>
        </label>
      </div>

      {/* 按钮 */}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={loading}
          className="flex-1 bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 disabled:opacity-50"
        >
          {loading ? "处理中..." : "确认订单"}
        </button>
        <Link href="/shop/cart" className="px-4 py-3 border rounded-lg text-center hover:bg-gray-50">
          返回
        </Link>
      </div>
    </form>
  )
}
