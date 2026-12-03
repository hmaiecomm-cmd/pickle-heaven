'use client'

import * as React from 'react'
import Link from 'next/link'
import { ArrowLeft, Boxes, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, CreditCard, FileText, Filter, History, Loader2, MapPin, Package, Search, UserRound } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Pill } from '@/components/admin/page-bits'
import { useToast } from '@/components/ui/toast'
import {
  INVENTORY_TX_TYPE,
  PRODUCT_ORDER_ACTION_LABEL,
  PRODUCT_ORDER_STATUS,
  PRODUCT_PAYMENT_METHOD,
  PRODUCT_PAYMENT_STATUS,
  PRODUCT_REFUND_STATUS,
  PRODUCT_SHIPPING_STATUS,
} from '@/lib/product-order-labels'
import { Block, Section } from './order-detail-panel'
import { CloseButton } from './transactions-client'

const money = (n: number) => `NT$${n.toLocaleString()}`
const dt = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'
const sel = 'h-10 w-full rounded-lg border border-zinc-300 bg-white px-2 text-sm'
const field = 'h-11 w-full rounded-xl border border-[#d7dfcf] bg-white px-3 text-sm'

function Status({ map, value }: { map: Record<string, readonly [string, 'green' | 'amber' | 'red' | 'gray' | 'blue' | 'violet']>; value: string }) {
  const [label, tone] = map[value] ?? [value, 'gray']
  return <Pill tone={tone}>{label}</Pill>
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init?.body ? { ...init, headers: { 'Content-Type': 'application/json' } } : init)
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || `讀取失敗（${res.status}）`)
  return body as T
}

/* ─────────────────────────── 列表 ─────────────────────────── */

interface Row {
  id: string
  code: string
  status: string
  paymentStatus: string
  shippingStatus: string
  total: number
  createdAt: string
  updatedAt: string
  recipientName: string
  user: { displayName: string } | null
  items: { productName: string; quantity: number }[]
}

type Filters = { q: string; status: string; paymentStatus: string; shippingStatus: string }
const EMPTY: Filters = { q: '', status: '', paymentStatus: '', shippingStatus: '' }

export function ProductOrdersSection() {
  const [draft, setDraft] = React.useState<Filters>(EMPTY)
  const [applied, setApplied] = React.useState<Filters>(EMPTY)
  const [page, setPage] = React.useState(1)
  const [rows, setRows] = React.useState<Row[]>([])
  const [total, setTotal] = React.useState(0)
  const [pages, setPages] = React.useState(1)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [expand, setExpand] = React.useState(false)
  const [orderId, setOrderId] = React.useState<string | null>(() => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('order')))
  const autoPicked = React.useRef(false)

  const load = React.useCallback(async () => {
    setLoading(true)
    try {
      const p = new URLSearchParams({ page: String(page), pageSize: '20' })
      if (applied.q) p.set('q', applied.q)
      if (applied.status) p.set('status', applied.status)
      if (applied.paymentStatus) p.set('paymentStatus', applied.paymentStatus)
      if (applied.shippingStatus) p.set('shippingStatus', applied.shippingStatus)
      const r = await api<{ data: Row[]; total: number; pages: number }>(`/api/admin/product-orders?${p}`)
      setRows(r.data)
      setTotal(r.total)
      setPages(Math.max(1, r.pages))
      setError(null)
      if (!autoPicked.current) {
        autoPicked.current = true
        const first = r.data[0]
        if (first && window.matchMedia('(min-width: 1024px)').matches) setOrderId((prev) => prev ?? first.id)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '取得訂單失敗')
    } finally {
      setLoading(false)
    }
  }, [applied, page])

  React.useEffect(() => {
    void load()
  }, [load])

  const select = (id: string | null) => {
    setOrderId(id)
    const url = new URL(window.location.href)
    if (id) url.searchParams.set('order', id)
    else url.searchParams.delete('order')
    window.history.replaceState(null, '', url.toString())
  }

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault()
    setPage(1)
    setApplied(draft)
  }

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,41fr)_minmax(0,59fr)] lg:items-start lg:gap-4">
      <div className={cn('space-y-3', orderId && 'hidden lg:block')}>
        <form onSubmit={submit} className="space-y-2">
          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden />
              <input
                value={draft.q}
                onChange={(e) => setDraft({ ...draft, q: e.target.value })}
                placeholder="輸入訂單編號、訂購人、收件人或 Email"
                className="h-12 w-full rounded-xl border border-[#d7dfcf] bg-white pl-9 pr-3 text-sm"
                aria-label="搜尋商品訂單"
              />
            </div>
            <button type="submit" disabled={loading} className="h-12 shrink-0 rounded-xl bg-[#1f4d34] px-4 text-sm font-semibold text-white disabled:opacity-40">
              搜尋
            </button>
            <button
              type="button"
              onClick={() => setExpand(!expand)}
              aria-expanded={expand}
              className={cn('flex h-12 shrink-0 items-center gap-1.5 rounded-xl border bg-white px-3 text-sm', expand ? 'border-[#7cb342] text-[#1f4d34]' : 'border-[#d7dfcf]')}
            >
              <Filter className="h-4 w-4" aria-hidden />
              篩選
              <ChevronDown className={cn('h-4 w-4 transition-transform', expand && 'rotate-180')} aria-hidden />
            </button>
          </div>
          {expand && (
            <div className="space-y-2 rounded-2xl border border-[#e3e8dc] bg-white p-3">
              <div className="grid gap-2 sm:grid-cols-3">
                <FilterSelect label="訂單狀態" value={draft.status} map={PRODUCT_ORDER_STATUS} onChange={(v) => setDraft({ ...draft, status: v })} />
                <FilterSelect label="付款狀態" value={draft.paymentStatus} map={PRODUCT_PAYMENT_STATUS} onChange={(v) => setDraft({ ...draft, paymentStatus: v })} />
                <FilterSelect label="出貨狀態" value={draft.shippingStatus} map={PRODUCT_SHIPPING_STATUS} onChange={(v) => setDraft({ ...draft, shippingStatus: v })} />
              </div>
              <div className="flex gap-2 pt-1">
                <button type="submit" disabled={loading} className="h-11 flex-1 rounded-xl bg-[#1f4d34] text-sm font-semibold text-white disabled:opacity-40">套用篩選</button>
                <button
                  type="button"
                  onClick={() => {
                    setDraft(EMPTY)
                    setPage(1)
                    setApplied(EMPTY)
                  }}
                  className="h-11 rounded-xl border border-zinc-300 px-4 text-sm"
                >
                  清除條件
                </button>
              </div>
            </div>
          )}
        </form>

        <div className={cn('overflow-hidden rounded-2xl border border-[#e3e8dc] bg-white transition-opacity', loading && 'opacity-60')}>
          <div className="hidden grid-cols-[minmax(0,1.15fr)_minmax(0,1.25fr)_auto_auto] gap-3 border-b border-[#eef1e9] bg-[#fafcf7] px-3 py-2.5 text-xs font-semibold text-[#3d4a40] sm:grid">
            <span>訂單編號</span>
            <span>商品資訊</span>
            <span className="text-right">訂單金額</span>
            <span className="w-[4.5rem] text-center">訂單狀態</span>
          </div>
          {error ? (
            <div className="space-y-2 px-3 py-8 text-center text-sm">
              <p className="text-red-700">{error}</p>
              <button type="button" onClick={() => void load()} className="h-10 rounded-xl border border-[#d7dfcf] px-4">重新載入</button>
            </div>
          ) : loading && rows.length === 0 ? (
            <p className="flex items-center justify-center gap-2 px-3 py-10 text-sm text-muted">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              讀取中…
            </p>
          ) : rows.length === 0 ? (
            <p className="px-3 py-10 text-center text-sm text-muted">沒有符合條件的商品訂單</p>
          ) : (
            <ul className="max-h-[calc(100dvh-20rem)] divide-y divide-[#eef1e9] overflow-y-auto">
              {rows.map((r) => {
                const selected = orderId === r.id
                const qty = r.items.reduce((n, i) => n + i.quantity, 0)
                const firstName = r.items[0]?.productName ?? '—'
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => select(r.id)}
                      aria-current={selected ? 'true' : undefined}
                      className={cn(
                        'grid min-h-[4.5rem] w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-2 px-3 py-2.5 text-left transition-colors sm:grid-cols-[minmax(0,1.15fr)_minmax(0,1.25fr)_auto_auto]',
                        selected ? 'border-[#7cb342] bg-[#eef7e6]' : 'border-transparent hover:bg-[#fafcf7]',
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-mono text-[13px] font-bold text-[#1f2a22]">{r.code}</span>
                        <span className="block truncate text-xs text-muted">{r.user?.displayName ?? r.recipientName}・{dt(r.createdAt).slice(0, 10)}</span>
                      </span>
                      <span className="col-span-2 row-start-2 min-w-0 text-xs sm:col-span-1 sm:row-start-auto">
                        <span className="block truncate text-[#1f2a22]">
                          {firstName}
                          {r.items.length > 1 && ` 等 ${r.items.length} 項`}・共 {qty} 件
                        </span>
                        <span className="flex flex-wrap items-center gap-1 text-muted">
                          <Status map={PRODUCT_PAYMENT_STATUS} value={r.paymentStatus} />
                          <Status map={PRODUCT_SHIPPING_STATUS} value={r.shippingStatus} />
                          <span>更新 {dt(r.updatedAt).slice(5)}</span>
                        </span>
                      </span>
                      <span className="row-start-1 text-right text-sm font-bold tabular text-[#1f2a22] sm:row-start-auto">{money(r.total)}</span>
                      <span className="col-start-2 row-start-2 flex justify-end sm:col-start-auto sm:row-start-auto sm:w-[4.5rem] sm:justify-center">
                        <Status map={PRODUCT_ORDER_STATUS} value={r.status} />
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 text-sm">
          <span className="text-muted">第 {page}／{pages} 頁・共 {total} 筆</span>
          <button type="button" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)} className="grid h-11 w-11 place-items-center rounded-xl border border-[#d7dfcf] bg-white disabled:opacity-40" aria-label="上一頁">
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" disabled={page >= pages || loading} onClick={() => setPage(page + 1)} className="grid h-11 w-11 place-items-center rounded-xl border border-[#d7dfcf] bg-white disabled:opacity-40" aria-label="下一頁">
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      <div className={cn('lg:sticky lg:top-0 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:overscroll-contain lg:rounded-2xl lg:bg-[#f6f7f2] lg:pr-1', !orderId && 'hidden lg:block')}>
        {orderId ? (
          <ProductOrderPanel key={orderId} orderId={orderId} onBack={() => select(null)} onChanged={() => void load()} />
        ) : (
          <div className="grid min-h-64 place-items-center rounded-2xl border border-dashed border-[#d7dfcf] bg-white p-8 text-center text-sm text-muted">點選左側訂單以查看明細</div>
        )}
      </div>
    </div>
  )
}

function FilterSelect({ label, value, map, onChange }: { label: string; value: string; map: Record<string, readonly [string, string]>; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      <select className={sel} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">全部狀態</option>
        {Object.entries(map).map(([k, [l]]) => (
          <option key={k} value={k}>{l}</option>
        ))}
      </select>
    </label>
  )
}

/* ─────────────────────────── 明細 ─────────────────────────── */

interface Detail {
  id: string
  code: string
  status: string
  paymentStatus: string
  shippingStatus: string
  subtotal: number
  discount: number
  total: number
  recipientName: string
  recipientPhone: string
  recipientAddress: string
  shippingMethod: string | null
  trackingNumber: string | null
  paidAt: string | null
  shippedAt: string | null
  deliveredAt: string | null
  cancelledAt: string | null
  createdAt: string
  updatedAt: string
  user: { id: string; displayName: string; phone: string | null; email: string | null; adminNote: string | null } | null
  items: {
    id: string
    productName: string
    productSku: string
    quantity: number
    unitPrice: number
    subtotal: number
    product: {
      name: string
      sku: string
      category: { name: string } | null
      inventory: { currentQuantity: number; reservedQuantity: number; availableQuantity: number } | null
      images: { url: string }[]
    } | null
  }[]
  payments: { id: string; method: string; amount: number; status: string; transactionId: string | null; paidAt: string | null; createdAt: string }[]
  refunds: { id: string; reason: string; amount: number; status: string; transactionId: string | null; requestedAt: string; completedAt: string | null }[]
  shipment: { code: string; status: string; shippingCompany: string | null; trackingNumber: string | null; shippedAt: string | null; estimatedAt: string | null; deliveredAt: string | null; createdBy: string | null } | null
  inventoryTx: { id: string; type: string; quantity: number; balanceAfter: number; note: string | null; createdAt: string; inventory: { product: { name: string } } }[]
  purchaseItems: { id: string; quantity: number; createdAt: string; product: { name: string }; order: { code: string; status: string; receivedAt: string | null; supplier: { name: string } | null } }[]
  logs: { id: string; actor: string; action: string; detail: Record<string, unknown> | null; createdAt: string }[]
}

function Dl({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[6.5rem_1fr] gap-y-1.5">
      {rows.map(([k, v]) => (
        <React.Fragment key={k}>
          <dt className="text-muted">{k}</dt>
          <dd className="min-w-0 break-words">{v ?? '—'}</dd>
        </React.Fragment>
      ))}
    </dl>
  )
}

function logLabel(action: string) {
  return PRODUCT_ORDER_ACTION_LABEL[action.replace(/^PRODUCT_ORDER_/, '')] ?? action
}

export function ProductOrderPanel({ orderId, onBack, onChanged }: { orderId: string; onBack: () => void; onChanged: () => void }) {
  const [detail, setDetail] = React.useState<Detail | null>(null)
  const [canRefund, setCanRefund] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const load = React.useCallback(async () => {
    try {
      const r = await api<{ data: Detail; perms: { refund: boolean } }>(`/api/admin/product-orders/${orderId}`)
      setDetail(r.data)
      setCanRefund(r.perms.refund)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : '讀取失敗')
    }
  }, [orderId])

  React.useEffect(() => {
    void load()
  }, [load])

  const refreshAll = async () => {
    await load()
    onChanged()
  }

  const notes = detail?.logs.filter((l) => l.action === 'PRODUCT_ORDER_ADD_NOTE') ?? []
  const refunded = detail?.refunds.filter((r) => r.status === 'COMPLETED').reduce((n, r) => n + r.amount, 0) ?? 0

  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-start gap-2 pb-3">
        <button type="button" onClick={onBack} className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-[#e3e8dc] bg-white lg:hidden" aria-label="返回訂單列表">
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-mono text-xl font-bold text-[#1f2a22]">{detail?.code ?? '讀取中…'}</h2>
          <p className="text-sm text-muted">商品訂單明細</p>
        </div>
        <span className="hidden lg:block">
          <CloseButton onClick={onBack} />
        </span>
      </div>

      {error && <Block tone="danger">{error}</Block>}
      {!detail && !error && (
        <p className="flex items-center gap-2 py-6 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          讀取中…
        </p>
      )}

      {detail && (
        <div className="space-y-3">
          <Section icon={FileText} title="商品訂單摘要">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 xl:grid-cols-4">
              <div><dt className="text-xs text-muted">下單時間</dt><dd className="mt-0.5 font-semibold">{dt(detail.createdAt)}</dd></div>
              <div><dt className="text-xs text-muted">訂單金額</dt><dd className="mt-0.5 font-semibold tabular">{money(detail.total)}</dd></div>
              <div><dt className="text-xs text-muted">訂單狀態</dt><dd className="mt-0.5"><Status map={PRODUCT_ORDER_STATUS} value={detail.status} /></dd></div>
              <div><dt className="text-xs text-muted">付款狀態</dt><dd className="mt-0.5"><Status map={PRODUCT_PAYMENT_STATUS} value={detail.paymentStatus} /></dd></div>
              <div><dt className="text-xs text-muted">出貨狀態</dt><dd className="mt-0.5"><Status map={PRODUCT_SHIPPING_STATUS} value={detail.shippingStatus} /></dd></div>
              <div><dt className="text-xs text-muted">取貨／配送方式</dt><dd className="mt-0.5 font-semibold">{detail.shippingMethod ?? '—'}</dd></div>
              <div><dt className="text-xs text-muted">最後更新</dt><dd className="mt-0.5 font-semibold">{dt(detail.updatedAt)}</dd></div>
            </dl>
            <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1 border-t border-[#eef1e9] pt-3 text-xs">
              <dt className="text-muted">商品小計</dt><dd className="text-right">{money(detail.subtotal)}</dd>
              <dt className="text-muted">運費</dt><dd className="text-right">{money(Math.max(0, detail.total - detail.subtotal + detail.discount))}</dd>
              {detail.discount > 0 && (<><dt className="text-muted">折扣</dt><dd className="text-right">−{money(detail.discount)}</dd></>)}
              <dt className="font-semibold">實付金額</dt><dd className="text-right font-semibold">{money(detail.total)}</dd>
              {refunded > 0 && (<><dt className="text-muted">已退款</dt><dd className="text-right text-red-700">−{money(refunded)}</dd></>)}
            </dl>
          </Section>

          <Section icon={Package} title={`商品明細（${detail.items.length} 項）`}>
            <ul className="space-y-3">
              {detail.items.map((i) => {
                const inv = i.product?.inventory
                return (
                  <li key={i.id} className="flex gap-3">
                    <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-zinc-100">
                      {i.product?.images[0] ? <img src={i.product.images[0].url} alt={i.productName} className="h-full w-full object-cover" /> : <Package className="h-6 w-6 text-zinc-400" aria-hidden />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{i.productName}</p>
                      <p className="text-xs text-muted">SKU {i.productSku}・{i.product?.category?.name ?? '未分類'}</p>
                      <p className="text-xs text-muted">
                        {money(i.unitPrice)} × {i.quantity} ＝ <span className="font-semibold text-[#1f2a22]">{money(i.subtotal)}</span>
                      </p>
                      <p className="mt-0.5 text-xs">
                        {!i.product ? (
                          <Pill tone="gray">商品已刪除</Pill>
                        ) : !inv ? (
                          <Pill tone="gray">無庫存資料</Pill>
                        ) : (
                          <Pill tone={inv.availableQuantity <= 0 ? 'red' : inv.availableQuantity < i.quantity ? 'amber' : 'green'}>
                            可用庫存 {inv.availableQuantity}（目前 {inv.currentQuantity}・保留 {inv.reservedQuantity}）
                          </Pill>
                        )}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ul>
          </Section>

          <Section icon={UserRound} title="訂購人資料">
            <Dl
              rows={[
                ['訂購人', detail.user?.displayName ?? '—'],
                ['電話', detail.user?.phone ?? '—'],
                ['Email', detail.user?.email ?? '—'],
                ['LINE 名稱', detail.user?.displayName ?? '—'],
                [
                  '會員',
                  detail.user ? (
                    <Link href={`/admin/members/${detail.user.id}`} className="text-brand-700 hover:underline">#{detail.user.id.slice(-6)} 查看會員紀錄</Link>
                  ) : '—',
                ],
                ['會員備註', detail.user?.adminNote ?? '—'],
                [
                  '內部備註',
                  notes.length ? (
                    <ul className="space-y-1">
                      {notes.map((n) => (
                        <li key={n.id} className="whitespace-pre-wrap">
                          {String(n.detail?.note ?? '')}
                          <span className="ml-1 text-xs text-muted">— {n.actor}・{dt(n.createdAt)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : '—',
                ],
              ]}
            />
          </Section>

          <Section icon={MapPin} title="收件與取貨資料">
            <Dl
              rows={[
                ['收件人', detail.recipientName],
                ['收件電話', detail.recipientPhone],
                ['收件地址', detail.recipientAddress],
                ['取貨方式', detail.shippingMethod ?? '—'],
                ['取貨地點', '—'],
                ['預計取貨時間', detail.shipment?.estimatedAt ? dt(detail.shipment.estimatedAt) : '—'],
                [
                  '配送資訊',
                  detail.shipment
                    ? `${detail.shipment.code}・${detail.shipment.shippingCompany ?? '未填物流'}${detail.shipment.trackingNumber ? `・單號 ${detail.shipment.trackingNumber}` : ''}`
                    : detail.trackingNumber ?? '尚未建立出貨',
                ],
              ]}
            />
          </Section>

          <Section icon={CreditCard} title="付款紀錄">
            {detail.payments.length === 0 && detail.refunds.length === 0 ? (
              <p className="text-muted">尚無付款紀錄{detail.paidAt ? `（後台於 ${dt(detail.paidAt)} 標記為已付款）` : ''}</p>
            ) : (
              <div className="space-y-2">
                {detail.payments.map((p) => (
                  <Block key={p.id} tone={p.status === 'SUCCESS' ? 'ok' : p.status === 'FAILED' ? 'danger' : 'neutral'}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{PRODUCT_PAYMENT_METHOD[p.method] ?? p.method}・{money(p.amount)}</span>
                      <Status map={PRODUCT_PAYMENT_STATUS} value={p.status} />
                    </div>
                    <p className="mt-1 text-xs">付款時間 {dt(p.paidAt)}・交易編號 {p.transactionId ?? '—'}</p>
                  </Block>
                ))}
                {detail.refunds.map((r) => (
                  <Block key={r.id} tone={r.status === 'COMPLETED' ? 'ok' : r.status === 'FAILED' ? 'danger' : 'warn'}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">退款 {money(r.amount)}</span>
                      <Status map={PRODUCT_REFUND_STATUS} value={r.status} />
                    </div>
                    <p className="mt-1 text-xs">原因：{r.reason}</p>
                    <p className="text-xs">申請 {dt(r.requestedAt)}・完成 {dt(r.completedAt)}・交易編號 {r.transactionId ?? '—'}</p>
                  </Block>
                ))}
              </div>
            )}
          </Section>

          <Section icon={Boxes} title="商品進出貨紀錄" defaultOpen={false}>
            <div className="space-y-4">
              <div>
                <h4 className="mb-1 text-xs font-semibold text-muted">本訂單庫存異動（扣庫／回補）</h4>
                {detail.inventoryTx.length === 0 ? (
                  <p className="text-xs text-muted">尚無庫存異動。標記為已出貨時才會扣庫存。</p>
                ) : (
                  <ul className="space-y-1 text-xs">
                    {detail.inventoryTx.map((t) => (
                      <li key={t.id} className="flex flex-wrap justify-between gap-2">
                        <span>{dt(t.createdAt)}・{INVENTORY_TX_TYPE[t.type] ?? t.type}・{t.inventory.product.name}</span>
                        <span className={t.quantity < 0 ? 'text-red-700' : 'text-emerald-700'}>{t.quantity > 0 ? '+' : ''}{t.quantity}（結餘 {t.balanceAfter}）</span>
                        {t.note && <span className="w-full text-muted">原因：{t.note}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h4 className="mb-1 text-xs font-semibold text-muted">出貨紀錄</h4>
                {detail.shipment ? (
                  <p className="text-xs">
                    {detail.shipment.code}・<Status map={PRODUCT_SHIPPING_STATUS} value={detail.shipment.status} />・出貨 {dt(detail.shipment.shippedAt)}・送達 {dt(detail.shipment.deliveredAt)}・操作人員 {detail.shipment.createdBy ?? '—'}
                  </p>
                ) : (
                  <p className="text-xs text-muted">尚未建立出貨單</p>
                )}
              </div>
              <div>
                <h4 className="mb-1 text-xs font-semibold text-muted">相關商品近期進貨</h4>
                {detail.purchaseItems.length === 0 ? (
                  <p className="text-xs text-muted">沒有進貨紀錄</p>
                ) : (
                  <ul className="space-y-1 text-xs">
                    {detail.purchaseItems.map((p) => (
                      <li key={p.id}>
                        {p.order.code}・{p.product.name} × {p.quantity}・{p.order.supplier?.name ?? '—'}・{p.order.receivedAt ? `收貨 ${dt(p.order.receivedAt)}` : p.order.status}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </Section>

          <ActionsSection detail={detail} canRefund={canRefund} onDone={refreshAll} />

          <Section icon={History} title="操作紀錄" defaultOpen={false} id="product-order-log">
            {detail.logs.length === 0 ? (
              <p className="text-muted">尚無後台操作紀錄</p>
            ) : (
              <ol className="space-y-2">
                {detail.logs.map((l) => (
                  <li key={l.id} className="text-xs">
                    <span className="font-semibold">{logLabel(l.action)}</span>
                    <span className="ml-1 text-muted">{l.actor}・{dt(l.createdAt)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>
      )}
    </div>
  )
}

/* ─────────────────────────── 訂單操作 ─────────────────────────── */

type Form = null | 'CREATE_SHIPMENT' | 'MARK_SHIPPED' | 'CANCEL' | 'REQUEST_REFUND' | 'COMPLETE_REFUND' | 'UPDATE_RECIPIENT' | 'ADD_NOTE'

function ActionsSection({ detail, canRefund, onDone }: { detail: Detail; canRefund: boolean; onDone: () => Promise<void> }) {
  const { toast } = useToast()
  const [form, setForm] = React.useState<Form>(null)
  const [busy, setBusy] = React.useState(false)
  const [v, setV] = React.useState<Record<string, string>>({})
  const [restock, setRestock] = React.useState(false)
  const s = detail.status
  const shipped = detail.shippingStatus === 'SHIPPED' || detail.shippingStatus === 'DELIVERED'
  const openRefund = detail.refunds.find((r) => r.status === 'PENDING' || r.status === 'PROCESSING')
  const remaining = detail.total - detail.refunds.filter((r) => r.status !== 'FAILED').reduce((n, r) => n + r.amount, 0)

  const open = (f: Form, init: Record<string, string> = {}) => {
    setForm(f)
    setV(init)
    setRestock(false)
  }

  const run = async (action: string, extra: Record<string, unknown> = {}) => {
    setBusy(true)
    try {
      await api(`/api/admin/product-orders/${detail.id}`, { method: 'POST', body: JSON.stringify({ action, ...extra }) })
      toast(`已${PRODUCT_ORDER_ACTION_LABEL[action] ?? '完成'}`, 'success')
      setForm(null)
      await onDone()
    } catch (e) {
      toast(e instanceof Error ? e.message : '操作失敗', 'error')
    } finally {
      setBusy(false)
    }
  }

  const buttons: { key: string; label: string; show: boolean; onClick: () => void; tone?: 'primary' | 'danger' }[] = [
    { key: 'MARK_PAID', label: '標記為已付款', show: s === 'PENDING' && detail.paymentStatus === 'PENDING', onClick: () => void run('MARK_PAID'), tone: 'primary' },
    { key: 'START_PROCESSING', label: '開始處理', show: s === 'PAID', onClick: () => void run('START_PROCESSING'), tone: 'primary' },
    { key: 'CREATE_SHIPMENT', label: '建立出貨', show: (s === 'PAID' || s === 'PROCESSING') && !detail.shipment, onClick: () => open('CREATE_SHIPMENT', { shippingCompany: detail.shippingMethod ?? '' }) },
    { key: 'MARK_SHIPPED', label: '標記為已出貨', show: s === 'PAID' || s === 'PROCESSING', onClick: () => open('MARK_SHIPPED', { shippingCompany: detail.shipment?.shippingCompany ?? detail.shippingMethod ?? '', trackingNumber: detail.shipment?.trackingNumber ?? '' }), tone: 'primary' },
    { key: 'MARK_DELIVERED', label: '標記為已完成', show: s === 'SHIPPED', onClick: () => void run('MARK_DELIVERED'), tone: 'primary' },
    { key: 'CANCEL', label: '取消訂單', show: ['PENDING', 'PAID', 'PROCESSING'].includes(s), onClick: () => open('CANCEL'), tone: 'danger' },
    { key: 'REQUEST_REFUND', label: '申請退款', show: canRefund && detail.paymentStatus === 'SUCCESS' && !openRefund && remaining > 0, onClick: () => open('REQUEST_REFUND', { amount: String(remaining) }), tone: 'danger' },
    { key: 'COMPLETE_REFUND', label: '完成退款', show: canRefund && !!openRefund, onClick: () => open('COMPLETE_REFUND'), tone: 'primary' },
    { key: 'UPDATE_RECIPIENT', label: '修改收件資料', show: !shipped, onClick: () => open('UPDATE_RECIPIENT', { recipientName: detail.recipientName, recipientPhone: detail.recipientPhone, recipientAddress: detail.recipientAddress, shippingMethod: detail.shippingMethod ?? '' }) },
    { key: 'ADD_NOTE', label: '新增內部備註', show: true, onClick: () => open('ADD_NOTE') },
  ]

  const input = (k: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      <input value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} className={field} {...props} />
    </label>
  )

  return (
    <Section icon={ClipboardList} title="訂單操作">
      <div className="flex flex-wrap gap-2">
        {buttons.filter((b) => b.show).map((b) => (
          <button
            key={b.key}
            type="button"
            disabled={busy}
            onClick={b.onClick}
            className={cn(
              'min-h-11 rounded-xl px-3 text-sm font-semibold disabled:opacity-40',
              b.tone === 'primary' ? 'bg-[#1f4d34] text-white' : b.tone === 'danger' ? 'border border-red-300 text-red-700 hover:bg-red-50' : 'border border-[#d7dfcf] bg-white hover:bg-[#fafcf7]',
            )}
          >
            {b.label}
          </button>
        ))}
        <a href="#product-order-log" className="inline-flex min-h-11 items-center rounded-xl border border-[#d7dfcf] bg-white px-3 text-sm hover:bg-[#fafcf7]">
          查看操作紀錄
        </a>
      </div>
      {!canRefund && detail.paymentStatus === 'SUCCESS' && <p className="mt-2 text-xs text-muted">退款需要「退款核准」權限。</p>}

      {form && (
        <form
          className="mt-3 space-y-2 rounded-xl bg-[#fafcf7] p-3 ring-1 ring-[#e3e8dc]"
          onSubmit={(e) => {
            e.preventDefault()
            if (form === 'REQUEST_REFUND') void run(form, { amount: Number(v.amount), reason: v.reason })
            else if (form === 'COMPLETE_REFUND') void run(form, { refundId: openRefund?.id, transactionId: v.transactionId, restock })
            else void run(form, v)
          }}
        >
          <p className="text-sm font-semibold">{PRODUCT_ORDER_ACTION_LABEL[form]}</p>
          {(form === 'CREATE_SHIPMENT' || form === 'MARK_SHIPPED') && (
            <>
              {input('shippingCompany', '物流公司／配送方式')}
              {input('trackingNumber', '物流單號（選填）')}
              {form === 'CREATE_SHIPMENT' && input('estimatedAt', '預計送達日期（選填）', { type: 'date' })}
              {form === 'MARK_SHIPPED' && <Block tone="warn" className="text-xs">標記為已出貨後，會依訂單數量扣除商品庫存，並寫入庫存異動紀錄。</Block>}
            </>
          )}
          {form === 'CANCEL' && (
            <>
              {input('reason', '取消原因', { required: true })}
              {detail.paymentStatus === 'SUCCESS' && <Block tone="warn" className="text-xs">此訂單已付款，取消後會自動建立一筆 {money(remaining)} 的退款申請。</Block>}
            </>
          )}
          {form === 'REQUEST_REFUND' && (
            <>
              {input('amount', `退款金額（最多 ${money(remaining)}）`, { type: 'number', min: 1, max: remaining, step: 1, required: true })}
              {input('reason', '退款原因', { required: true })}
            </>
          )}
          {form === 'COMPLETE_REFUND' && openRefund && (
            <>
              <p className="text-xs">退款 {money(openRefund.amount)}・{openRefund.reason}</p>
              {input('transactionId', '退款交易編號（選填）')}
              {shipped && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} className="h-4 w-4" />
                  商品已退回，把數量加回庫存
                </label>
              )}
              <Block tone="danger" className="text-xs">請先在金流後台或銀行完成實際退款，這裡只記錄結果。</Block>
            </>
          )}
          {form === 'UPDATE_RECIPIENT' && (
            <>
              {input('recipientName', '收件人', { required: true })}
              {input('recipientPhone', '收件電話', { required: true })}
              {input('recipientAddress', '收件地址', { required: true })}
              {input('shippingMethod', '取貨或配送方式')}
            </>
          )}
          {form === 'ADD_NOTE' && (
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted">備註內容（只有後台看得到）</span>
              <textarea value={v.note ?? ''} onChange={(e) => setV({ ...v, note: e.target.value })} rows={3} maxLength={1000} required className="w-full rounded-xl border border-[#d7dfcf] bg-white px-3 py-2 text-sm" />
            </label>
          )}
          <div className="flex gap-2 pt-1">
            <button type="submit" disabled={busy} className="h-11 flex-1 rounded-xl bg-[#1f4d34] text-sm font-semibold text-white disabled:opacity-40">
              {busy ? '處理中…' : '確認'}
            </button>
            <button type="button" onClick={() => setForm(null)} className="h-11 rounded-xl border border-zinc-300 px-4 text-sm">取消</button>
          </div>
        </form>
      )}
    </Section>
  )
}
