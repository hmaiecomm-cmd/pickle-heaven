'use client'

import * as React from 'react'
import { Plus, Search } from 'lucide-react'
import { useToast } from '@/components/ui/toast'

export function OutboundClient() {
  const [shipments, setShipments] = React.useState<any[]>([])
  const [loading, setLoading] = React.useState(false)
  const [search, setSearch] = React.useState('')
  const [selectedShipment, setSelectedShipment] = React.useState<string | null>(null)
  const { toast } = useToast()

  const loadShipments = React.useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/admin/shipments${search ? `?q=${search}` : ''}`)
      if (!res.ok) throw new Error('取得出貨單失敗')
      setShipments(await res.json())
    } catch (err) {
      toast(err instanceof Error ? err.message : '取得出貨單失敗', 'error')
    } finally {
      setLoading(false)
    }
  }, [search, toast])

  React.useEffect(() => {
    void loadShipments()
  }, [loadShipments])

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜尋訂單號、出貨單號、物流編號..."
            className="h-10 w-full rounded-lg border border-zinc-300 pl-9 pr-3 text-sm"
          />
        </div>
        <button className="flex h-10 items-center gap-2 rounded-lg bg-green-600 px-4 text-sm font-medium text-white hover:bg-green-700">
          <Plus className="h-4 w-4" />
          新增出貨單
        </button>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden">
        {shipments.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-600">
            {loading ? '載入中...' : '沒有出貨單'}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">出貨單號</th>
                <th className="px-4 py-3 text-left font-semibold">訂單編號</th>
                <th className="px-4 py-3 text-left font-semibold">客人</th>
                <th className="px-4 py-3 text-left font-semibold">物流公司</th>
                <th className="px-4 py-3 text-left font-semibold">物流編號</th>
                <th className="px-4 py-3 text-center font-semibold">狀態</th>
                <th className="px-4 py-3 text-center font-semibold">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {shipments.map((ship) => (
                <tr key={ship.id} className="hover:bg-zinc-50">
                  <td className="px-4 py-3 font-mono font-medium">{ship.code}</td>
                  <td className="px-4 py-3">{ship.order?.code}</td>
                  <td className="px-4 py-3">{ship.order?.recipientName}</td>
                  <td className="px-4 py-3 text-xs">{ship.shippingCompany || '—'}</td>
                  <td className="px-4 py-3 font-mono text-xs">{ship.trackingNumber || '未設定'}</td>
                  <td className="px-4 py-3 text-center text-xs">
                    <span className={`inline-block px-2 py-1 rounded-full ${
                      ship.status === 'DELIVERED' ? 'bg-green-100 text-green-700' :
                      ship.status === 'SHIPPED' ? 'bg-blue-100 text-blue-700' :
                      ship.status === 'PENDING' ? 'bg-amber-100 text-amber-700' :
                      'bg-gray-100 text-gray-700'
                    }`}>
                      {ship.status === 'PENDING' ? '待出貨' : ship.status === 'SHIPPED' ? '已出貨' : ship.status === 'DELIVERED' ? '已送達' : '已取消'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() => setSelectedShipment(ship.id)}
                      className="text-green-600 hover:underline text-xs font-medium"
                    >
                      檢視
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
