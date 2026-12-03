'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, ChevronLeft, ChevronRight, Filter, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useToast } from '@/components/ui/toast'
import { Pill } from '@/components/admin/page-bits'
import { useAiFilters } from '@/components/admin/ai-context'
import type { OrderListResult } from '@/server/admin-orders'
import { searchOrdersAction } from '@/server/admin-ops-actions'
import { OrderDetailPanel, orderStateOf } from './order-detail-panel'
import type { PointsLedger, Voucher, User } from '@prisma/client'

export const PAYMENT = { PENDING: ['待付款', 'amber'], PAID: ['已付款', 'green'], FAILED: ['付款失敗', 'red'], UNPAID: ['未付款', 'gray'] } as const
export const ORDER = { ACTIVE: ['有效', 'blue'], CANCELLED: ['已取消', 'gray'], EXPIRED: ['已過期', 'gray'], COMPLETED: ['已完成', 'green'], REFUND_PENDING: ['款項待退', 'red'] } as const
export const REFUND = { NONE: ['無退款', 'gray'], PROCESSING: ['處理中', 'blue'], PARTIAL: ['部分退款', 'amber'], FULL: ['全額退款', 'violet'], FAILED: ['退款失敗', 'red'], MANUAL: ['待人工退款', 'amber'] } as const
export const INVOICE = {
  NONE: ['未開立', 'gray'],
  INTERNAL: ['內部紀錄', 'gray'],
  ISSUING: ['開立中', 'blue'],
  ISSUED: ['已開立', 'green'],
  MODIFYING: ['異動中', 'blue'],
  MODIFY_FAILED: ['異動失敗', 'red'],
  VOIDED: ['已作廢', 'gray'],
} as const

export const POINTS_KIND = {
  ADMIN_ADD: '後台加點',
  ADMIN_DEDUCT: '後台扣點',
  REDEEM: '結帳折抵',
  REFUND: '退款回補',
  RELEASE: '訂單取消歸還',
} as const

export const VOUCHER_STATUS = {
  ACTIVE: '有效',
  USED: '已使用',
  EXPIRED: '已過期',
  REVOKED: '已撤銷',
} as const

export function StatusPill({ map, value }: { map: Record<string, readonly [string, string]>; value: string }) {
  const [label, tone] = map[value] ?? [value, 'gray']
  return <Pill tone={tone as 'gray'}>{label}</Pill>
}

type Query = OrderListResult['query']
type PointsLedgerWithUser = PointsLedger & { user: User | null }
type VoucherWithUser = Voucher & { user: User | null }

const sel = 'h-10 rounded-lg border border-zinc-300 bg-white px-2 text-sm'

export function TransactionsClient({
  initial,
  courts,
  pointsLedger = [],
  vouchers = [],
  openOrderId,
  openRefund,
  openTab,
  perms,
  section,
}: {
  initial: OrderListResult
  courts: { id: string; name: string }[]
  pointsLedger?: PointsLedgerWithUser[]
  vouchers?: VoucherWithUser[]
  openOrderId: string | null
  openRefund: boolean
  openTab?: 'venue' | 'activity' | 'products' | 'product-management' | 'points'
  perms: { refund: boolean; invoice: boolean; access?: boolean; accessGrant?: boolean }
  section?: string
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [tab, setTab] = React.useState<'venue' | 'activity' | 'products' | 'product-management' | 'points'>(openTab || 'venue')
  const [productSection, setProductSection] = React.useState<string>(section || 'list')
  const [data, setData] = React.useState(initial)
  const [draft, setDraft] = React.useState<Query>(initial.query)
  const [loading, setLoading] = React.useState(false)
  const [orderId, setOrderId] = React.useState<string | null>(openOrderId)
  const [expandAdvanced, setExpandAdvanced] = React.useState(false)
  const [pointsSearch, setPointsSearch] = React.useState('')
  const [vouchersSearch, setVouchersSearch] = React.useState('')

  const filterSummary = [
    data.query.q && `關鍵字「${data.query.q}」`,
    (data.query.from || data.query.to) && `${{ created: '下單', play: '預約', paid: '付款' }[data.query.dateType]}日期 ${data.query.from || '…'}～${data.query.to || '…'}`,
    data.query.payment && `付款：${PAYMENT[data.query.payment][0]}`,
    data.query.order && `訂單：${ORDER[data.query.order][0]}`,
    data.query.refund && `退款：${REFUND[data.query.refund][0]}`,
  ]
    .filter(Boolean)
    .join('、')
  useAiFilters(filterSummary || null)

  const run = async (q: Query) => {
    setLoading(true)
    try {
      const res = await searchOrdersAction(q)
      if (!res.ok) return toast(res.error, 'error')
      setData(res.data)
      const params = new URLSearchParams()
      const entries: [string, string | number][] = [
        ['q', q.q], ['dateType', q.dateType], ['from', q.from], ['to', q.to], ['courtId', q.courtId], ['type', q.type],
        ['payment', q.payment], ['order_status', q.order], ['refund_status', q.refund], ['invoice', q.invoice], ['sort', q.sort], ['page', q.page],
      ]
      for (const [k, v] of entries) if (v && !(k === 'dateType' && v === 'play') && !(k === 'type' && v === 'all') && !(k === 'sort' && v === 'created_desc') && !(k === 'page' && v === 1)) params.set(k, String(v))
      if (orderId) params.set('order', orderId)
      params.set('tab', tab)
      router.replace(`/admin/bookings${params.size ? `?${params}` : ''}`, { scroll: false })
    } finally {
      setLoading(false)
    }
  }

  const search = (e?: React.FormEvent) => {
    e?.preventDefault()
    void run({ ...draft, page: 1 })
  }
  const clear = () => {
    const empty: Query = { ...initial.query, q: '', from: '', to: '', courtId: '', type: 'all', payment: '', order: '', refund: '', invoice: '', dateType: 'play', sort: 'created_desc', page: 1 }
    setDraft(empty)
    void run(empty)
  }
  // 選取訂單只改網址參數，不重新向伺服器取列表；重新整理後仍停在同一筆
  const selectOrder = (id: string | null) => {
    setOrderId(id)
    const url = new URL(window.location.href)
    if (id) url.searchParams.set('order', id)
    else url.searchParams.delete('order')
    url.searchParams.delete('refund')
    window.history.replaceState(null, '', url.toString())
  }
  // 桌機與平板橫式左右並排：沒有指定訂單時預設選第一筆；手機維持先看列表
  React.useEffect(() => {
    if (tab === 'venue' && !openOrderId && initial.rows[0] && window.matchMedia('(min-width: 1024px)').matches) setOrderId(initial.rows[0].id)
  }, [tab, openOrderId, initial.rows])

  const filteredLedger = pointsLedger.filter(p => {
    const search_text = pointsSearch.toLowerCase()
    if (!search_text) return true
    return (
      p.user?.displayName.toLowerCase().includes(search_text) ||
      p.user?.email?.toLowerCase().includes(search_text) ||
      p.reason.toLowerCase().includes(search_text)
    )
  })

  const filteredVouchers = vouchers.filter(v => {
    const search_text = vouchersSearch.toLowerCase()
    if (!search_text) return true
    return (
      v.user?.displayName.toLowerCase().includes(search_text) ||
      v.user?.email?.toLowerCase().includes(search_text) ||
      v.title.toLowerCase().includes(search_text) ||
      v.code.toLowerCase().includes(search_text)
    )
  })

  const getVoucherStatus = (v: Voucher) => {
    if (v.revokedAt) return 'REVOKED'
    if (v.usedAt) return 'USED'
    if (v.expiresAt && v.expiresAt < new Date()) return 'EXPIRED'
    return 'ACTIVE'
  }

  return (
    <div className="space-y-4">
      {tab === 'venue' && (
        <div className="lg:grid lg:grid-cols-[minmax(0,41fr)_minmax(0,59fr)] lg:items-start lg:gap-4">
          <div className={cn('space-y-3', orderId && 'hidden lg:block')}>
            <form onSubmit={search} className="space-y-2">
              <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden />
                  <input
                    value={draft.q}
                    onChange={(e) => setDraft({ ...draft, q: e.target.value })}
                    placeholder="輸入姓名、Email、電話或訂單編號"
                    className="h-12 w-full rounded-xl border border-[#d7dfcf] bg-white pl-9 pr-3 text-sm"
                    aria-label="搜尋姓名、Email、電話或訂單編號"
                  />
                </div>
                <button type="submit" disabled={loading} className="h-12 shrink-0 rounded-xl bg-[#1f4d34] px-4 text-sm font-semibold text-white disabled:opacity-40">
                  搜尋
                </button>
                <button
                  type="button"
                  onClick={() => setExpandAdvanced(!expandAdvanced)}
                  aria-expanded={expandAdvanced}
                  className={cn('flex h-12 shrink-0 items-center gap-1.5 rounded-xl border bg-white px-3 text-sm', expandAdvanced ? 'border-[#7cb342] text-[#1f4d34]' : 'border-[#d7dfcf]')}
                >
                  <Filter className="h-4 w-4" aria-hidden />
                  篩選
                  <ChevronDown className={cn('h-4 w-4 transition-transform', expandAdvanced && 'rotate-180')} aria-hidden />
                </button>
              </div>

              {expandAdvanced && (
                <div className="space-y-2 rounded-2xl border border-[#e3e8dc] bg-white p-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-muted">日期類型</span>
                      <select className={cn(sel, 'w-full')} value={draft.dateType} onChange={(e) => setDraft({ ...draft, dateType: e.target.value as Query['dateType'] })}>
                        <option value="play">預約日期</option>
                        <option value="created">下單日期</option>
                        <option value="paid">付款日期</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-muted">場地</span>
                      <select className={cn(sel, 'w-full')} value={draft.courtId} onChange={(e) => setDraft({ ...draft, courtId: e.target.value })}>
                        <option value="">全部場地</option>
                        {courts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-muted">起始日期</span>
                      <input type="date" className={cn(sel, 'w-full')} value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-muted">結束日期</span>
                      <input type="date" className={cn(sel, 'w-full')} value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-muted">付款狀態</span>
                      <select className={cn(sel, 'w-full')} value={draft.payment} onChange={(e) => setDraft({ ...draft, payment: e.target.value as Query['payment'] })}>
                        <option value="">全部狀態</option>
                        {Object.entries(PAYMENT).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-muted">訂單狀態</span>
                      <select className={cn(sel, 'w-full')} value={draft.order} onChange={(e) => setDraft({ ...draft, order: e.target.value as Query['order'] })}>
                        <option value="">全部狀態</option>
                        {Object.entries(ORDER).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-muted">退款狀態</span>
                      <select className={cn(sel, 'w-full')} value={draft.refund} onChange={(e) => setDraft({ ...draft, refund: e.target.value as Query['refund'] })}>
                        <option value="">全部狀態</option>
                        {Object.entries(REFUND).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-muted">發票狀態</span>
                      <select className={cn(sel, 'w-full')} value={draft.invoice} onChange={(e) => setDraft({ ...draft, invoice: e.target.value as Query['invoice'] })}>
                        <option value="">全部狀態</option>
                        <option value="NONE">未開立</option>
                        <option value="HAS">已有發票紀錄</option>
                      </select>
                    </label>
                    <label className="block sm:col-span-2">
                      <span className="mb-1 block text-xs font-medium text-muted">排序</span>
                      <select className={cn(sel, 'w-full')} value={draft.sort} onChange={(e) => setDraft({ ...draft, sort: e.target.value as Query['sort'] })}>
                        <option value="created_desc">下單日期（新到舊）</option>
                        <option value="created_asc">下單日期（舊到新）</option>
                        <option value="play_desc">預約日期（新到舊）</option>
                        <option value="play_asc">預約日期（舊到新）</option>
                        <option value="total_desc">金額（高到低）</option>
                        <option value="total_asc">金額（低到高）</option>
                      </select>
                    </label>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button type="submit" disabled={loading} className="h-11 flex-1 rounded-xl bg-[#1f4d34] text-sm font-semibold text-white disabled:opacity-40">套用篩選</button>
                    <button type="button" onClick={clear} className="h-11 rounded-xl border border-zinc-300 px-4 text-sm">清除條件</button>
                  </div>
                </div>
              )}
            </form>

            <div className={cn('overflow-hidden rounded-2xl border border-[#e3e8dc] bg-white transition-opacity', loading && 'opacity-60')}>
              <div className="hidden grid-cols-[minmax(0,1.15fr)_minmax(0,1.25fr)_auto_auto] gap-3 border-b border-[#eef1e9] bg-[#fafcf7] px-3 py-2.5 text-xs font-semibold text-[#3d4a40] sm:grid">
                <span>訂單編號</span>
                <span>訂場資訊</span>
                <span className="text-right">訂單金額</span>
                <span className="w-[4.5rem] text-center">訂單狀態</span>
              </div>
              {data.rows.length === 0 ? (
                <p className="px-3 py-10 text-center text-sm text-muted">沒有符合條件的訂單</p>
              ) : (
                <ul className="divide-y divide-[#eef1e9]">
                  {data.rows.map((r) => {
                    const [stateLabel, stateTone] = orderStateOf(r.orderStatus === 'COMPLETED' ? 'COMPLETED' : r.paymentStatus === 'PAID' && r.orderStatus === 'ACTIVE' ? 'PAID' : r.orderStatus === 'ACTIVE' ? 'PENDING' : r.orderStatus, r.refundStatus)
                    const selected = orderId === r.id
                    return (
                      <li key={r.id}>
                        <button
                          type="button"
                          onClick={() => selectOrder(r.id)}
                          aria-current={selected ? 'true' : undefined}
                          className={cn(
                            'grid min-h-[4.5rem] w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-2 px-3 py-2.5 text-left transition-colors sm:grid-cols-[minmax(0,1.15fr)_minmax(0,1.25fr)_auto_auto]',
                            selected ? 'border-[#7cb342] bg-[#eef7e6]' : 'border-transparent hover:bg-[#fafcf7]',
                          )}
                        >
                          <span className="min-w-0">
                            <span className="block truncate font-mono text-[13px] font-bold text-[#1f2a22]">{r.code}</span>
                            <span className="block truncate text-xs text-muted">{r.customer.name}</span>
                          </span>
                          <span className="col-span-2 row-start-2 min-w-0 text-xs sm:col-span-1 sm:row-start-auto">
                            <span className="block truncate text-[#1f2a22]">{r.playDate.replaceAll('-', '/')}（{'日一二三四五六'[new Date(`${r.playDate}T00:00:00Z`).getUTCDay()]}）</span>
                            <span className="block truncate text-muted">{[r.slotLabel, r.courtNames ? `場地 ${r.courtNames}` : r.summary].filter(Boolean).join('・')}</span>
                          </span>
                          <span className="row-start-1 text-right text-sm font-bold tabular text-[#1f2a22] sm:row-start-auto">{data.amountsHidden ? '—' : `NT$${r.total.toLocaleString()}`}</span>
                          <span className="col-start-2 row-start-2 flex justify-end sm:col-start-auto sm:row-start-auto sm:w-[4.5rem] sm:justify-center">
                            <Pill tone={stateTone}>{stateLabel}</Pill>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 text-sm">
              <span className="text-muted">第 {data.query.page}／{data.pages} 頁・共 {data.total} 筆</span>
              <button type="button" disabled={data.query.page <= 1 || loading} onClick={() => run({ ...data.query, page: data.query.page - 1 })} className="grid h-11 w-11 place-items-center rounded-xl border border-[#d7dfcf] bg-white disabled:opacity-40" aria-label="上一頁">
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </button>
              <button type="button" disabled={data.query.page >= data.pages || loading} onClick={() => run({ ...data.query, page: data.query.page + 1 })} className="grid h-11 w-11 place-items-center rounded-xl border border-[#d7dfcf] bg-white disabled:opacity-40" aria-label="下一頁">
                <ChevronRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>

          <div className={cn('lg:sticky lg:top-0 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:overscroll-contain lg:rounded-2xl lg:bg-[#f6f7f2] lg:pr-1', !orderId && 'hidden lg:block')}>
            {orderId ? (
              <OrderDetailPanel
                key={orderId}
                orderId={orderId}
                perms={{ ...perms, access: !!perms.access, accessGrant: !!perms.accessGrant }}
                startWithRefund={openRefund && orderId === openOrderId}
                onBack={() => selectOrder(null)}
                onChanged={() => void run(data.query)}
              />
            ) : (
              <div className="grid min-h-64 place-items-center rounded-2xl border border-dashed border-[#d7dfcf] bg-white p-8 text-center text-sm text-muted">
                點選左側訂單以查看明細
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'products' && (
        <ProductOrdersTab initialSection={productSection} />
      )}

      {tab === 'product-management' && (
        <ProductManagementTab />
      )}

      {tab === 'points' && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-sm">點數交易</h3>
                <span className="text-xs text-muted">{filteredLedger.length} 筆</span>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden />
                <input
                  value={pointsSearch}
                  onChange={(e) => setPointsSearch(e.target.value)}
                  placeholder="搜尋會員或原因"
                  className="h-9 w-full rounded-lg border border-zinc-300 pl-9 pr-3 text-sm"
                  aria-label="搜尋點數交易"
                />
              </div>
              <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden max-h-96 overflow-y-auto">
                {filteredLedger.length === 0 ? (
                  <div className="p-6 text-center text-sm text-muted">沒有點數交易紀錄</div>
                ) : (
                  <div className="divide-y divide-zinc-100">
                    {filteredLedger.map((p) => (
                      <div key={p.id} className="p-3 hover:bg-zinc-50">
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-xs">{p.user?.displayName || '未知會員'}</div>
                            <div className="text-[11px] text-muted mt-0.5">{POINTS_KIND[p.kind as keyof typeof POINTS_KIND] || p.kind}</div>
                          </div>
                          <div className="text-right whitespace-nowrap shrink-0">
                            <div className={cn('font-semibold text-sm', p.delta > 0 ? 'text-green-600' : 'text-red-600')}>
                              {p.delta > 0 ? '+' : ''}{p.delta}
                            </div>
                            <div className="text-xs text-muted">餘額 {p.balanceAfter}</div>
                          </div>
                        </div>
                        <div className="text-[11px] text-muted">{new Date(p.createdAt).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-sm">票券</h3>
                <span className="text-xs text-muted">{filteredVouchers.length} 張</span>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden />
                <input
                  value={vouchersSearch}
                  onChange={(e) => setVouchersSearch(e.target.value)}
                  placeholder="搜尋票券或會員"
                  className="h-9 w-full rounded-lg border border-zinc-300 pl-9 pr-3 text-sm"
                  aria-label="搜尋票券"
                />
              </div>
              <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden max-h-96 overflow-y-auto">
                {filteredVouchers.length === 0 ? (
                  <div className="p-6 text-center text-sm text-muted">沒有票券紀錄</div>
                ) : (
                  <div className="divide-y divide-zinc-100">
                    {filteredVouchers.map((v) => (
                      <div key={v.id} className="p-3 hover:bg-zinc-50">
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-xs line-clamp-1">{v.title}</div>
                            <div className="text-[11px] text-muted mt-0.5">{v.user?.displayName || '未分配'}</div>
                          </div>
                          <div className="text-right whitespace-nowrap shrink-0">
                            <Pill tone={
                              getVoucherStatus(v) === 'ACTIVE' ? 'green' :
                              getVoucherStatus(v) === 'USED' ? 'gray' :
                              getVoucherStatus(v) === 'EXPIRED' ? 'red' : 'gray'
                            }>
                              {VOUCHER_STATUS[getVoucherStatus(v) as keyof typeof VOUCHER_STATUS] || '未知'}
                            </Pill>
                          </div>
                        </div>
                        <div className="text-[11px] text-muted">{v.code}</div>
                        {v.expiresAt && (
                          <div className="text-[11px] text-muted mt-1">
                            有效期至 {new Date(v.expiresAt).toLocaleDateString('zh-TW')}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

    </div>
  )
}

export function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-zinc-100" aria-label="關閉">
      <X className="h-5 w-5" aria-hidden />
    </button>
  )
}

// 商品管理分頁組件（版本 A）
function ProductManagementTab() {
  const [products, setProducts] = React.useState<any[]>([])
  const [selectedProduct, setSelectedProduct] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [search, setSearch] = React.useState('')
  const [saving, setSaving] = React.useState(false)
  const [deleting, setDeleting] = React.useState(false)
  const [uploading, setUploading] = React.useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = React.useState(false)
  const [formData, setFormData] = React.useState<Record<string, any>>({})
  const [dragActive, setDragActive] = React.useState(false)
  const [page, setPage] = React.useState(1)
  const [total, setTotal] = React.useState(0)
  const [pageSize] = React.useState(20)
  const { toast } = useToast()

  const loadProducts = React.useCallback((pageNum = 1) => {
    setLoading(true)
    fetch(`/api/admin/product-management?page=${pageNum}&pageSize=${pageSize}`)
      .then(r => r.json())
      .then(data => {
        setProducts(data.data)
        setTotal(data.total)
        setPage(pageNum)
        setLoading(false)
      })
      .catch(err => { toast('載入商品失敗', 'error'); setLoading(false) })
  }, [pageSize, toast])

  React.useEffect(() => {
    loadProducts()
  }, [loadProducts])

  const filtered = products.filter(p =>
    p.name.includes(search) || p.sku.includes(search)
  )

  const selected = selectedProduct ? products.find(p => p.id === selectedProduct) : null

  React.useEffect(() => {
    if (selected) {
      setFormData({
        name: selected.name,
        description: selected.description,
        price: selected.price,
        published: selected.published,
      })
    }
  }, [selected])

  const handleSaveDraft = async () => {
    if (!selected) return
    setSaving(true)
    try {
      const res = await fetch(`/api/admin/product-management?id=${selected.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, published: false }),
      })
      if (!res.ok) throw new Error('儲存失敗')
      toast('已儲存為草稿', 'success')
      loadProducts()
    } catch (err) {
      toast(err instanceof Error ? err.message : '儲存失敗', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handlePublish = async () => {
    if (!selected) return
    setSaving(true)
    try {
      const res = await fetch(`/api/admin/product-management?id=${selected.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, published: true }),
      })
      if (!res.ok) throw new Error('發布失敗')
      toast('已發布', 'success')
      loadProducts()
    } catch (err) {
      toast(err instanceof Error ? err.message : '發布失敗', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!selected) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/admin/product-management?id=${selected.id}`, {
        method: 'DELETE',
      })
      if (!res.ok) throw new Error('刪除失敗')
      toast('已刪除商品', 'success')
      setSelectedProduct(null)
      setShowDeleteConfirm(false)
      loadProducts()
    } catch (err) {
      toast(err instanceof Error ? err.message : '刪除失敗', 'error')
    } finally {
      setDeleting(false)
    }
  }

  const handleImageUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast('只接受圖片文件', 'error')
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      toast('文件大小超過 5MB 限制', 'error')
      return
    }

    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch('/api/admin/product-management/upload', {
        method: 'POST',
        body: form,
      })
      if (!res.ok) throw new Error('上傳失敗')
      const data = await res.json()
      setFormData({ ...formData, imageUrl: data.imageUrl })
      toast('圖片上傳成功', 'success')
    } catch (err) {
      toast(err instanceof Error ? err.message : '上傳失敗', 'error')
    } finally {
      setUploading(false)
      setDragActive(false)
    }
  }

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true)
    } else if (e.type === 'dragleave') {
      setDragActive(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)
    const files = e.dataTransfer.files
    if (files && files[0]) {
      handleImageUpload(files[0])
    }
  }

  return (
    <div className="lg:grid lg:grid-cols-[40%_60%] lg:items-start lg:gap-4 space-y-4 lg:space-y-0">
      {/* 左側：商品清單 */}
      <div className="space-y-3 lg:block hidden">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜尋商品名稱或 SKU..."
            className="w-full h-10 rounded-lg border border-zinc-300 pl-9 pr-3 text-sm"
          />
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden max-h-[600px] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-sm text-zinc-600">沒有商品</div>
          ) : (
            <ul className="divide-y">
              {filtered.map(p => (
                <li key={p.id}>
                  <button
                    onClick={() => setSelectedProduct(p.id)}
                    className={`w-full text-left p-3 flex gap-3 hover:bg-zinc-50 ${
                      selectedProduct === p.id ? 'bg-green-50 border-l-2 border-green-600' : ''
                    }`}
                  >
                    <div className="w-12 h-12 rounded bg-zinc-100 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium truncate">{p.name}</div>
                      <div className="text-xs text-zinc-500">{p.category}</div>
                      <div className="text-xs text-zinc-500 mt-1">
                        {p.published ? '✅ 已上架' : '📋 草稿'}
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {total > pageSize && (
          <div className="flex items-center justify-between gap-2">
            <button
              onClick={() => loadProducts(page - 1)}
              disabled={page === 1 || loading}
              className="h-9 px-3 rounded-lg border border-zinc-300 text-sm font-medium hover:bg-zinc-50 disabled:opacity-50"
            >
              ← 上一頁
            </button>
            <div className="text-xs text-zinc-600">
              第 {page} / {Math.ceil(total / pageSize)} 頁
            </div>
            <button
              onClick={() => loadProducts(page + 1)}
              disabled={page >= Math.ceil(total / pageSize) || loading}
              className="h-9 px-3 rounded-lg border border-zinc-300 text-sm font-medium hover:bg-zinc-50 disabled:opacity-50"
            >
              下一頁 →
            </button>
          </div>
        )}
      </div>

      {/* 右側：商品編輯 + 預覽 */}
      <div className="lg:grid lg:grid-cols-[1fr_250px] lg:gap-4 space-y-4 lg:space-y-0">
        {selectedProduct && selected ? (
          <>
            {/* 編輯區 */}
            <div className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-4 max-h-[700px] overflow-y-auto">
              <div
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
                className={`aspect-video rounded-lg flex items-center justify-center text-zinc-400 cursor-pointer transition-colors ${
                  dragActive ? 'bg-green-100 border-2 border-green-500' : 'bg-zinc-100 border-2 border-transparent'
                }`}
              >
                {(formData.imageUrl || selected.imageUrl) ? (
                  <img src={formData.imageUrl || selected.imageUrl} alt={selected.name} className="w-full h-full object-cover rounded-lg" />
                ) : uploading ? (
                  <div className="text-center">
                    <div className="text-sm mb-2">上傳中...</div>
                    <div className="w-8 h-8 border-4 border-zinc-300 border-t-green-600 rounded-full animate-spin mx-auto" />
                  </div>
                ) : (
                  <div className="text-center pointer-events-none">
                    <div className="text-lg mb-2">📸</div>
                    <div className="text-sm">拖曳圖片或點擊上傳</div>
                  </div>
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => e.target.files?.[0] && handleImageUpload(e.target.files[0])}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium">商品名稱</label>
                  <input
                    value={formData.name || ''}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full h-10 mt-1 rounded-lg border border-zinc-300 px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium">商品描述</label>
                  <textarea
                    value={formData.description || ''}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full h-24 mt-1 rounded-lg border border-zinc-300 p-3 text-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium">售價</label>
                  <input
                    type="number"
                    value={formData.price || ''}
                    onChange={(e) => setFormData({ ...formData, price: parseFloat(e.target.value) })}
                    className="w-full h-10 mt-1 rounded-lg border border-zinc-300 px-3 text-sm"
                  />
                </div>

                <div className="flex items-center gap-3 pt-2 border-t">
                  <input
                    type="checkbox"
                    checked={formData.published || false}
                    onChange={(e) => setFormData({ ...formData, published: e.target.checked })}
                  />
                  <label className="text-xs">立即上架</label>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    onClick={handleSaveDraft}
                    disabled={saving}
                    className="flex-1 h-10 rounded-lg border border-zinc-300 text-sm font-medium hover:bg-zinc-50 disabled:opacity-50"
                  >
                    {saving ? '儲存中...' : '儲存草稿'}
                  </button>
                  <button
                    onClick={handlePublish}
                    disabled={saving}
                    className="flex-1 h-10 rounded-lg bg-green-600 text-white text-sm font-medium hover:bg-green-700 disabled:opacity-50"
                  >
                    {saving ? '發布中...' : '儲存並發布'}
                  </button>
                </div>

                <button
                  onClick={() => setShowDeleteConfirm(true)}
                  className="w-full h-10 rounded-lg border border-red-300 text-red-600 text-sm font-medium hover:bg-red-50"
                >
                  🗑️ 刪除商品
                </button>

                {showDeleteConfirm && (
                  <div className="rounded-lg bg-red-50 p-4 border border-red-200 space-y-3">
                    <div className="text-sm text-red-800">確定要刪除「{selected.name}」嗎？此操作無法撤銷。</div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setShowDeleteConfirm(false)}
                        className="flex-1 h-9 rounded-lg border border-red-300 text-sm"
                      >
                        取消
                      </button>
                      <button
                        onClick={handleDelete}
                        disabled={deleting}
                        className="flex-1 h-9 rounded-lg bg-red-600 text-white text-sm hover:bg-red-700 disabled:opacity-50"
                      >
                        {deleting ? '刪除中...' : '確認刪除'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 前台預覽 */}
            <div className="hidden lg:block rounded-2xl border border-zinc-200 bg-white p-4">
              <div className="text-xs font-semibold mb-3">📱 前台預覽</div>
              <div className="border border-zinc-200 rounded-lg p-3 space-y-2">
                <div className="aspect-square rounded bg-zinc-100" />
                <div className="text-xs font-medium line-clamp-2">{formData.name || selected.name}</div>
                <div className="text-xs text-zinc-500 line-clamp-2">{formData.description || selected.description}</div>
                <div className="flex gap-1 text-xs">
                  <span className="font-semibold text-green-600">NT${formData.price || selected.price}</span>
                </div>
                {formData.published && <div className="text-xs text-green-600 font-medium">✅ 已上架</div>}
                <button className="w-full h-8 rounded bg-green-600 text-white text-xs font-medium hover:bg-green-700">
                  加入購物車
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-600">
            {loading ? '載入中...' : '請選擇商品進行編輯'}
          </div>
        )}
      </div>
    </div>
  )
}

// 商品訂單列表組件
function ProductOrdersTab({ initialSection = 'list' }: { initialSection?: string }) {
  const [section, setSection] = React.useState<'list' | 'inbound' | 'outbound' | 'inventory'>(
    (initialSection as any) || 'list'
  )
  const [orders, setOrders] = React.useState<any[]>([])
  const [loading, setLoading] = React.useState(false)
  const [search, setSearch] = React.useState('')
  const [status, setStatus] = React.useState('')
  const [paymentStatus, setPaymentStatus] = React.useState('')
  const [page, setPage] = React.useState(1)
  const [total, setTotal] = React.useState(0)
  const [selectedOrder, setSelectedOrder] = React.useState<string | null>(null)
  const [stats, setStats] = React.useState({ totalAmount: 0, pendingCount: 0, paidCount: 0, shippedCount: 0, deliveredCount: 0 })
  const { toast } = useToast()

  const loadOrders = React.useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (search) params.append('q', search)
      if (status) params.append('status', status)
      if (paymentStatus) params.append('paymentStatus', paymentStatus)
      params.append('page', String(page))
      params.append('pageSize', '20')

      const res = await fetch(`/api/admin/product-orders?${params}`)
      if (!res.ok) throw new Error('取得訂單失敗')
      const result = await res.json()
      setOrders(result.data || [])
      setTotal(result.total || 0)

      // 計算統計數據
      if (page === 1) {
        const allRes = await fetch(`/api/admin/product-orders?pageSize=1000`)
        if (allRes.ok) {
          const allData = await allRes.json()
          const allOrders = allData.data || []
          const newStats = {
            totalAmount: allOrders.reduce((sum: number, o: any) => sum + (o.total || 0), 0),
            pendingCount: allOrders.filter((o: any) => o.status === 'PENDING').length,
            paidCount: allOrders.filter((o: any) => o.status === 'PAID' || o.paymentStatus === 'SUCCESS').length,
            shippedCount: allOrders.filter((o: any) => o.shippingStatus === 'SHIPPED').length,
            deliveredCount: allOrders.filter((o: any) => o.shippingStatus === 'DELIVERED').length,
          }
          setStats(newStats)
        }
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : '取得訂單失敗', 'error')
    } finally {
      setLoading(false)
    }
  }, [search, status, paymentStatus, page, toast])

  React.useEffect(() => {
    void loadOrders()
  }, [loadOrders])

  return (
    <div className="space-y-4">
      {section === 'list' && (
        <>
          {/* 統計卡片 */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-2xl border border-[#e3e8dc] bg-gradient-to-br from-[#eef7e6] to-[#dcefcf] p-4">
              <div className="text-xs font-medium text-[#3d4a40] mb-1">訂單總額</div>
              <div className="text-2xl font-bold text-[#1f2a22]">NT${(stats.totalAmount).toLocaleString()}</div>
            </div>
            <div className="rounded-2xl border border-[#e3e8dc] bg-gradient-to-br from-[#fef3f0] to-[#fde5dd] p-4">
              <div className="text-xs font-medium text-[#3d4a40] mb-1">待付款</div>
              <div className="text-2xl font-bold text-[#d97706]">{stats.pendingCount}</div>
            </div>
            <div className="rounded-2xl border border-[#e3e8dc] bg-gradient-to-br from-[#eef5ff] to-[#dde9ff] p-4">
              <div className="text-xs font-medium text-[#3d4a40] mb-1">已付款</div>
              <div className="text-2xl font-bold text-[#2563eb]">{stats.paidCount}</div>
            </div>
            <div className="rounded-2xl border border-[#e3e8dc] bg-gradient-to-br from-[#fef3f0] to-[#fde5dd] p-4">
              <div className="text-xs font-medium text-[#3d4a40] mb-1">已出貨</div>
              <div className="text-2xl font-bold text-[#d97706]">{stats.shippedCount}</div>
            </div>
            <div className="rounded-2xl border border-[#e3e8dc] bg-gradient-to-br from-[#eef7e6] to-[#dcefcf] p-4">
              <div className="text-xs font-medium text-[#3d4a40] mb-1">已完成</div>
              <div className="text-2xl font-bold text-[#16a34a]">{stats.deliveredCount}</div>
            </div>
          </div>
        </>
      )}

      {/* 子導航標籤 */}
      <div className="flex gap-1 border-b border-zinc-200 mb-4">
        {['list', 'inbound', 'outbound', 'inventory'].map((s) => (
          <button
            key={s}
            onClick={() => setSection(s as any)}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              section === s
                ? 'border-b-2 border-green-600 text-green-600'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            {{ list: '訂單列表', inbound: '進貨管理', outbound: '出貨管理', inventory: '庫存異動' }[s]}
          </button>
        ))}
      </div>

      {section === 'list' && (
        <>
          <div className="space-y-3 rounded-2xl border border-[#e3e8dc] bg-white p-4">
            <div className="flex gap-2 flex-wrap">
              <div className="relative min-w-0 flex-1 min-w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden />
                <input
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                  placeholder="搜尋訂單號、客人姓名、Email..."
                  className="h-10 w-full rounded-lg border border-[#d7dfcf] bg-white pl-9 pr-3 text-sm"
                />
              </div>
              <select
                value={status}
                onChange={(e) => { setStatus(e.target.value); setPage(1) }}
                className="h-10 rounded-lg border border-[#d7dfcf] bg-white px-3 text-sm"
              >
                <option value="">所有訂單狀態</option>
                <option value="PENDING">待付款</option>
                <option value="PAID">已付款</option>
                <option value="PROCESSING">處理中</option>
                <option value="SHIPPED">已出貨</option>
                <option value="DELIVERED">已送達</option>
                <option value="CANCELLED">已取消</option>
              </select>
              <select
                value={paymentStatus}
                onChange={(e) => { setPaymentStatus(e.target.value); setPage(1) }}
                className="h-10 rounded-lg border border-[#d7dfcf] bg-white px-3 text-sm"
              >
                <option value="">所有付款狀態</option>
                <option value="PENDING">待付款</option>
                <option value="SUCCESS">已付款</option>
                <option value="FAILED">付款失敗</option>
                <option value="REFUNDED">已退款</option>
              </select>
            </div>
          </div>

          {orders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-600">
              {loading ? '載入中...' : '沒有符合條件的商品訂單'}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto rounded-2xl border border-[#e3e8dc] bg-white">
                <table className="w-full text-sm">
                  <thead className="border-b border-[#eef1e9] bg-[#fafcf7]">
                    <tr>
                      <th className="px-4 py-3 text-left font-semibold text-[#3d4a40]">訂單編號</th>
                      <th className="px-4 py-3 text-left font-semibold text-[#3d4a40]">客人</th>
                      <th className="px-4 py-3 text-left font-semibold text-[#3d4a40]">商品</th>
                      <th className="px-4 py-3 text-right font-semibold text-[#3d4a40]">金額</th>
                      <th className="px-4 py-3 text-center font-semibold text-[#3d4a40]">訂單狀態</th>
                      <th className="px-4 py-3 text-center font-semibold text-[#3d4a40]">付款</th>
                      <th className="px-4 py-3 text-center font-semibold text-[#3d4a40]">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef1e9]">
                    {orders.map((order) => (
                      <tr key={order.id} className="hover:bg-[#fafcf7]">
                        <td className="px-4 py-3 font-mono font-semibold text-[#1f2a22]">{order.code}</td>
                        <td className="px-4 py-3">
                          <div className="text-[#1f2a22]">{order.user?.displayName}</div>
                          <div className="text-xs text-muted">{order.user?.email}</div>
                        </td>
                        <td className="px-4 py-3">
                          {order.items.map((item: any, i: number) => (
                            <div key={i} className="text-xs">
                              {item.product?.name} ×{item.quantity}
                            </div>
                          ))}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-[#1f2a22]">NT${order.total.toLocaleString()}</td>
                        <td className="px-4 py-3 text-center">
                          <Pill tone={
                            order.status === 'DELIVERED' ? 'green' :
                            order.status === 'CANCELLED' ? 'gray' :
                            order.status === 'SHIPPED' ? 'blue' : 'amber'
                          }>
                            {order.status === 'PENDING' ? '待付款' :
                             order.status === 'PAID' ? '已付款' :
                             order.status === 'PROCESSING' ? '處理中' :
                             order.status === 'SHIPPED' ? '已出貨' :
                             order.status === 'DELIVERED' ? '已送達' : '已取消'}
                          </Pill>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <Pill tone={
                            order.paymentStatus === 'SUCCESS' ? 'green' :
                            order.paymentStatus === 'FAILED' ? 'red' :
                            order.paymentStatus === 'REFUNDED' ? 'gray' : 'amber'
                          }>
                            {order.paymentStatus === 'PENDING' ? '待付' :
                             order.paymentStatus === 'SUCCESS' ? '已付' :
                             order.paymentStatus === 'FAILED' ? '失敗' : '已退'}
                          </Pill>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            onClick={() => setSelectedOrder(order.id)}
                            className="text-xs text-green-600 hover:underline font-medium"
                          >
                            檢視
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="text-muted">共 {total} 筆訂單</span>
                <div className="flex gap-2">
                  <button
                    disabled={page <= 1 || loading}
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    className="h-10 rounded-lg border border-[#d7dfcf] bg-white px-3 disabled:opacity-40"
                  >
                    上一頁
                  </button>
                  <span className="flex items-center px-3">第 {page} 頁</span>
                  <button
                    disabled={page * 20 >= total || loading}
                    onClick={() => setPage(p => p + 1)}
                    className="h-10 rounded-lg border border-[#d7dfcf] bg-white px-3 disabled:opacity-40"
                  >
                    下一頁
                  </button>
                </div>
              </div>
            </>
          )}
        </>
      )}
      {section === 'inbound' && <InboundTab />}
      {section === 'outbound' && <OutboundTab />}
      {section === 'inventory' && <InventoryTab />}
    </div>
  )
}

// 進貨管理標籤頁
function InboundTab() {
  const [orders, setOrders] = React.useState<any[]>([])
  const [loading, setLoading] = React.useState(true)
  const [inboundAmount, setInboundAmount] = React.useState(0)
  const [pendingAmount, setPendingAmount] = React.useState(0)
  const { toast } = useToast()

  React.useEffect(() => {
    const loadInbound = async () => {
      try {
        const res = await fetch('/api/admin/purchase-orders')
        if (!res.ok) throw new Error('取得進貨單失敗')
        const data = await res.json()
        setOrders(data || [])

        // 計算統計
        const inbound = data.filter((o: any) => o.status === 'RECEIVED').reduce((sum: number, o: any) => sum + (o.totalAmount || 0), 0)
        const pending = data.filter((o: any) => o.status === 'PENDING').reduce((sum: number, o: any) => sum + (o.totalAmount || 0), 0)
        setInboundAmount(inbound)
        setPendingAmount(pending)
      } catch (err) {
        toast(err instanceof Error ? err.message : '取得進貨單失敗', 'error')
      } finally {
        setLoading(false)
      }
    }
    loadInbound()
  }, [toast])

  return (
    <div className="space-y-4">
      {/* 進貨統計卡片 */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#e3e8dc] bg-gradient-to-br from-[#eef7e6] to-[#dcefcf] p-4">
          <div className="text-xs font-medium text-[#3d4a40] mb-1">已收貨金額</div>
          <div className="text-2xl font-bold text-[#1f2a22]">NT${inboundAmount.toLocaleString()}</div>
        </div>
        <div className="rounded-2xl border border-[#e3e8dc] bg-gradient-to-br from-[#fef3f0] to-[#fde5dd] p-4">
          <div className="text-xs font-medium text-[#3d4a40] mb-1">待交貨金額</div>
          <div className="text-2xl font-bold text-[#d97706]">NT${pendingAmount.toLocaleString()}</div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#e3e8dc] bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-[#eef1e9] bg-[#fafcf7]">
            <tr>
              <th className="px-4 py-3 text-left font-semibold text-[#3d4a40]">進貨單號</th>
              <th className="px-4 py-3 text-left font-semibold text-[#3d4a40]">供應商</th>
              <th className="px-4 py-3 text-left font-semibold text-[#3d4a40]">商品</th>
              <th className="px-4 py-3 text-right font-semibold text-[#3d4a40]">金額</th>
              <th className="px-4 py-3 text-center font-semibold text-[#3d4a40]">狀態</th>
              <th className="px-4 py-3 text-left font-semibold text-[#3d4a40]">預期交貨</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eef1e9]">
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-muted">加載中...</td></tr>
            ) : orders.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-muted">沒有進貨單</td></tr>
            ) : (
              orders.map((order) => (
                <tr key={order.id} className="hover:bg-[#fafcf7]">
                  <td className="px-4 py-3 font-mono font-semibold text-[#1f2a22]">{order.code}</td>
                  <td className="px-4 py-3">{order.supplier?.name || '—'}</td>
                  <td className="px-4 py-3 text-xs">{order.items?.length || 0} 項商品</td>
                  <td className="px-4 py-3 text-right font-semibold text-[#1f2a22]">NT${(order.totalAmount || 0).toLocaleString()}</td>
                  <td className="px-4 py-3 text-center">
                    <Pill tone={
                      order.status === 'RECEIVED' ? 'green' :
                      order.status === 'CANCELLED' ? 'gray' :
                      order.status === 'PENDING' ? 'amber' : 'blue'
                    }>
                      {order.status === 'DRAFT' ? '草稿' :
                       order.status === 'PENDING' ? '待交貨' :
                       order.status === 'RECEIVED' ? '已收貨' : '已取消'}
                    </Pill>
                  </td>
                  <td className="px-4 py-3 text-sm">{order.expectedAt ? new Date(order.expectedAt).toLocaleDateString('zh-TW') : '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// 出貨管理標籤頁
function OutboundTab() {
  const [shipments, setShipments] = React.useState<any[]>([])
  const [loading, setLoading] = React.useState(true)
  const { toast } = useToast()

  React.useEffect(() => {
    const loadShipments = async () => {
      try {
        const res = await fetch('/api/admin/shipments')
        if (!res.ok) throw new Error('取得出貨單失敗')
        const data = await res.json()
        setShipments(data || [])
      } catch (err) {
        toast(err instanceof Error ? err.message : '取得出貨單失敗', 'error')
      } finally {
        setLoading(false)
      }
    }
    loadShipments()
  }, [toast])

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-2xl border border-[#e3e8dc] bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-[#eef1e9] bg-[#fafcf7]">
            <tr>
              <th className="px-4 py-3 text-left font-semibold text-[#3d4a40]">出貨單號</th>
              <th className="px-4 py-3 text-left font-semibold text-[#3d4a40]">訂單</th>
              <th className="px-4 py-3 text-left font-semibold text-[#3d4a40]">收件人</th>
              <th className="px-4 py-3 text-left font-semibold text-[#3d4a40]">物流公司</th>
              <th className="px-4 py-3 text-center font-semibold text-[#3d4a40]">狀態</th>
              <th className="px-4 py-3 text-left font-semibold text-[#3d4a40]">出貨日期</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eef1e9]">
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-muted">加載中...</td></tr>
            ) : shipments.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-muted">沒有出貨單</td></tr>
            ) : (
              shipments.map((ship) => (
                <tr key={ship.id} className="hover:bg-[#fafcf7]">
                  <td className="px-4 py-3 font-mono font-semibold text-[#1f2a22]">{ship.code}</td>
                  <td className="px-4 py-3 text-sm">{ship.order?.code || '—'}</td>
                  <td className="px-4 py-3 text-sm">{ship.order?.recipientName || '—'}</td>
                  <td className="px-4 py-3 text-sm">{ship.shippingCompany || '未指定'}</td>
                  <td className="px-4 py-3 text-center">
                    <Pill tone={
                      ship.status === 'DELIVERED' ? 'green' :
                      ship.status === 'CANCELLED' ? 'gray' :
                      ship.status === 'SHIPPED' ? 'blue' : 'amber'
                    }>
                      {ship.status === 'PENDING' ? '待出貨' :
                       ship.status === 'SHIPPED' ? '已出貨' :
                       ship.status === 'DELIVERED' ? '已送達' :
                       ship.status === 'RETURNED' ? '已退貨' : '已取消'}
                    </Pill>
                  </td>
                  <td className="px-4 py-3 text-sm">{ship.shippedAt ? new Date(ship.shippedAt).toLocaleDateString('zh-TW') : '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// 庫存異動紀錄標籤頁
function InventoryTab() {
  const [inventories, setInventories] = React.useState<any[]>([])
  const [loading, setLoading] = React.useState(true)
  const { toast } = useToast()

  React.useEffect(() => {
    const loadInventories = async () => {
      try {
        const res = await fetch('/api/admin/product-inventory')
        if (!res.ok) throw new Error('取得庫存失敗')
        const data = await res.json()
        setInventories(data || [])
      } catch (err) {
        toast(err instanceof Error ? err.message : '取得庫存失敗', 'error')
      } finally {
        setLoading(false)
      }
    }
    loadInventories()
  }, [toast])

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-2xl border border-[#e3e8dc] bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-[#eef1e9] bg-[#fafcf7]">
            <tr>
              <th className="px-4 py-3 text-left font-semibold text-[#3d4a40]">商品名稱</th>
              <th className="px-4 py-3 text-left font-semibold text-[#3d4a40]">SKU</th>
              <th className="px-4 py-3 text-right font-semibold text-[#3d4a40]">目前庫存</th>
              <th className="px-4 py-3 text-right font-semibold text-[#3d4a40]">預留庫存</th>
              <th className="px-4 py-3 text-right font-semibold text-[#3d4a40]">可用庫存</th>
              <th className="px-4 py-3 text-center font-semibold text-[#3d4a40]">狀態</th>
              <th className="px-4 py-3 text-left font-semibold text-[#3d4a40]">最後更新</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eef1e9]">
            {loading ? (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-muted">加載中...</td></tr>
            ) : inventories.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-muted">沒有庫存記錄</td></tr>
            ) : (
              inventories.map((inv) => (
                <tr key={inv.id} className="hover:bg-[#fafcf7]">
                  <td className="px-4 py-3 font-medium text-[#1f2a22]">{inv.productName}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">{inv.sku}</td>
                  <td className="px-4 py-3 text-right font-semibold">{inv.currentQuantity}</td>
                  <td className="px-4 py-3 text-right text-amber-600 font-semibold">{inv.reservedQuantity}</td>
                  <td className="px-4 py-3 text-right font-semibold text-green-600">{inv.availableQuantity}</td>
                  <td className="px-4 py-3 text-center">
                    <Pill tone={
                      inv.status === 'ACTIVE' ? 'green' :
                      inv.status === 'LOW_STOCK' ? 'amber' :
                      inv.status === 'SOLD_OUT' ? 'red' : 'gray'
                    }>
                      {inv.status === 'ACTIVE' ? '上架' :
                       inv.status === 'LOW_STOCK' ? '庫存不足' :
                       inv.status === 'SOLD_OUT' ? '已售完' : '下架'}
                    </Pill>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted">{new Date(inv.lastModified).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
