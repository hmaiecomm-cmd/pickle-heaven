'use client'

import * as React from 'react'
import { Check, ImagePlus, Pencil, Plus, Search, Tags, Trash2, Upload, X } from 'lucide-react'
import { Pill } from '@/components/admin/page-bits'
import { useToast } from '@/components/ui/toast'
import { PRODUCT_SOURCE, SUPPLIER_STATUS, bpToPercent, percentToBp } from '@/lib/supplier-labels'

export interface CategoryRow {
  id: string
  name: string
  _count: { products: number }
}

interface Product {
  id: string
  code: string
  name: string
  sku: string
  price: number
  msrp: number | null
  status: string
  published: boolean
  categoryId: string
  description: string | null
  images: Array<{ id: string; url: string; isCover: boolean }>
  inventory: { currentQuantity: number; availableQuantity: number } | null
  sourceType: 'OWN' | 'SUPPLIER' | 'AFFILIATE'
  supplierId: string | null
  externalProductId: string | null
  externalVariantId: string | null
  externalUrl: string | null
  supplierCost: number | null
  commissionRateOverride: number | null
  estimatedShipDays: number | null
  supplierReviewStatus: string
  showThirdPartyShippingLabel: boolean
  showSupplierName: boolean
  autoDelistOnLowStock: boolean
  autoDelistOnSupplierDelist: boolean
  priceChangeRequiresReview: boolean
  autoSyncStock: boolean
}

export interface SupplierOption {
  id: string
  name: string
  code: string
  status: string
}

const FLAG_LABELS = {
  showThirdPartyShippingLabel: '前台顯示「第三方供應商出貨」',
  showSupplierName: '前台顯示供應商名稱',
  autoDelistOnLowStock: '庫存不足時自動下架',
  autoDelistOnSupplierDelist: '供應商下架時同步下架',
  priceChangeRequiresReview: '價格變動需重新審核',
  autoSyncStock: '庫存變動自動同步',
} as const
type FlagKey = keyof typeof FLAG_LABELS

type Form = {
  name: string
  sku: string
  categoryId: string
  price: string
  msrp: string
  description: string
  initialStock: string
  sourceType: Product['sourceType']
  supplierId: string
  externalProductId: string
  externalVariantId: string
  externalUrl: string
  supplierCost: string
  commissionPercent: string
  estimatedShipDays: string
} & Record<FlagKey, boolean>

const NO_FLAGS: Record<FlagKey, boolean> = { showThirdPartyShippingLabel: false, showSupplierName: false, autoDelistOnLowStock: false, autoDelistOnSupplierDelist: false, priceChangeRequiresReview: false, autoSyncStock: false }
const EMPTY_FORM: Form = {
  name: '', sku: '', categoryId: '', price: '', msrp: '', description: '', initialStock: '0',
  sourceType: 'OWN', supplierId: '', externalProductId: '', externalVariantId: '', externalUrl: '', supplierCost: '', commissionPercent: '', estimatedShipDays: '',
  ...NO_FLAGS,
}
const input = 'h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm'

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init?.body && !(init.body instanceof FormData) ? { ...init, headers: { 'Content-Type': 'application/json' } } : init)
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || `操作失敗（${res.status}）`)
  return body as T
}

const str = (n: number | null) => (n == null ? '' : String(n))

function formOf(p: Product): Form {
  return {
    name: p.name, sku: p.sku, categoryId: p.categoryId, price: String(p.price), msrp: str(p.msrp), description: p.description ?? '', initialStock: '0',
    sourceType: p.sourceType, supplierId: p.supplierId ?? '', externalProductId: p.externalProductId ?? '', externalVariantId: p.externalVariantId ?? '', externalUrl: p.externalUrl ?? '',
    supplierCost: str(p.supplierCost), commissionPercent: bpToPercent(p.commissionRateOverride), estimatedShipDays: str(p.estimatedShipDays),
    showThirdPartyShippingLabel: p.showThirdPartyShippingLabel, showSupplierName: p.showSupplierName, autoDelistOnLowStock: p.autoDelistOnLowStock,
    autoDelistOnSupplierDelist: p.autoDelistOnSupplierDelist, priceChangeRequiresReview: p.priceChangeRequiresReview, autoSyncStock: p.autoSyncStock,
  }
}

export function ProductEditor({ categories: initialCategories, suppliers }: { categories: CategoryRow[]; suppliers: SupplierOption[] }) {
  const { toast } = useToast()
  const [categories, setCategories] = React.useState(initialCategories)
  const [products, setProducts] = React.useState<Product[]>([])
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [mode, setMode] = React.useState<'view' | 'edit' | 'new'>('view')
  const [form, setForm] = React.useState<Form>(EMPTY_FORM)
  const [searchText, setSearchText] = React.useState('')
  const [filterCategory, setFilterCategory] = React.useState('')
  const [filterStatus, setFilterStatus] = React.useState('')
  const [loading, setLoading] = React.useState(true)
  const [busy, setBusy] = React.useState(false)
  const [showCategories, setShowCategories] = React.useState(initialCategories.length === 0)

  const fail = React.useCallback((e: unknown) => toast(e instanceof Error ? e.message : '操作失敗', 'error'), [toast])

  const loadProducts = React.useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ q: searchText, categoryId: filterCategory, status: filterStatus })
      const r = await api<{ data: Product[] }>(`/api/admin/products?${params}`)
      setProducts(r.data)
    } catch (e) {
      fail(e)
    } finally {
      setLoading(false)
    }
  }, [searchText, filterCategory, filterStatus, fail])

  React.useEffect(() => {
    void loadProducts()
  }, [loadProducts])

  const loadCategories = async () => {
    const r = await api<{ data: CategoryRow[] }>('/api/admin/product-categories')
    setCategories(r.data)
  }

  const selected = products.find((p) => p.id === selectedId) ?? null
  const cover = selected?.images.find((i) => i.isCover) ?? selected?.images[0]
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value })

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  const startNew = () => {
    if (!categories.length) {
      setShowCategories(true)
      toast('請先新增至少一個商品分類', 'error')
      return
    }
    setSelectedId(null)
    setForm({ ...EMPTY_FORM, categoryId: categories[0].id })
    setMode('new')
  }

  const payload = () => {
    const base = {
      name: form.name,
      sku: form.sku,
      categoryId: form.categoryId,
      price: form.price === '' ? undefined : Number(form.price),
      msrp: form.msrp === '' ? null : Number(form.msrp),
      description: form.description,
      sourceType: form.sourceType,
    }
    if (form.sourceType === 'OWN') return base
    const flags = Object.fromEntries((Object.keys(FLAG_LABELS) as FlagKey[]).map((k) => [k, form[k]]))
    return {
      ...base,
      ...flags,
      supplierId: form.supplierId || null,
      externalProductId: form.externalProductId,
      externalVariantId: form.externalVariantId,
      externalUrl: form.externalUrl,
      supplierCost: form.supplierCost === '' ? null : Number(form.supplierCost),
      commissionRateOverride: percentToBp(form.commissionPercent),
      estimatedShipDays: form.estimatedShipDays === '' ? null : Number(form.estimatedShipDays),
    }
  }

  const save = () =>
    run(async () => {
      if (mode === 'new') {
        const p = await api<Product>('/api/admin/products', { method: 'POST', body: JSON.stringify({ ...payload(), initialStock: form.initialStock === '' ? 0 : Number(form.initialStock) }) })
        toast('商品已新增（目前為草稿，按「上架」後前台才看得到）', 'success')
        await loadProducts()
        await loadCategories()
        setSelectedId(p.id)
      } else if (selected) {
        await api(`/api/admin/products?id=${selected.id}`, { method: 'PATCH', body: JSON.stringify(payload()) })
        toast('商品已儲存', 'success')
        await loadProducts()
        await loadCategories()
      }
      setMode('view')
    })

  const togglePublish = () =>
    run(async () => {
      if (!selected) return
      await api(`/api/admin/products?id=${selected.id}`, { method: 'PATCH', body: JSON.stringify({ published: !selected.published }) })
      toast(selected.published ? '商品已下架' : '商品已上架', 'success')
      await loadProducts()
    })

  const remove = () =>
    run(async () => {
      if (!selected || !confirm(`確認刪除「${selected.name}」？`)) return
      await api(`/api/admin/products?id=${selected.id}`, { method: 'DELETE' })
      toast('商品已刪除', 'success')
      setSelectedId(null)
      await loadProducts()
      await loadCategories()
    })

  const uploadCover = (file: File | undefined) =>
    run(async () => {
      if (!file || !selected) return
      const fd = new FormData()
      fd.append('file', file)
      fd.append('productId', selected.id)
      fd.append('isCover', 'true')
      await api('/api/admin/products/upload', { method: 'POST', body: fd })
      toast('封面圖片已更新', 'success')
      await loadProducts()
    })

  return (
    <div className="space-y-4">
      <CategoryPanel open={showCategories} onToggle={() => setShowCategories((v) => !v)} categories={categories} reload={loadCategories} run={run} toast={toast} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        {/* 左側：商品列表 */}
        <div className="space-y-3 lg:col-span-1">
          <div className="space-y-2 rounded-2xl border border-zinc-200 bg-white p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden />
              <input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="搜尋商品名稱或 SKU" className={`${input} pl-9`} />
            </div>
            <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} className={input} aria-label="分類篩選">
              <option value="">全部分類</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className={input} aria-label="狀態篩選">
              <option value="">全部狀態</option>
              <option value="INACTIVE">草稿／已下架</option>
              <option value="ACTIVE">已上架</option>
            </select>
            <button type="button" onClick={startNew} className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700">
              <Plus className="h-4 w-4" aria-hidden />新增商品
            </button>
          </div>

          <div className="max-h-[28rem] space-y-2 overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-3">
            {loading ? (
              <p className="py-4 text-xs text-zinc-500">載入中…</p>
            ) : products.length === 0 ? (
              <p className="py-4 text-xs text-zinc-500">還沒有商品，按「新增商品」開始。</p>
            ) : (
              products.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => {
                    setSelectedId(p.id)
                    setMode('view')
                  }}
                  className={`w-full rounded-lg border p-2 text-left text-xs transition-colors ${selectedId === p.id && mode !== 'new' ? 'border-brand-600 bg-brand-50' : 'border-zinc-200 hover:bg-zinc-50'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{p.name}</span>
                    <span className="flex gap-1">
                      {p.sourceType !== 'OWN' && <Pill tone="violet">{p.sourceType === 'SUPPLIER' ? '供應商' : '導流'}</Pill>}
                      <Pill tone={p.published ? 'green' : 'gray'}>{p.published ? '上架中' : '草稿'}</Pill>
                    </span>
                  </div>
                  <div className="text-zinc-500">
                    {p.sku}・NT${p.price.toLocaleString()}・庫存 {p.inventory?.availableQuantity ?? 0}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* 中間：編輯表單 */}
        <div className="lg:col-span-2">
          {mode === 'new' || (mode === 'edit' && selected) ? (
            <div className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-6">
              <h3 className="font-semibold">{mode === 'new' ? '新增商品' : '編輯商品'}</h3>
              <Field label="商品名稱 *">
                <input value={form.name} onChange={set('name')} className={input} maxLength={100} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="SKU（商品編號）*">
                  <input value={form.sku} onChange={set('sku')} className={input} maxLength={50} />
                </Field>
                <Field label="商品分類 *">
                  <select value={form.categoryId} onChange={set('categoryId')} className={input}>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </Field>
                <Field label="售價（元）*">
                  <input type="number" min={0} step={1} value={form.price} onChange={set('price')} className={input} />
                </Field>
                <Field label="原價（元，選填）">
                  <input type="number" min={0} step={1} value={form.msrp} onChange={set('msrp')} className={input} />
                </Field>
                {mode === 'new' && (
                  <Field label="期初庫存（件）">
                    <input type="number" min={0} step={1} value={form.initialStock} onChange={set('initialStock')} className={input} />
                  </Field>
                )}
              </div>
              <SourceFields form={form} setForm={setForm} suppliers={suppliers} />
              <Field label="商品描述">
                <textarea value={form.description} onChange={set('description')} rows={4} maxLength={2000} className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm" />
              </Field>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setMode('view')} className="rounded-lg border border-zinc-300 px-4 py-2 text-sm hover:bg-zinc-50">
                  取消
                </button>
                <button type="button" disabled={busy} onClick={save} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
                  {mode === 'new' ? '新增' : '儲存'}
                </button>
              </div>
            </div>
          ) : selected ? (
            <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold">{selected.name}</h3>
                  <p className="text-xs text-zinc-500">
                    {selected.code}・SKU {selected.sku}・{categories.find((c) => c.id === selected.categoryId)?.name ?? '—'}
                  </p>
                </div>
                <Pill tone={selected.published ? 'green' : 'gray'}>{selected.published ? '上架中' : '草稿／已下架'}</Pill>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Info label="售價" value={`NT$${selected.price.toLocaleString()}`} />
                <Info label="原價" value={selected.msrp != null ? `NT$${selected.msrp.toLocaleString()}` : '—'} />
                <Info label="可用庫存" value={`${selected.inventory?.availableQuantity ?? 0} 件`} />
              </div>
              {selected.sourceType !== 'OWN' && (
                <div className="rounded-lg bg-zinc-50 p-3 text-xs text-zinc-700">
                  <p className="font-semibold">{PRODUCT_SOURCE[selected.sourceType]}</p>
                  <p>
                    {selected.supplierId ? `供應商：${suppliers.find((s) => s.id === selected.supplierId)?.name ?? '（已停用）'}・` : ''}
                    外部編號 {selected.externalProductId || '—'}・成本 {selected.supplierCost != null ? `NT$${selected.supplierCost.toLocaleString()}` : '—'}
                    {selected.supplierCost != null && `・售價 − 成本 NT$${(selected.price - selected.supplierCost).toLocaleString()}`}
                  </p>
                  <p className="mt-1 text-amber-700">供應商／聯盟商品目前只能建檔，還不能上架（前台顯示與自動傳單給供應商尚未完成）。</p>
                </div>
              )}
              {selected.description && <p className="whitespace-pre-wrap text-zinc-700">{selected.description}</p>}
              <p className="text-xs text-zinc-500">庫存數量請到「預約與訂單 → 商品進貨管理／庫存異動紀錄」管理。</p>
              <div className="flex flex-wrap gap-2 pt-2">
                <button type="button" disabled={busy} onClick={togglePublish} className={`rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50 ${selected.published ? 'border border-zinc-300 hover:bg-zinc-50' : 'bg-brand-600 text-white hover:bg-brand-700'}`}>
                  {selected.published ? '下架' : '上架'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForm(formOf(selected))
                    setMode('edit')
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-4 py-2 text-sm hover:bg-zinc-50"
                >
                  <Pencil className="h-4 w-4" aria-hidden />編輯
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-300 px-4 py-2 text-sm hover:bg-zinc-50">
                  <ImagePlus className="h-4 w-4" aria-hidden />上傳封面圖
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => void uploadCover(e.target.files?.[0])} />
                </label>
                <button type="button" disabled={busy} onClick={remove} className="ml-auto rounded-lg border border-red-300 p-2 text-red-600 hover:bg-red-50 disabled:opacity-50" aria-label="刪除商品">
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500">從左側選擇商品，或按「新增商品」。</div>
          )}
        </div>

        {/* 右側：前台預覽 */}
        <div className="lg:col-span-1">
          <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6">
            <h3 className="font-semibold">前台預覽</h3>
            {selected && mode !== 'new' ? (
              <div className="space-y-3 text-sm">
                <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-zinc-100">
                  {cover ? <img src={cover.url} alt={selected.name} className="h-full w-full object-cover" /> : <Upload className="h-8 w-8 text-zinc-400" aria-hidden />}
                </div>
                <div>
                  <p className="font-medium">{selected.name}</p>
                  <p className="text-xs text-zinc-500">
                    NT${selected.price.toLocaleString()}
                    {selected.msrp != null && selected.msrp > selected.price && <span className="ml-2 line-through">NT${selected.msrp.toLocaleString()}</span>}
                  </p>
                </div>
                {!selected.published && <p className="text-xs text-amber-700">尚未上架，前台看不到這個商品。</p>}
              </div>
            ) : (
              <p className="py-8 text-center text-sm text-zinc-500">請選擇商品</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-zinc-600">{label}</span>
      {children}
    </label>
  )
}

function SourceFields({ form, setForm, suppliers }: { form: Form; setForm: (f: Form) => void; suppliers: SupplierOption[] }) {
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value })
  const external = form.sourceType !== 'OWN'
  return (
    <div className="space-y-3 rounded-xl border border-zinc-200 p-3">
      <Field label="商品來源">
        <select
          value={form.sourceType}
          onChange={(e) => {
            const sourceType = e.target.value as Form['sourceType']
            // 第一次改成外部來源時，預設在前台標示第三方出貨與供應商名稱
            const defaults = form.sourceType === 'OWN' && sourceType !== 'OWN' ? { showThirdPartyShippingLabel: true, showSupplierName: true } : {}
            setForm({ ...form, sourceType, ...defaults })
          }}
          className={input}
        >
          {Object.entries(PRODUCT_SOURCE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </Field>
      {external && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label={form.sourceType === 'SUPPLIER' ? '供應商 *' : '供應商（選填）'}>
              <select value={form.supplierId} onChange={set('supplierId')} className={input}>
                <option value="">— 請選擇 —</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}（{SUPPLIER_STATUS[s.status]?.label ?? s.status}）</option>)}
              </select>
            </Field>
            <Field label="外部商品編號">
              <input value={form.externalProductId} onChange={set('externalProductId')} className={input} maxLength={100} />
            </Field>
            <Field label="外部規格編號">
              <input value={form.externalVariantId} onChange={set('externalVariantId')} className={input} maxLength={100} />
            </Field>
            <Field label={form.sourceType === 'AFFILIATE' ? '導流連結 *' : '供應商商品連結'}>
              <input value={form.externalUrl} onChange={set('externalUrl')} className={input} placeholder="https://" />
            </Field>
            <Field label="供應商成本價（元）">
              <input type="number" min={0} step={1} value={form.supplierCost} onChange={set('supplierCost')} className={input} />
            </Field>
            <Field label="佣金比例（%，留空用供應商預設）">
              <input type="number" min={0} max={100} step={0.01} value={form.commissionPercent} onChange={set('commissionPercent')} className={input} />
            </Field>
            <Field label="預計出貨天數">
              <input type="number" min={0} max={365} step={1} value={form.estimatedShipDays} onChange={set('estimatedShipDays')} className={input} />
            </Field>
          </div>
          {suppliers.length === 0 && <p className="text-xs text-amber-700">尚未建立供應商，請先到「系統設定 → 供應商管理」新增。</p>}
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {(Object.keys(FLAG_LABELS) as FlagKey[]).map((k) => (
              <label key={k} className="flex items-center gap-2 text-xs text-zinc-700">
                <input type="checkbox" checked={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.checked })} />
                {FLAG_LABELS[k]}
              </label>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="font-medium">{value}</p>
    </div>
  )
}

function CategoryPanel({
  open,
  onToggle,
  categories,
  reload,
  run,
  toast,
}: {
  open: boolean
  onToggle: () => void
  categories: CategoryRow[]
  reload: () => Promise<void>
  run: (fn: () => Promise<void>) => Promise<void>
  toast: (msg: string, tone?: 'success' | 'error') => void
}) {
  const [name, setName] = React.useState('')
  const [editId, setEditId] = React.useState<string | null>(null)
  const [editName, setEditName] = React.useState('')

  const add = () =>
    run(async () => {
      await api('/api/admin/product-categories', { method: 'POST', body: JSON.stringify({ name }) })
      setName('')
      toast('分類已新增', 'success')
      await reload()
    })

  const rename = (id: string) =>
    run(async () => {
      await api(`/api/admin/product-categories?id=${id}`, { method: 'PATCH', body: JSON.stringify({ name: editName }) })
      setEditId(null)
      toast('分類已更名', 'success')
      await reload()
    })

  const remove = (c: CategoryRow) =>
    run(async () => {
      if (!confirm(`確認刪除分類「${c.name}」？`)) return
      await api(`/api/admin/product-categories?id=${c.id}`, { method: 'DELETE' })
      toast('分類已刪除', 'success')
      await reload()
    })

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold">
        <Tags className="h-4 w-4" aria-hidden />
        商品分類（{categories.length}）
        <span className="ml-auto text-xs font-normal text-zinc-500">{open ? '收合' : '管理分類'}</span>
      </button>
      {open && (
        <div className="space-y-3 border-t border-zinc-100 px-4 py-3">
          {categories.length === 0 && <p className="text-xs text-amber-700">新增商品前，請先建立至少一個分類（例如：球拍、球、配件）。</p>}
          <ul className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <li key={c.id} className="flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 py-1 pl-3 pr-1 text-sm">
                {editId === c.id ? (
                  <>
                    <input value={editName} onChange={(e) => setEditName(e.target.value)} className="h-7 w-28 rounded border border-zinc-300 px-2 text-sm" maxLength={30} autoFocus />
                    <button type="button" onClick={() => void rename(c.id)} className="rounded-full p-1 text-green-700 hover:bg-green-50" aria-label="確認更名">
                      <Check className="h-4 w-4" aria-hidden />
                    </button>
                    <button type="button" onClick={() => setEditId(null)} className="rounded-full p-1 text-zinc-500 hover:bg-zinc-100" aria-label="取消">
                      <X className="h-4 w-4" aria-hidden />
                    </button>
                  </>
                ) : (
                  <>
                    <span>{c.name}</span>
                    <span className="text-xs text-zinc-500">{c._count.products}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditId(c.id)
                        setEditName(c.name)
                      }}
                      className="rounded-full p-1 text-zinc-500 hover:bg-zinc-100"
                      aria-label={`更名 ${c.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden />
                    </button>
                    <button type="button" onClick={() => void remove(c)} className="rounded-full p-1 text-red-600 hover:bg-red-50" aria-label={`刪除 ${c.name}`}>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && name.trim() && void add()} placeholder="新分類名稱" className={`${input} max-w-xs`} maxLength={30} />
            <button type="button" disabled={!name.trim()} onClick={() => void add()} className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
              <Plus className="h-4 w-4" aria-hidden />新增分類
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
