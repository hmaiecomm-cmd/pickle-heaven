import Link from 'next/link'
import { pagePermission } from '@/lib/admin-auth'
import { Forbidden, PageTitle } from '@/components/admin/page-bits'

export const metadata = { title: '商品訂單' }
export const dynamic = 'force-dynamic'

const TAB_CONFIG = [
  { label: '訂單列表', value: 'list' },
  { label: '進貨管理', value: 'inbound' },
  { label: '出貨管理', value: 'outbound' },
  { label: '庫存異動紀錄', value: 'inventory' },
] as const

export default async function ProductsOrderPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return <Forbidden />

  const sp = await searchParams
  const tab = (sp.section as any) || 'list'

  return (
    <div>
      <PageTitle title="商品訂單" desc="管理商品訂單、進貨、出貨與庫存" />

      {/* 子導航標籤 */}
      <div className="mb-6 flex gap-1 border-b border-zinc-200">
        {TAB_CONFIG.map((t) => (
          <Link
            key={t.value}
            href={`/admin/bookings/products?section=${t.value}`}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              tab === t.value
                ? 'border-b-2 border-green-600 text-green-600'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {/* 內容區域 */}
      <div className="space-y-4">
        {tab === 'list' && (
          <div className="text-sm text-muted">
            <p>訂單列表功能已整合至 /admin/bookings 的「商品訂單」標籤頁</p>
          </div>
        )}
        {tab === 'inbound' && (
          <div className="rounded-2xl border border-zinc-200 bg-white p-6">
            <h2 className="text-xl font-semibold mb-4">進貨管理</h2>
            <p className="text-muted">管理商品進貨單、供應商、庫存補充</p>
            {/* 進貨管理內容將在此實裝 */}
          </div>
        )}
        {tab === 'outbound' && (
          <div className="rounded-2xl border border-zinc-200 bg-white p-6">
            <h2 className="text-xl font-semibold mb-4">出貨管理</h2>
            <p className="text-muted">管理商品出貨、物流跟蹤、送達確認</p>
            {/* 出貨管理內容將在此實裝 */}
          </div>
        )}
        {tab === 'inventory' && (
          <div className="rounded-2xl border border-zinc-200 bg-white p-6">
            <h2 className="text-xl font-semibold mb-4">庫存異動紀錄</h2>
            <p className="text-muted">查看所有庫存進出與調整紀錄</p>
            {/* 庫存異動紀錄內容將在此實裝 */}
          </div>
        )}
      </div>
    </div>
  )
}
