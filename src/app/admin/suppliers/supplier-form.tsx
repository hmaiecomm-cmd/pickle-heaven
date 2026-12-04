'use client'

import * as React from 'react'
import { AUTH_TYPE, INTEGRATION_MODE, SETTLEMENT_CYCLE, bpToPercent, percentToBp } from '@/lib/supplier-labels'
import { PRICING_MODE_LABEL, describeRule, estimateCost, suggestSalePrice } from '@/lib/supplier-pricing'

export interface SupplierDTO {
  id: string
  code: string
  name: string
  companyName: string | null
  taxId: string | null
  website: string | null
  contactName: string | null
  contactPhone: string | null
  email: string | null
  address: string | null
  apiBaseUrl: string | null
  apiAuthType: string
  apiVersion: string | null
  webhookUrl: string | null
  status: string
  integrationMode: string
  cooperationStartDate: string | null
  cooperationEndDate: string | null
  settlementCycle: string
  returnPolicy: string | null
  refundPolicy: string | null
  defaultLeadDays: number
  shippingMethods: string[] | null
  afterSalesResponsibility: string | null
  commissionType: string
  commissionRate: number
  pricingMode: string
  pricingValue: number
  priceRoundTo: number
  defaultCostRate: number | null
  lastConnectionAt: string | null
  lastSyncAt: string | null
  lastSuccessAt: string | null
  lastHttpStatus: number | null
  lastErrorMessage: string | null
  failureCount: number
  remark: string | null
  active: boolean
  createdAt: string
  secrets: Record<SecretName, string | null>
}

type SecretName = 'apiKey' | 'apiSecret' | 'oauthToken' | 'oauthRefreshToken' | 'webhookSecret'

const SECRET_LABEL: Record<SecretName, string> = {
  apiKey: 'API Key',
  apiSecret: 'API Secret',
  oauthToken: 'OAuth Access Token',
  oauthRefreshToken: 'OAuth Refresh Token',
  webhookSecret: 'Webhook 簽章密鑰',
}

export const inputCls = 'h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm'

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init?.body ? { ...init, headers: { 'Content-Type': 'application/json' } } : init)
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || `操作失敗（${res.status}）`)
  return body as T
}

const day = (v: string | null) => (v ? v.slice(0, 10) : '')

function initialValues(s?: SupplierDTO) {
  return {
    name: s?.name ?? '',
    companyName: s?.companyName ?? '',
    taxId: s?.taxId ?? '',
    contactName: s?.contactName ?? '',
    contactPhone: s?.contactPhone ?? '',
    email: s?.email ?? '',
    address: s?.address ?? '',
    website: s?.website ?? '',
    integrationMode: s?.integrationMode ?? 'API',
    apiBaseUrl: s?.apiBaseUrl ?? '',
    apiAuthType: s?.apiAuthType ?? 'API_KEY',
    apiVersion: s?.apiVersion ?? '',
    webhookUrl: s?.webhookUrl ?? '',
    cooperationStartDate: day(s?.cooperationStartDate ?? null),
    cooperationEndDate: day(s?.cooperationEndDate ?? null),
    settlementCycle: s?.settlementCycle ?? 'MONTHLY',
    defaultLeadDays: String(s?.defaultLeadDays ?? 7),
    shippingMethods: (s?.shippingMethods ?? []).join('、'),
    returnPolicy: s?.returnPolicy ?? '',
    refundPolicy: s?.refundPolicy ?? '',
    afterSalesResponsibility: s?.afterSalesResponsibility ?? '',
    commissionType: s?.commissionType ?? 'PERCENTAGE',
    commissionRate: s ? (s.commissionType === 'PERCENTAGE' ? bpToPercent(s.commissionRate) : String(s.commissionRate)) : '',
    remark: s?.remark ?? '',
    pricingMode: s?.pricingMode ?? 'SUPPLIER_PRICE',
    pricingValue: s ? bpToPercent(s.pricingValue) : '0',
    priceRoundTo: String(s?.priceRoundTo ?? 10),
    defaultCostRate: s?.defaultCostRate != null ? bpToPercent(s.defaultCostRate) : '',
  }
}


export function SupplierForm({ supplier, onSaved, onCancel }: { supplier?: SupplierDTO; onSaved: (s: SupplierDTO) => void; onCancel?: () => void }) {
  const [v, setV] = React.useState(() => initialValues(supplier))
  const [secrets, setSecrets] = React.useState<Partial<Record<SecretName, string | null>>>({})
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value })

  const secretNames: SecretName[] =
    v.integrationMode !== 'API' ? [] : [...(v.apiAuthType === 'API_KEY' ? (['apiKey', 'apiSecret'] as const) : v.apiAuthType === 'OAUTH2' ? (['oauthToken', 'oauthRefreshToken'] as const) : []), 'webhookSecret']

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      const rate = v.commissionType === 'PERCENTAGE' ? percentToBp(v.commissionRate) : v.commissionRate.trim() === '' ? null : Number(v.commissionRate)
      const body = {
        ...v,
        defaultLeadDays: v.defaultLeadDays === '' ? null : Number(v.defaultLeadDays),
        commissionRate: rate,
        pricingValue: percentToBp(v.pricingValue) ?? 0,
        priceRoundTo: v.priceRoundTo === '' ? null : Number(v.priceRoundTo),
        defaultCostRate: percentToBp(v.defaultCostRate),
        secrets,
      }
      const saved = supplier
        ? await api<SupplierDTO>(`/api/admin/suppliers/${supplier.id}`, { method: 'PATCH', body: JSON.stringify(body) })
        : await api<SupplierDTO>('/api/admin/suppliers', { method: 'POST', body: JSON.stringify(body) })
      setSecrets({})
      onSaved(saved)
    } catch (e) {
      setError(e instanceof Error ? e.message : '儲存失敗')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <Section title="基本資料">
        <Field label="供應商名稱 *"><input value={v.name} onChange={set('name')} className={inputCls} maxLength={60} /></Field>
        <Field label="公司名稱"><input value={v.companyName} onChange={set('companyName')} className={inputCls} maxLength={100} /></Field>
        <Field label="統一編號"><input value={v.taxId} onChange={set('taxId')} className={inputCls} maxLength={8} inputMode="numeric" /></Field>
        <Field label="官網網址"><input value={v.website} onChange={set('website')} className={inputCls} placeholder="https://" /></Field>
        <Field label="聯絡人"><input value={v.contactName} onChange={set('contactName')} className={inputCls} /></Field>
        <Field label="聯絡電話"><input value={v.contactPhone} onChange={set('contactPhone')} className={inputCls} /></Field>
        <Field label="Email"><input type="email" value={v.email} onChange={set('email')} className={inputCls} /></Field>
        <Field label="公司地址"><input value={v.address} onChange={set('address')} className={inputCls} /></Field>
      </Section>

      <Section title="串接方式">
        <Field label="串接模式">
          <select value={v.integrationMode} onChange={set('integrationMode')} className={inputCls}>
            {Object.entries(INTEGRATION_MODE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
        {v.integrationMode === 'API' ? (
          <>
            <Field label="API Base URL"><input value={v.apiBaseUrl} onChange={set('apiBaseUrl')} className={inputCls} placeholder="https://api.supplier.com/v1" /></Field>
            <Field label="API 認證方式">
              <select value={v.apiAuthType} onChange={set('apiAuthType')} className={inputCls}>
                {Object.entries(AUTH_TYPE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </Field>
            <Field label="API 版本"><input value={v.apiVersion} onChange={set('apiVersion')} className={inputCls} placeholder="例如 v1" /></Field>
            <Field label="Webhook URL（供應商回傳到平台的網址）"><input value={v.webhookUrl} onChange={set('webhookUrl')} className={inputCls} placeholder="https://" /></Field>
          </>
        ) : (
          <p className="text-xs text-zinc-500 sm:col-span-2">沒有 API 的供應商不會自動代下單：商品只能以導流連結呈現，或由後台人工向供應商下單。</p>
        )}
      </Section>

      {secretNames.length > 0 && (
        <Section title="金鑰（加密儲存，畫面只顯示末四碼）">
          {secretNames.map((n) => {
            const current = supplier?.secrets[n] ?? null
            const cleared = secrets[n] === null
            return (
              <Field key={n} label={`${SECRET_LABEL[n]}${current ? `（目前：${current}）` : '（未設定）'}`}>
                <div className="flex gap-2">
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={typeof secrets[n] === 'string' ? (secrets[n] as string) : ''}
                    disabled={cleared}
                    onChange={(e) => setSecrets({ ...secrets, [n]: e.target.value })}
                    placeholder={current ? '輸入新值以更換；留空則不變' : '貼上金鑰'}
                    className={inputCls}
                  />
                  {current && (
                    <button type="button" onClick={() => setSecrets({ ...secrets, [n]: cleared ? undefined : null })} className={`shrink-0 rounded-lg border px-3 text-xs ${cleared ? 'border-red-300 bg-red-50 text-red-700' : 'border-zinc-300 hover:bg-zinc-50'}`}>
                      {cleared ? '取消清除' : '清除'}
                    </button>
                  )}
                </div>
              </Field>
            )
          })}
        </Section>
      )}

      <Section title="合作條件">
        <Field label="合作開始日期"><input type="date" value={v.cooperationStartDate} onChange={set('cooperationStartDate')} className={inputCls} /></Field>
        <Field label="合作結束日期"><input type="date" value={v.cooperationEndDate} onChange={set('cooperationEndDate')} className={inputCls} /></Field>
        <Field label="結算週期">
          <select value={v.settlementCycle} onChange={set('settlementCycle')} className={inputCls}>
            {Object.entries(SETTLEMENT_CYCLE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
        <Field label="出貨時效（天）"><input type="number" min={0} max={365} value={v.defaultLeadDays} onChange={set('defaultLeadDays')} className={inputCls} /></Field>
        <Field label="配送方式（以頓號分隔）"><input value={v.shippingMethods} onChange={set('shippingMethods')} className={inputCls} placeholder="宅配、超商取貨" /></Field>
        <Field label="售後責任歸屬"><input value={v.afterSalesResponsibility} onChange={set('afterSalesResponsibility')} className={inputCls} placeholder="例如：供應商負責瑕疵與退換貨" /></Field>
        <Field label="退貨規則" wide><textarea value={v.returnPolicy} onChange={set('returnPolicy')} rows={2} className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm" /></Field>
        <Field label="退款規則" wide><textarea value={v.refundPolicy} onChange={set('refundPolicy')} rows={2} className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm" /></Field>
      </Section>

      <Section title="平台佣金">
        <Field label="佣金類型">
          <select value={v.commissionType} onChange={set('commissionType')} className={inputCls}>
            <option value="PERCENTAGE">依成交金額百分比</option>
            <option value="FIXED">每件固定金額</option>
          </select>
        </Field>
        <Field label={v.commissionType === 'PERCENTAGE' ? '佣金比例（%）' : '每件佣金（元）'}>
          <input type="number" min={0} step={v.commissionType === 'PERCENTAGE' ? 0.01 : 1} value={v.commissionRate} onChange={set('commissionRate')} className={inputCls} />
        </Field>
        <Field label="備註" wide><textarea value={v.remark} onChange={set('remark')} rows={2} className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm" /></Field>
      </Section>

      <Section title="售價預設規則（審核導入商品時自動帶出建議售價）">
        <Field label="售價規則">
          <select value={v.pricingMode} onChange={set('pricingMode')} className={inputCls}>
            {Object.entries(PRICING_MODE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
        <Field label={v.pricingMode === 'COST_MARKUP' ? '成本加成（%）' : '售價加減（%，負數為打折，例如 -10 為 9 折）'}>
          <input type="number" step={0.01} value={v.pricingValue} onChange={set('pricingValue')} className={inputCls} />
        </Field>
        <Field label="售價進位到（元，1＝不進位）">
          <input type="number" min={1} max={1000} value={v.priceRoundTo} onChange={set('priceRoundTo')} className={inputCls} />
        </Field>
        <Field label="預設成本＝供應商售價的（%，留空＝不推算，審核時手動填）">
          <input type="number" min={0} max={100} step={0.01} value={v.defaultCostRate} onChange={set('defaultCostRate')} className={inputCls} placeholder="例如 70" />
        </Field>
        <PricingExample v={v} />
      </Section>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2">
        {onCancel && <button type="button" onClick={onCancel} className="rounded-lg border border-zinc-300 px-4 py-2 text-sm hover:bg-zinc-50">取消</button>}
        <button type="button" disabled={busy} onClick={() => void save()} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
          {supplier ? '儲存' : '建立供應商'}
        </button>
      </div>
    </div>
  )
}

function PricingExample({ v }: { v: ReturnType<typeof initialValues> }) {
  const rule = {
    pricingMode: v.pricingMode,
    pricingValue: percentToBp(v.pricingValue) ?? 0,
    priceRoundTo: Number(v.priceRoundTo) || 1,
    defaultCostRate: percentToBp(v.defaultCostRate),
  }
  const sample = { suggestedPrice: 7750, supplierCost: null }
  const price = suggestSalePrice(rule, sample)
  const cost = estimateCost(rule, sample)
  return (
    <div className="rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-600 sm:col-span-2">
      <p>{describeRule(rule)}</p>
      <p className="mt-1">
        試算：供應商售價 NT$7,750 → 建議售價 {price != null ? `NT$${price.toLocaleString()}` : '無法計算（缺成本）'}・成本 {cost != null ? `NT$${cost.toLocaleString()}` : '未知'}
        {price != null && cost != null ? `・毛利 NT$${(price - cost).toLocaleString()}` : ''}
      </p>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="rounded-xl border border-zinc-200 p-4">
      <legend className="px-1 text-sm font-semibold">{title}</legend>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{children}</div>
    </fieldset>
  )
}

export function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <label className={`block space-y-1 ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="text-xs font-medium text-zinc-600">{label}</span>
      {children}
    </label>
  )
}
