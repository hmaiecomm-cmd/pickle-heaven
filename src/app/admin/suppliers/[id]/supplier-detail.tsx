'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Pill } from '@/components/admin/page-bits'
import { useToast } from '@/components/ui/toast'
import { AUTH_TYPE, IMPORT_STATUS, INTEGRATION_MODE, SETTLEMENT_CYCLE, SUPPLIER_STATUS, bpToPercent } from '@/lib/supplier-labels'
import { Field, SupplierForm, api, inputCls, type SupplierDTO } from '../supplier-form'
import { describeRule, suggestSalePrice } from '@/lib/supplier-pricing'
import { Price } from '@/app/shop/shop-ui'

export interface ApiLogDTO {
  id: string
  action: string
  environment: string
  requestPayload: { method?: string; url?: string; attempts?: number } | null
  httpStatus: number | null
  success: boolean
  errorMessage: string | null
  durationMs: number | null
  createdAt: string
}

export interface WebhookLogDTO {
  id: string
  eventType: string
  signatureValid: boolean
  processed: boolean
  error: string | null
  createdAt: string
}

interface ImportRow {
  id: string
  externalProductId: string
  externalVariantId: string | null
  name: string
  images: string[] | null
  brand: string | null
  barcode: string | null
  supplierCost: number | null
  supplierStock: number | null
  supplierListed: boolean
  suggestedPrice: number | null
  listPrice: number | null
  sourceUrl: string | null
  description: string | null
  status: string
  syncError: string | null
  updatedAt: string
  reviewedBy: string | null
  product: { id: string; code: string; name: string; published: boolean; price: number } | null
}

type Tab = 'overview' | 'edit' | 'tests' | 'imports' | 'apiLogs' | 'webhookLogs'

const fmt = (v: string | null) => (v ? new Date(v).toLocaleString('zh-TW', { hour12: false }) : '—')

const ACTIONS: Array<{ action: string; label: string; from: string[]; danger?: boolean; confirm?: string }> = [
  { action: 'SUBMIT', label: '送出審核', from: ['DRAFT'] },
  { action: 'AUTHORIZE', label: '核准授權', from: ['DRAFT', 'PENDING_REVIEW', 'SUSPENDED', 'API_ERROR'] },
  { action: 'SUSPEND', label: '停用', from: ['DRAFT', 'PENDING_REVIEW', 'AUTHORIZED', 'API_ERROR'], confirm: '停用後不能同步或呼叫此供應商，確定？' },
  { action: 'TERMINATE', label: '結束合作', from: ['DRAFT', 'PENDING_REVIEW', 'AUTHORIZED', 'API_ERROR', 'SUSPENDED'], danger: true, confirm: '結束合作後不能恢復（歷史資料會保留），確定？' },
]

export function SupplierDetail({ supplier: initial, apiLogs, webhookLogs, categories }: { supplier: SupplierDTO; apiLogs: ApiLogDTO[]; webhookLogs: WebhookLogDTO[]; categories: Array<{ id: string; name: string }> }) {
  const router = useRouter()
  const { toast } = useToast()
  const [supplier, setSupplier] = React.useState(initial)
  const [tab, setTab] = React.useState<Tab>('overview')
  const [busy, setBusy] = React.useState(false)
  React.useEffect(() => setSupplier(initial), [initial])

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      toast(e instanceof Error ? e.message : '操作失敗', 'error')
    } finally {
      setBusy(false)
      router.refresh()
    }
  }

  const st = SUPPLIER_STATUS[supplier.status] ?? { label: supplier.status, tone: 'gray' as const }
  const isApi = supplier.integrationMode === 'API'
  const tabs: Array<[Tab, string]> = [
    ['overview', '概況與授權'],
    ['edit', '編輯資料'],
    ...(isApi ? ([['tests', '測試工具']] as Array<[Tab, string]>) : []),
    ['imports', '商品導入'],
    ['apiLogs', `API Log（${apiLogs.length}）`],
    ['webhookLogs', `Webhook Log（${webhookLogs.length}）`],
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1 rounded-xl border border-zinc-200 bg-white p-1">
        {tabs.map(([k, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={`rounded-lg px-3 py-1.5 text-sm ${tab === k ? 'bg-brand-600 font-semibold text-white' : 'text-zinc-600 hover:bg-zinc-100'}`}>
            {l}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-6 lg:col-span-2">
            <div className="flex items-center gap-2">
              <Pill tone={st.tone}>{st.label}</Pill>
              <span className="text-xs text-zinc-500">{INTEGRATION_MODE[supplier.integrationMode]}</span>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <Info label="統一編號" value={supplier.taxId} />
              <Info label="聯絡人" value={supplier.contactName} />
              <Info label="聯絡電話" value={supplier.contactPhone} />
              <Info label="Email" value={supplier.email} />
              <Info label="結算週期" value={SETTLEMENT_CYCLE[supplier.settlementCycle]} />
              <Info label="平台佣金" value={supplier.commissionType === 'PERCENTAGE' ? `${bpToPercent(supplier.commissionRate)}%` : `每件 NT$${supplier.commissionRate}`} />
              <Info label="出貨時效" value={`${supplier.defaultLeadDays} 天`} />
              <Info label="合作期間" value={supplier.cooperationStartDate || supplier.cooperationEndDate ? `${supplier.cooperationStartDate?.slice(0, 10) ?? '—'} ～ ${supplier.cooperationEndDate?.slice(0, 10) ?? '—'}` : null} />
              {isApi && <Info label="API 認證" value={AUTH_TYPE[supplier.apiAuthType]} />}
            </dl>
            <div className="flex flex-wrap gap-2 border-t border-zinc-100 pt-3">
              {ACTIONS.filter((a) => a.from.includes(supplier.status)).map((a) => (
                <button
                  key={a.action}
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      if (a.confirm && !confirm(a.confirm)) return
                      setSupplier(await api<SupplierDTO>(`/api/admin/suppliers/${supplier.id}`, { method: 'POST', body: JSON.stringify({ action: a.action }) }))
                      toast(`已${a.label}`, 'success')
                    })
                  }
                  className={`rounded-lg px-3 py-2 text-sm disabled:opacity-50 ${a.action === 'AUTHORIZE' ? 'bg-brand-600 font-semibold text-white hover:bg-brand-700' : a.danger ? 'border border-red-300 text-red-700 hover:bg-red-50' : 'border border-zinc-300 hover:bg-zinc-50'}`}
                >
                  {a.label}
                </button>
              ))}
            </div>
            {isApi && supplier.status !== 'AUTHORIZED' && !supplier.lastSuccessAt && (
              <p className="text-xs text-amber-700">核准授權前，請先到「測試工具」完成一次成功的測試連接。</p>
            )}
          </div>
          {isApi && (
            <div className="space-y-2 rounded-2xl border border-zinc-200 bg-white p-6 text-sm">
              <h3 className="font-semibold">連線狀態</h3>
              <Info label="最後連線時間" value={fmt(supplier.lastConnectionAt)} />
              <Info label="最後成功時間" value={fmt(supplier.lastSuccessAt)} />
              <Info label="最後同步時間" value={fmt(supplier.lastSyncAt)} />
              <Info label="HTTP 狀態" value={supplier.lastHttpStatus != null ? String(supplier.lastHttpStatus) : null} />
              <Info label="連續失敗次數" value={String(supplier.failureCount)} />
              {supplier.lastErrorMessage && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{supplier.lastErrorMessage}</p>}
            </div>
          )}
        </div>
      )}

      {tab === 'edit' && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-6">
          <SupplierForm
            key={supplier.id + supplier.integrationMode}
            supplier={supplier}
            onSaved={(s) => {
              setSupplier(s)
              toast('已儲存', 'success')
              router.refresh()
            }}
          />
        </div>
      )}

      {tab === 'tests' && <TestTools supplier={supplier} busy={busy} run={run} toast={toast} />}
      {tab === 'imports' && <ImportQueue supplier={supplier} categories={categories} toast={toast} />}

      {tab === 'apiLogs' && (
        <LogTable
          empty="還沒有 API 呼叫紀錄"
          head={['時間', '動作', '環境', 'HTTP', '結果', '耗時', '網址／錯誤']}
          rows={apiLogs.map((l) => [
            fmt(l.createdAt),
            l.action,
            l.environment === 'PRODUCTION' ? '正式' : '測試',
            l.httpStatus ?? '—',
            l.success ? <Pill key="ok" tone="green">成功</Pill> : <Pill key="ng" tone="red">失敗</Pill>,
            l.durationMs != null ? `${l.durationMs} ms` : '—',
            <span key="d" className={l.success ? 'text-zinc-500' : 'text-red-600'}>
              {l.errorMessage ?? `${l.requestPayload?.method ?? ''} ${l.requestPayload?.url ?? ''}`}
              {(l.requestPayload?.attempts ?? 1) > 1 ? `（嘗試 ${l.requestPayload?.attempts} 次）` : ''}
            </span>,
          ])}
        />
      )}
      {tab === 'webhookLogs' && (
        <LogTable
          empty="還沒有收到 Webhook（接收端將在第四階段開放）"
          head={['時間', '事件', '簽章', '已處理', '錯誤']}
          rows={webhookLogs.map((l) => [fmt(l.createdAt), l.eventType, l.signatureValid ? '有效' : '無效', l.processed ? '是' : '否', l.error ?? ''])}
        />
      )}
    </div>
  )
}

function TestTools({ supplier, busy, run, toast }: { supplier: SupplierDTO; busy: boolean; run: (fn: () => Promise<void>) => Promise<void>; toast: (m: string, t?: 'success' | 'error') => void }) {
  const [env, setEnv] = React.useState<'TEST' | 'PRODUCTION'>('TEST')
  const [result, setResult] = React.useState<string | null>(null)
  const call = (path: string, label: string, describe: (r: Record<string, unknown>) => string) =>
    run(async () => {
      setResult(null)
      try {
        const r = await api<Record<string, unknown>>(`/api/admin/suppliers/${supplier.id}/${path}`, { method: 'POST', body: JSON.stringify({ environment: env }) })
        setResult(`✅ ${label}成功：${describe(r)}`)
        toast(`${label}成功`, 'success')
      } catch (e) {
        setResult(`❌ ${label}失敗：${e instanceof Error ? e.message : e}`)
        throw e
      }
    })

  const pending: Array<[string, string]> = [
    ['測試庫存查詢', '第二階段'],
    ['測試建立訂單', '第三階段'],
    ['測試查詢訂單', '第三階段'],
    ['測試物流查詢', '第三階段'],
    ['測試取消訂單', '第三階段'],
    ['測試退款流程', '第四階段'],
  ]

  return (
    <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-semibold">呼叫環境</span>
        <label className="flex items-center gap-1"><input type="radio" checked={env === 'TEST'} onChange={() => setEnv('TEST')} />測試</label>
        <label className="flex items-center gap-1">
          <input
            type="radio"
            checked={env === 'PRODUCTION'}
            onChange={() => {
              if (confirm('正式環境會對供應商的正式系統發出請求。建立訂單等寫入動作將真的成立，確定切換？')) setEnv('PRODUCTION')
            }}
          />
          正式
        </label>
        {env === 'PRODUCTION' && <Pill tone="red">正式環境</Pill>}
      </div>
      <p className="text-xs text-zinc-500">
        平台會呼叫 <code className="rounded bg-zinc-100 px-1">GET {supplier.apiBaseUrl || '{API Base URL}'}/products</code>，回傳商品陣列或含 products／data／items 陣列的物件；每項至少要有 id 與 name，可帶 cost、stock、images、brand、barcode、variantId。
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void call('test-connection', '測試連接', (r) => `HTTP ${r.httpStatus}`)} className="rounded-lg bg-brand-600 px-3 py-2 font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
          測試連接
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void call('sync-products', '商品同步', (r) => {
              const failed = (r.failed as unknown[] | undefined)?.length ?? 0
              return `取得 ${r.fetched} 筆，新增 ${r.created}、更新 ${r.updated}、標記供應商已刪除 ${r.markedDeleted}${failed ? `、格式錯誤 ${failed}` : ''}。請到「商品導入」審核。`
            })
          }
          className="rounded-lg border border-zinc-300 px-3 py-2 hover:bg-zinc-50 disabled:opacity-50"
        >
          測試商品同步
        </button>
        {pending.map(([l, phase]) => (
          <button key={l} type="button" disabled title={`${phase}開放`} className="cursor-not-allowed rounded-lg border border-dashed border-zinc-300 px-3 py-2 text-zinc-400">
            {l}（{phase}）
          </button>
        ))}
      </div>
      {result && <p className={`whitespace-pre-wrap rounded-lg px-3 py-2 ${result.startsWith('✅') ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{result}</p>}
    </div>
  )
}

function ImportQueue({ supplier, categories, toast }: { supplier: SupplierDTO; categories: Array<{ id: string; name: string }>; toast: (m: string, t?: 'success' | 'error') => void }) {
  const supplierId = supplier.id
  const [rows, setRows] = React.useState<ImportRow[] | null>(null)
  const [filter, setFilter] = React.useState('PENDING_REVIEW')
  const [reviewing, setReviewing] = React.useState<string | null>(null)
  const [preview, setPreview] = React.useState<string | null>(null)
  const [form, setForm] = React.useState({ categoryId: categories[0]?.id ?? '', price: '', msrp: '', sku: '' })
  const [busy, setBusy] = React.useState(false)
  const [urls, setUrls] = React.useState('')
  const startReview = (r: ImportRow) => {
    const suggested = suggestSalePrice(supplier, r)
    setReviewing(r.id)
    setForm({ categoryId: categories[0]?.id ?? '', price: suggested != null ? String(suggested) : r.supplierCost != null ? String(r.supplierCost) : '', msrp: r.listPrice != null ? String(r.listPrice) : '', sku: '' })
  }
  const importUrls = async () => {
    const list = urls.split(/\s+/).map((u) => u.trim()).filter(Boolean).slice(0, 20)
    if (!list.length) return
    setBusy(true)
    let ok = 0
    for (const url of list) {
      try {
        await api(`/api/admin/suppliers/${supplierId}/import-url`, { method: 'POST', body: JSON.stringify({ url }) })
        ok++
      } catch (e) {
        toast(`${url}：${e instanceof Error ? e.message : '匯入失敗'}`, 'error')
      }
    }
    setBusy(false)
    if (ok) {
      toast(`已匯入 ${ok} 個商品，請審核`, 'success')
      setUrls('')
      setFilter('PENDING_REVIEW')
      await load()
    }
  }

  const load = React.useCallback(async () => {
    const r = await api<{ data: ImportRow[] }>(`/api/admin/supplier-imports?supplierId=${supplierId}${filter ? `&status=${filter}` : ''}`)
    setRows(r.data)
  }, [supplierId, filter])
  React.useEffect(() => {
    load().catch((e) => toast(e instanceof Error ? e.message : '載入失敗', 'error'))
  }, [load, toast])

  const act = async (id: string, body: Record<string, unknown>, ok: string) => {
    setBusy(true)
    try {
      await api(`/api/admin/supplier-imports/${id}`, { method: 'POST', body: JSON.stringify(body) })
      toast(ok, 'success')
      setReviewing(null)
      await load()
    } catch (e) {
      toast(e instanceof Error ? e.message : '操作失敗', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-6 text-sm">
      <div className="space-y-2 rounded-xl border border-zinc-200 p-3">
        <p className="font-medium">從供應商官網匯入商品</p>
        {supplier.website ? (
          <>
            <p className="text-xs text-zinc-500">
              貼上 {new URL(supplier.website).hostname} 的商品頁網址（一行一個，最多 20 個）。系統會讀取名稱、售價、原價、庫存、規格與圖片，建立「待審核」紀錄，不會直接上架。
            </p>
            <textarea value={urls} onChange={(e) => setUrls(e.target.value)} rows={3} className="w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-xs" placeholder={`${supplier.website.replace(/\/$/, '')}/...`} />
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" disabled={busy || !urls.trim()} onClick={() => void importUrls()} className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
                {busy ? '匯入中…' : '匯入'}
              </button>
              <span className="text-xs text-zinc-500">售價規則：{describeRule(supplier)}</span>
            </div>
          </>
        ) : (
          <p className="text-xs text-amber-700">請先在「編輯資料」填寫官網網址，才能從官網匯入商品。</p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select value={filter} onChange={(e) => setFilter(e.target.value)} className={`${inputCls} max-w-[12rem]`} aria-label="狀態篩選">
          <option value="">全部狀態</option>
          {Object.entries(IMPORT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <p className="text-xs text-zinc-500">同步進來的商品不會自動上架；審核通過後會建立一筆草稿商品，售價與分類由您決定。</p>
      </div>
      {categories.length === 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">尚未建立商品分類，請先到「商品上架／商品設定」新增分類，才能審核通過。</p>}
      {rows === null ? (
        <p className="py-4 text-xs text-zinc-500">載入中…</p>
      ) : rows.length === 0 ? (
        <p className="py-4 text-xs text-zinc-500">沒有符合的商品。到「測試工具」按「測試商品同步」可從供應商取回商品。</p>
      ) : (
        <ul className="divide-y divide-zinc-100">
          {rows.map((r) => {
            const s = IMPORT_STATUS[r.status] ?? { label: r.status, tone: 'gray' as const }
            const img = r.images?.[0]
            return (
              <li key={r.id} className="py-3">
                <div className="flex gap-3">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-zinc-100">{img && <img src={img} alt="" className="h-full w-full object-cover" />}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{r.name}</span>
                      <Pill tone={s.tone}>{s.label}</Pill>
                      {!r.supplierListed && <Pill tone="gray">供應商端已下架</Pill>}
                    </div>
                    <p className="text-xs text-zinc-500">
                      外部編號 {r.externalProductId}
                      {r.externalVariantId ? `／規格 ${r.externalVariantId}` : ''}
                      {r.brand ? `・${r.brand}` : ''}・供應商售價 {r.suggestedPrice != null ? `NT$${r.suggestedPrice.toLocaleString()}` : '—'}
                      {r.listPrice != null ? `（原價 NT$${r.listPrice.toLocaleString()}）` : ''}・成本 {r.supplierCost != null ? `NT$${r.supplierCost.toLocaleString()}` : '未知'}・供應商庫存 {r.supplierStock ?? '—'}
                    </p>
                    {r.sourceUrl && (
                      <a href={r.sourceUrl} target="_blank" rel="noreferrer noopener" className="text-xs text-brand-700 hover:underline">
                        供應商商品頁
                      </a>
                    )}
                    {r.syncError && <p className="text-xs text-red-600">{r.syncError}</p>}
                    {r.product && (
                      <p className="text-xs">
                        已建立商品 <Link href="/admin/settings/products" className="text-brand-700 hover:underline">{r.product.code}</Link>・售價 NT${r.product.price.toLocaleString()}・{r.product.published ? '上架中' : '草稿'}
                      </p>
                    )}
                  </div>
                  {r.status === 'PENDING_REVIEW' && reviewing !== r.id && (
                    <div className="flex shrink-0 items-start gap-2">
                      <button type="button" onClick={() => setPreview(preview === r.id ? null : r.id)} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs hover:bg-zinc-50">{preview === r.id ? '收起預覽' : '前台預覽'}</button>
                      <button type="button" onClick={() => startReview(r)} className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700">審核</button>
                      <button type="button" disabled={busy} onClick={() => { if (confirm('不採用這個商品？')) void act(r.id, { action: 'REJECT' }, '已標記不採用') }} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs hover:bg-zinc-50">不採用</button>
                    </div>
                  )}
                </div>
                {(preview === r.id || reviewing === r.id) && (
                  <ProductPreview row={r} price={reviewing === r.id && form.price !== '' ? Number(form.price) : suggestSalePrice(supplier, r)} msrp={reviewing === r.id ? (form.msrp === '' ? null : Number(form.msrp)) : r.listPrice} categoryName={reviewing === r.id ? categories.find((c) => c.id === form.categoryId)?.name ?? null : null} leadDays={supplier.defaultLeadDays} supplierName={supplier.name} />
                )}
                {reviewing === r.id && (
                  <div className="mt-3 grid grid-cols-1 gap-3 rounded-xl bg-zinc-50 p-3 sm:grid-cols-5">
                    <Field label="商品分類 *">
                      <select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} className={inputCls}>
                        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </Field>
                    <Field label="平台售價（元）*">
                      <input type="number" min={0} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className={inputCls} />
                    </Field>
                    <Field label="原價（劃線價，可空）">
                      <input type="number" min={0} value={form.msrp} onChange={(e) => setForm({ ...form, msrp: e.target.value })} className={inputCls} />
                    </Field>
                    <Field label="SKU（留空自動產生）">
                      <input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className={inputCls} maxLength={50} />
                    </Field>
                    <div className="flex items-end gap-2">
                      <button type="button" disabled={busy || !form.categoryId || form.price === ''} onClick={() => void act(r.id, { action: 'APPROVE', categoryId: form.categoryId, price: Number(form.price), msrp: form.msrp === '' ? null : Number(form.msrp), ...(form.sku ? { sku: form.sku } : {}) }, '審核通過，已建立草稿商品（尚未上架）')} className="h-10 rounded-lg bg-brand-600 px-3 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">通過</button>
                      <button type="button" onClick={() => setReviewing(null)} className="h-10 rounded-lg border border-zinc-300 px-3 text-sm hover:bg-white">取消</button>
                    </div>
                    {form.price !== '' && r.supplierCost != null && (
                      <p className="text-xs text-zinc-600 sm:col-span-5">售價 − 成本 = NT${(Number(form.price) - r.supplierCost).toLocaleString()}（佣金與結算在第四階段計算）</p>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** 依前台商品頁（/shop/products/[id]）的版面呈現；前台目前只顯示主圖 */
function ProductPreview({ row, price, msrp, categoryName, leadDays, supplierName }: { row: ImportRow; price: number | null; msrp: number | null; categoryName: string | null; leadDays: number; supplierName: string }) {
  const [img, setImg] = React.useState(0)
  const images = row.images ?? []
  const stock = row.supplierStock ?? 0
  return (
    <div className="mt-3 rounded-xl border border-dashed border-zinc-300 bg-white p-4">
      <p className="mb-3 text-xs font-semibold text-zinc-500">前台預覽（尚未上架，客人看不到）</p>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="space-y-2">
          <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-zinc-100">
            {images[img] ? <img src={images[img]} alt={row.name} className="h-full w-full object-cover" /> : <div className="text-4xl text-zinc-400">📦</div>}
          </div>
          {images.length > 1 && (
            <div className="flex flex-wrap gap-1">
              {images.map((u, i) => (
                <button key={u} type="button" onClick={() => setImg(i)} className={`h-12 w-12 overflow-hidden rounded border ${i === img ? 'border-brand-600' : 'border-zinc-200'}`}>
                  <img src={u} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
              <p className="w-full text-[11px] text-zinc-400">共 {images.length} 張；前台商品頁目前只顯示第 1 張（主圖）。</p>
            </div>
          )}
        </div>
        <div className="space-y-4">
          <div>
            <h3 className="mb-1 text-2xl font-bold">{row.name}</h3>
            <p className="text-zinc-600">{categoryName ?? '（審核時選擇分類）'}</p>
          </div>
          <div>
            <div className="mb-1">{price != null ? <Price price={price} msrp={msrp} size="lg" /> : <span className="text-sm text-amber-700">尚無售價（缺供應商售價或成本）</span>}</div>
            <div className={`text-sm font-semibold ${stock > 0 ? 'text-green-600' : 'text-red-600'}`}>{stock > 0 ? `有貨（${stock} 件）` : '缺貨'}</div>
            <p className="mt-1 text-[11px] text-zinc-400">
              （僅後台可見）出貨方：{supplierName}・預計 {leadDays} 天內出貨。前台目前不顯示出貨方，第二階段才會加上。
            </p>
          </div>
          <p className="whitespace-pre-line leading-relaxed text-zinc-700">{row.description ?? ''}</p>
        </div>
      </div>
    </div>
  )
}

function Info({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="font-medium">{value || '—'}</dd>
    </div>
  )
}

function LogTable({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (!rows.length) return <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500">{empty}</div>
  return (
    <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white">
      <table className="w-full text-xs">
        <thead className="bg-zinc-50 text-left text-zinc-500">
          <tr>{head.map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-zinc-100">{r.map((c, j) => <td key={j} className="px-3 py-2 align-top">{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
