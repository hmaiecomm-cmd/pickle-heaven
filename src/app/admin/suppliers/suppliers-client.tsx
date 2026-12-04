'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { Pill } from '@/components/admin/page-bits'
import { INTEGRATION_MODE, SUPPLIER_STATUS } from '@/lib/supplier-labels'
import { SupplierForm, type SupplierDTO } from './supplier-form'

type Row = SupplierDTO & { productCount: number; pendingImports: number }

const fmt = (v: string | null) => (v ? new Date(v).toLocaleString('zh-TW', { hour12: false }) : '—')

export function SuppliersClient({ initial }: { initial: Row[] }) {
  const router = useRouter()
  const [creating, setCreating] = React.useState(initial.length === 0)
  const [showEnded, setShowEnded] = React.useState(false)
  const rows = initial.filter((r) => showEnded || r.active)

  return (
    <div className="space-y-4">
      {creating ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-6">
          <h3 className="mb-4 font-semibold">新增供應商</h3>
          <SupplierForm onSaved={(s) => router.push(`/admin/suppliers/${s.id}`)} onCancel={initial.length ? () => setCreating(false) : undefined} />
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-sm text-zinc-600">
            <input type="checkbox" checked={showEnded} onChange={(e) => setShowEnded(e.target.checked)} />
            顯示已結束合作
          </label>
          <button type="button" onClick={() => setCreating(true)} className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700">
            <Plus className="h-4 w-4" aria-hidden />新增供應商
          </button>
        </div>
      )}

      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 text-left text-xs text-zinc-500">
              <tr>
                <th className="px-4 py-2">供應商</th>
                <th className="px-4 py-2">狀態</th>
                <th className="px-4 py-2">串接模式</th>
                <th className="px-4 py-2">最後連線</th>
                <th className="px-4 py-2 text-right">連續失敗</th>
                <th className="px-4 py-2 text-right">商品／待審</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const st = SUPPLIER_STATUS[r.status] ?? { label: r.status, tone: 'gray' as const }
                return (
                  <tr key={r.id} className="border-t border-zinc-100 hover:bg-zinc-50">
                    <td className="px-4 py-3">
                      <Link href={`/admin/suppliers/${r.id}`} className="font-medium text-brand-700 hover:underline">{r.name}</Link>
                      <div className="text-xs text-zinc-500">{r.code}{r.companyName ? `・${r.companyName}` : ''}</div>
                    </td>
                    <td className="px-4 py-3"><Pill tone={st.tone}>{st.label}</Pill></td>
                    <td className="px-4 py-3 text-xs">{INTEGRATION_MODE[r.integrationMode] ?? r.integrationMode}</td>
                    <td className="px-4 py-3 text-xs">
                      {fmt(r.lastConnectionAt)}
                      {r.lastErrorMessage && <div className="max-w-xs truncate text-red-600" title={r.lastErrorMessage}>{r.lastErrorMessage}</div>}
                    </td>
                    <td className={`px-4 py-3 text-right ${r.failureCount ? 'font-semibold text-red-600' : ''}`}>{r.failureCount}</td>
                    <td className="px-4 py-3 text-right">{r.productCount}／{r.pendingImports}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
