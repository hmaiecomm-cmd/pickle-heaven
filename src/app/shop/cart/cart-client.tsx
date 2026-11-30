"use client"
import React from "react"
import Link from "next/link"
import { Plus, Minus, Trash2 } from "lucide-react"

interface CartItem {
  id: string
  name: string
  price: number
  qty: number
}

export function CartClient() {
  const [items, setItems] = React.useState<CartItem[]>([])
  const [mounted, setMounted] = React.useState(false)

  React.useEffect(() => {
    setMounted(true)
    const saved = localStorage.getItem("cart")
    if (saved) setItems(JSON.parse(saved))
  }, [])

  const updateCart = (newItems: CartItem[]) => {
    setItems(newItems)
    localStorage.setItem("cart", JSON.stringify(newItems))
  }

  const updateQty = (id: string, qty: number) => {
    if (qty <= 0) {
      updateCart(items.filter(i => i.id !== id))
    } else {
      updateCart(items.map(i => i.id === id ? { ...i, qty } : i))
    }
  }

  const removeItem = (id: string) => {
    updateCart(items.filter(i => i.id !== id))
  }

  if (!mounted) return <div>加载中...</div>

  const total = items.reduce((sum, i) => sum + i.price * i.qty, 0)

  return (
    <div className="space-y-6">
      {items.length === 0 ? (
        <div className="text-center py-12 text-gray-600">
          <p className="mb-4">购物车是空的</p>
          <Link href="/shop" className="text-green-600 hover:underline">返回商城</Link>
        </div>
      ) : (
        <>
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">商品</th>
                  <th className="px-4 py-3 text-right font-semibold">单价</th>
                  <th className="px-4 py-3 text-center font-semibold">数量</th>
                  <th className="px-4 py-3 text-right font-semibold">小计</th>
                  <th className="px-4 py-3 text-center font-semibold">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {items.map(item => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">{item.name}</td>
                    <td className="px-4 py-3 text-right">NT${item.price.toLocaleString()}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-2">
                        <button onClick={() => updateQty(item.id, item.qty - 1)} className="p-1 hover:bg-gray-100 rounded">
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="w-8 text-center">{item.qty}</span>
                        <button onClick={() => updateQty(item.id, item.qty + 1)} className="p-1 hover:bg-gray-100 rounded">
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">NT${(item.price * item.qty).toLocaleString()}</td>
                    <td className="px-4 py-3 text-center">
                      <button onClick={() => removeItem(item.id)} className="text-red-600 hover:bg-red-50 p-1 rounded">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end">
            <div className="space-y-2 w-80 border-l pl-4">
              <div className="flex justify-between text-lg font-bold">
                <span>合计</span>
                <span>NT${total.toLocaleString()}</span>
              </div>
              <Link href="/shop/checkout" className="block w-full bg-green-600 text-white py-3 rounded-lg text-center font-semibold hover:bg-green-700">
                前往结帐
              </Link>
              <Link href="/shop" className="block w-full border border-gray-300 text-center py-3 rounded-lg hover:bg-gray-50">
                继续购物
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
