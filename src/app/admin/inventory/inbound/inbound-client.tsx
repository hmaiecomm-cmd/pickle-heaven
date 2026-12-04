'use client'

import * as React from 'react'
import { Plus, Search, Trash2 } from 'lucide-react'
import { useToast } from '@/components/ui/toast'

export function InboundClient() {
  const [tab, setTab] = React.useState<'orders' | 'suppliers'>('orders')
  const [orders, setOrders] = React.useState<any[]>([])
  const [suppliers, setSuppliers] = React.useState<any[]>([])
  const [loading, setLoading] = React.useState(false)
  const [search, setSearch] = React.useState('')
  const [showNewOrder, setShowNewOrder] = React.useState(false)
  const { toast } = useToast()

  const loadOrders = React.useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/admin/purchase-orders${search ? `?q=${search}` : ''}`)
      if (!res.ok) throw new Error('取得進貨單失敗')
      setOrders(await res.json())
    } catch (err) {
      toast(err instanceof Error ? err.message : '取得進貨單失敗', 'error')
    } finally {
      setLoading(false)
    }
  }, [search, toast])

  const loadSuppliers = React.useCallback(async () => {
    try {
      const res = await fetch('/api/admin/suppliers')
      if (!res.ok) throw new Error('取得供應商失敗')
      setSuppliers((await res.json()).data ?? [])
    } catch (err) {
      toast(err instanceof Error ? err.message : '取得供應商失敗', 'error')
    }
  }, [toast])

  React.useEffect(() => {
    if (tab === 'orders') loadOrders()
    else loadSuppliers()
  }, [tab, loadOrders, loadSuppliers])

  return (
    <div className="space-y-4">
      {/* 分頁 */}
      <div className="flex gap-1 border-b border-zinc-200">
        {[
          { value: 'orders' as const, label: '進貨單' },
          { value: 'suppliers' as const, label: '供應商' },
        ].map((t) => (
          <button
            key={t.value}
            onClick={() => setTab(t.value)}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              tab === t.value
                ? 'border-b-2 border-green-600 text-green-600'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 進貨單 */}
      {tab === 'orders' && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜尋進貨單號、供應商..."
                className="h-10 w-full rounded-lg border border-zinc-300 pl-9 pr-3 text-sm"
              />
            </div>
            <button
              onClick={() => setShowNewOrder(!showNewOrder)}
              className="flex h-10 items-center gap-2 rounded-lg bg-green-600 px-4 text-sm font-medium text-white hover:bg-green-700"
            >
              <Plus className="h-4 w-4" />
              新增進貨單
            </button>
          </div>

          {showNewOrder && (
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 space-y-3">
              <h3 className="font-semibold">新增進貨單</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <select className="h-10 rounded-lg border border-zinc-300 px-3 text-sm">
                  <option>選擇供應商</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <input type="date" className="h-10 rounded-lg border border-zinc-300 px-3 text-sm" placeholder="預期交貨日期" />
              </div>
              <div className="flex gap-2">
                <button className="flex-1 h-10 rounded-lg bg-green-600 text-white text-sm font-medium hover:bg-green-700">
                  建立進貨單
                </button>
                <button onClick={() => setShowNewOrder(false)} className="h-10 rounded-lg border border-zinc-300 px-4 text-sm">
                  取消
                </button>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden">
            {orders.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-600">
                {loading ? '載入中...' : '沒有進貨單'}
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold">進貨單號</th>
                    <th className="px-4 py-3 text-left font-semibold">供應商</th>
                    <th className="px-4 py-3 text-left font-semibold">下單日期</th>
                    <th className="px-4 py-3 text-right font-semibold">金額</th>
                    <th className="px-4 py-3 text-center font-semibold">狀態</th>
                    <th className="px-4 py-3 text-center font-semibold">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {orders.map((order) => (
                    <tr key={order.id} className="hover:bg-zinc-50">
                      <td className="px-4 py-3 font-mono font-medium">{order.code}</td>
                      <td className="px-4 py-3">{order.supplier?.name}</td>
                      <td className="px-4 py-3 text-xs text-zinc-600">
                        {new Date(order.orderedAt).toLocaleDateString('zh-TW')}
                      </td>
                      <td className="px-4 py-3 text-right">NT${order.totalAmount.toLocaleString()}</td>
                      <td className="px-4 py-3 text-center text-xs">
                        <span className={`inline-block px-2 py-1 rounded-full ${
                          order.status === 'RECEIVED' ? 'bg-green-100 text-green-700' :
                          order.status === 'PENDING' ? 'bg-amber-100 text-amber-700' :
                          'bg-gray-100 text-gray-700'
                        }`}>
                          {order.status === 'DRAFT' ? '草稿' : order.status === 'PENDING' ? '待交貨' : '已收貨'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button className="text-green-600 hover:underline text-xs font-medium">檢視</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* 供應商 */}
      {tab === 'suppliers' && (
        <div className="space-y-3">
          <button className="flex h-10 items-center gap-2 rounded-lg bg-green-600 px-4 text-sm font-medium text-white hover:bg-green-700">
            <Plus className="h-4 w-4" />
            新增供應商
          </button>

          <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden">
            {suppliers.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-600">沒有供應商</div>
            ) : (
              <table className="w-full text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold">供應商名稱</th>
                    <th className="px-4 py-3 text-left font-semibold">聯絡人</th>
                    <th className="px-4 py-3 text-left font-semibold">電話</th>
                    <th className="px-4 py-3 text-left font-semibold">Email</th>
                    <th className="px-4 py-3 text-center font-semibold">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {suppliers.map((s) => (
                    <tr key={s.id} className="hover:bg-zinc-50">
                      <td className="px-4 py-3 font-medium">{s.name}</td>
                      <td className="px-4 py-3">{s.contactName}</td>
                      <td className="px-4 py-3">{s.contactPhone}</td>
                      <td className="px-4 py-3">{s.email}</td>
                      <td className="px-4 py-3 text-center">
                        <button className="text-green-600 hover:underline text-xs font-medium">編輯</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
