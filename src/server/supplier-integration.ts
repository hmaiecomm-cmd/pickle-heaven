import 'server-only'
import type { Prisma, Supplier } from '@prisma/client'
import { prisma } from '@/lib/db'
import { getSecret } from '@/lib/supplier-encryption'

/**
 * Supplier Integration Service — 所有對供應商 API 的呼叫都經過這裡，頁面與 API route 不直接 fetch 供應商。
 *
 * 通用 REST 介面約定（供應商需提供，或由我方轉接層提供）：
 *   GET  {apiBaseUrl}/products?limit=&cursor=   → 商品陣列，或 { products | data | items: [...], nextCursor? }
 *   認證：API_KEY → Authorization: Bearer <apiKey>（另附 X-API-Key）；OAUTH2 → Authorization: Bearer <oauthToken>
 *   版本：有設定 apiVersion 時附 X-API-Version
 */

export type SupplierEnv = 'TEST' | 'PRODUCTION'
export type ErrorCategory = 'NETWORK' | 'AUTH' | 'VALIDATION' | 'RATE_LIMIT' | 'SUPPLIER' | 'UNKNOWN'

export class SupplierIntegrationError extends Error {
  constructor(message: string, readonly category: ErrorCategory = 'UNKNOWN', readonly httpStatus: number | null = null) {
    super(message)
  }
}

const TIMEOUT_MS = Number(process.env.SUPPLIER_API_TIMEOUT_MS ?? 15_000)
const MAX_ATTEMPTS = 3
const BACKOFF_BASE_MS = Number(process.env.SUPPLIER_API_BACKOFF_MS ?? 500)
/** 連續失敗幾次後，已授權的供應商自動標成 API 異常 */
const API_ERROR_THRESHOLD = 3
const MAX_SYNC_PAGES = 50

const RETRYABLE: ErrorCategory[] = ['NETWORK', 'RATE_LIMIT', 'SUPPLIER']

function categorize(status: number): ErrorCategory {
  if (status === 401 || status === 403) return 'AUTH'
  if (status === 429) return 'RATE_LIMIT'
  if (status >= 500) return 'SUPPLIER'
  return 'VALIDATION'
}

const CATEGORY_LABEL: Record<ErrorCategory, string> = {
  NETWORK: '連線失敗或逾時',
  AUTH: '認證失敗（請檢查 API Key／Token）',
  VALIDATION: '請求或回應格式不符',
  RATE_LIMIT: '供應商限制呼叫頻率',
  SUPPLIER: '供應商伺服器錯誤',
  UNKNOWN: '未知錯誤',
}

function authHeaders(s: Supplier): Record<string, string> {
  const h: Record<string, string> = { Accept: 'application/json', 'User-Agent': 'PickleHeaven-SupplierIntegration/1.0' }
  if (s.apiVersion) h['X-API-Version'] = s.apiVersion
  if (s.apiAuthType === 'API_KEY') {
    if (!s.apiKeyEncrypted) throw new SupplierIntegrationError('尚未設定 API Key', 'AUTH')
    const key = getSecret(s.apiKeyEncrypted)
    h.Authorization = `Bearer ${key}`
    h['X-API-Key'] = key
  } else if (s.apiAuthType === 'OAUTH2') {
    if (!s.oauthTokenEncrypted) throw new SupplierIntegrationError('尚未設定 OAuth Token', 'AUTH')
    h.Authorization = `Bearer ${getSecret(s.oauthTokenEncrypted)}`
  }
  return h
}

function endpoint(s: Supplier, path: string, query?: Record<string, string | undefined>): string {
  if (!s.apiBaseUrl) throw new SupplierIntegrationError('尚未設定 API Base URL', 'VALIDATION')
  const url = new URL(s.apiBaseUrl.replace(/\/+$/, '') + path)
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) url.searchParams.set(k, v)
  return url.toString()
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

interface CallResult {
  status: number
  body: unknown
}

/** 單次 HTTP 呼叫：逾時中斷、依狀態碼分類錯誤 */
async function httpCall(s: Supplier, method: string, url: string, body?: unknown, idempotencyKey?: string): Promise<CallResult> {
  const headers = authHeaders(s)
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey
  let res: Response
  try {
    res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' })
  } catch (e) {
    const timeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
    throw new SupplierIntegrationError(timeout ? `呼叫逾時（超過 ${TIMEOUT_MS / 1000} 秒）` : `無法連線：${e instanceof Error ? e.message : String(e)}`, 'NETWORK')
  }
  const text = await res.text()
  let parsed: unknown = text
  try {
    parsed = text ? JSON.parse(text) : null
  } catch {
    /* 非 JSON 回應保留原文 */
  }
  if (!res.ok) {
    const cat = categorize(res.status)
    const detail = typeof parsed === 'object' && parsed && 'error' in parsed ? String((parsed as { error: unknown }).error) : ''
    throw new SupplierIntegrationError(`${CATEGORY_LABEL[cat]}（HTTP ${res.status}${detail ? `：${detail.slice(0, 200)}` : ''}）`, cat, res.status)
  }
  return { status: res.status, body: parsed }
}

/** 回應寫進 log 前截短，避免單筆 log 過大 */
function summarize(body: unknown): Prisma.InputJsonValue {
  const s = JSON.stringify(body ?? null)
  return s.length <= 4000 ? (JSON.parse(s) as Prisma.InputJsonValue) : { truncated: true, preview: s.slice(0, 4000) }
}

interface ExecOptions {
  env: SupplierEnv
  action: string
  method: string
  url: (s: Supplier) => string
  body?: unknown
  idempotencyKey?: string
}

/**
 * 呼叫供應商並負責：重試＋指數退避（僅網路／429／5xx）、寫一筆 SupplierApiLog、更新供應商連線狀態。
 * 請求內容只記方法、網址與 body，不記認證標頭。
 */
async function execute(supplierId: string, opts: ExecOptions): Promise<CallResult> {
  const s = await prisma.supplier.findUnique({ where: { id: supplierId } })
  if (!s) throw new SupplierIntegrationError('供應商不存在', 'VALIDATION')

  const started = Date.now()
  let attempts = 0
  let result: CallResult | null = null
  let error: SupplierIntegrationError | null = null
  let url = ''
  try {
    url = opts.url(s)
    for (attempts = 1; attempts <= MAX_ATTEMPTS; attempts++) {
      try {
        result = await httpCall(s, opts.method, url, opts.body, opts.idempotencyKey)
        error = null
        break
      } catch (e) {
        error = e instanceof SupplierIntegrationError ? e : new SupplierIntegrationError(String(e))
        if (!RETRYABLE.includes(error.category) || attempts === MAX_ATTEMPTS) break
        await sleep(BACKOFF_BASE_MS * 2 ** (attempts - 1))
      }
    }
  } catch (e) {
    error = e instanceof SupplierIntegrationError ? e : new SupplierIntegrationError(e instanceof Error ? e.message : String(e))
  }

  const now = new Date()
  const httpStatus = result?.status ?? error?.httpStatus ?? null
  await prisma.supplierApiLog.create({
    data: {
      supplierId,
      action: opts.action,
      environment: opts.env,
      requestPayload: { method: opts.method, url, attempts, ...(opts.body !== undefined ? { body: summarize(opts.body) } : {}) },
      responsePayload: result ? summarize(result.body) : error ? { category: error.category } : undefined,
      httpStatus,
      success: !error,
      errorMessage: error?.message ?? null,
      durationMs: Date.now() - started,
      idempotencyKey: opts.idempotencyKey ?? null,
    },
  })

  if (error) {
    const failureCount = s.failureCount + 1
    await prisma.supplier.update({
      where: { id: supplierId },
      data: {
        lastConnectionAt: now,
        lastHttpStatus: httpStatus,
        lastErrorMessage: error.message,
        failureCount,
        ...(s.status === 'AUTHORIZED' && failureCount >= API_ERROR_THRESHOLD ? { status: 'API_ERROR' as const } : {}),
      },
    })
    throw error
  }

  await prisma.supplier.update({
    where: { id: supplierId },
    data: {
      lastConnectionAt: now,
      lastSuccessAt: now,
      lastHttpStatus: httpStatus,
      lastErrorMessage: null,
      failureCount: 0,
      ...(s.status === 'API_ERROR' ? { status: 'AUTHORIZED' as const } : {}),
    },
  })
  return result!
}

async function loadForCall(supplierId: string, env: SupplierEnv, needsAuthorized: boolean): Promise<Supplier> {
  const s = await prisma.supplier.findUnique({ where: { id: supplierId } })
  if (!s) throw new SupplierIntegrationError('供應商不存在', 'VALIDATION')
  if (s.integrationMode !== 'API') {
    throw new SupplierIntegrationError('此供應商沒有 API 串接（導流或人工模式），不能自動呼叫；請改用導流連結或由後台人工處理', 'VALIDATION')
  }
  if (s.status === 'TERMINATED' || s.status === 'SUSPENDED') throw new SupplierIntegrationError('供應商已停用或合作結束', 'VALIDATION')
  if (env === 'PRODUCTION' && needsAuthorized && s.status !== 'AUTHORIZED' && s.status !== 'API_ERROR') {
    throw new SupplierIntegrationError('正式環境只能對「已授權」的供應商呼叫', 'VALIDATION')
  }
  return s
}

/* ─────────────────────────── 連線測試 ─────────────────────────── */

/** 以取一筆商品測試連線與認證（比 HEAD 根網址更能確認金鑰有效） */
export async function testConnection(supplierId: string, env: SupplierEnv = 'TEST') {
  await loadForCall(supplierId, env, false)
  const r = await execute(supplierId, { env, action: 'testConnection', method: 'GET', url: (s) => endpoint(s, '/products', { limit: '1' }) })
  return { httpStatus: r.status }
}

/* ─────────────────────────── 商品同步 ─────────────────────────── */

export interface NormalizedSupplierProduct {
  externalProductId: string
  externalVariantId: string | null
  name: string
  description: string | null
  images: string[]
  specifications: Prisma.InputJsonValue | null
  brand: string | null
  barcode: string | null
  supplierCost: number | null
  supplierStock: number | null
  supplierListed: boolean
  raw: Prisma.InputJsonValue
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null)
const int = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null
}

/** 把供應商的商品物件轉成內部格式；缺商品編號或名稱回傳錯誤原因 */
export function normalizeSupplierProduct(item: unknown): NormalizedSupplierProduct | string {
  if (!item || typeof item !== 'object') return '不是物件'
  const o = item as Record<string, unknown>
  const externalProductId = str(o.externalProductId ?? o.productId ?? o.id)
  const name = str(o.name ?? o.title)
  if (!externalProductId) return '缺少商品編號（id）'
  if (!name) return `商品 ${externalProductId} 缺少名稱`
  const rawImages = Array.isArray(o.images) ? o.images : []
  const images = rawImages.map((i) => (typeof i === 'string' ? i : i && typeof i === 'object' ? str((i as Record<string, unknown>).url) : null)).filter((u): u is string => !!u && /^https?:\/\//.test(u))
  const listedRaw = o.listed ?? o.active ?? o.status
  const supplierListed = typeof listedRaw === 'boolean' ? listedRaw : typeof listedRaw === 'string' ? !/^(inactive|delisted|disabled|off|false)$/i.test(listedRaw) : true
  return {
    externalProductId,
    externalVariantId: str(o.externalVariantId ?? o.variantId),
    name: name.slice(0, 100),
    description: str(o.description)?.slice(0, 2000) ?? null,
    images,
    specifications: o.specifications && typeof o.specifications === 'object' ? (o.specifications as Prisma.InputJsonValue) : null,
    brand: str(o.brand),
    barcode: str(o.barcode ?? o.sku),
    supplierCost: int(o.cost ?? o.supplierCost ?? o.price),
    supplierStock: int(o.stock ?? o.quantity ?? o.inventory),
    supplierListed,
    raw: JSON.parse(JSON.stringify(o)) as Prisma.InputJsonValue,
  }
}

function extractList(body: unknown): { items: unknown[]; nextCursor: string | null } {
  if (Array.isArray(body)) return { items: body, nextCursor: null }
  if (body && typeof body === 'object') {
    const o = body as Record<string, unknown>
    const items = [o.products, o.data, o.items].find(Array.isArray) as unknown[] | undefined
    if (items) return { items, nextCursor: str(o.nextCursor ?? o.next_cursor) }
  }
  throw new SupplierIntegrationError('商品清單格式不符：應為陣列，或含 products／data／items 陣列的物件', 'VALIDATION')
}

export interface SyncProductsResult {
  fetched: number
  created: number
  updated: number
  markedDeleted: number
  failed: Array<{ index: number; reason: string }>
}

/**
 * 從供應商取回商品放進「導入審核佇列」（SupplierProductImport）。不會建立或修改前台商品——
 * 一律等後台審核通過才建立 Product。這次沒回傳、先前存在的商品標成「供應商已刪除」。
 */
export async function syncProducts(supplierId: string, env: SupplierEnv = 'TEST'): Promise<SyncProductsResult> {
  await loadForCall(supplierId, env, true)
  const items: unknown[] = []
  let cursor: string | null = null
  for (let page = 0; page < MAX_SYNC_PAGES; page++) {
    const r = await execute(supplierId, { env, action: 'syncProducts', method: 'GET', url: (s) => endpoint(s, '/products', { cursor: cursor ?? undefined }) })
    const { items: batch, nextCursor } = extractList(r.body)
    items.push(...batch)
    if (!nextCursor || nextCursor === cursor) break
    cursor = nextCursor
  }

  const result: SyncProductsResult = { fetched: items.length, created: 0, updated: 0, markedDeleted: 0, failed: [] }
  const seen = new Set<string>()
  for (const [index, item] of items.entries()) {
    const p = normalizeSupplierProduct(item)
    if (typeof p === 'string') {
      result.failed.push({ index, reason: p })
      continue
    }
    seen.add(`${p.externalProductId}\u0000${p.externalVariantId ?? ''}`)
    const snapshot = {
      name: p.name,
      description: p.description,
      images: p.images,
      specifications: p.specifications ?? undefined,
      brand: p.brand,
      barcode: p.barcode,
      supplierCost: p.supplierCost,
      supplierStock: p.supplierStock,
      supplierListed: p.supplierListed,
      rawData: p.raw,
      syncError: null,
    }
    // SQLite 的唯一索引把 NULL 視為不同值，externalVariantId 為空時不能用 upsert
    const existing = await prisma.supplierProductImport.findFirst({
      where: { supplierId, externalProductId: p.externalProductId, externalVariantId: p.externalVariantId },
      select: { id: true, status: true },
    })
    if (existing) {
      const revive = existing.status === 'SUPPLIER_DELETED' || existing.status === 'SYNC_ERROR'
      await prisma.supplierProductImport.update({ where: { id: existing.id }, data: { ...snapshot, ...(revive ? { status: 'PENDING_REVIEW' as const } : {}) } })
      result.updated++
    } else {
      await prisma.supplierProductImport.create({ data: { supplierId, externalProductId: p.externalProductId, externalVariantId: p.externalVariantId, ...snapshot } })
      result.created++
    }
  }

  const stale = await prisma.supplierProductImport.findMany({ where: { supplierId, status: { not: 'SUPPLIER_DELETED' } }, select: { id: true, externalProductId: true, externalVariantId: true } })
  const goneIds = stale.filter((r) => !seen.has(`${r.externalProductId}\u0000${r.externalVariantId ?? ''}`)).map((r) => r.id)
  if (goneIds.length) {
    await prisma.supplierProductImport.updateMany({ where: { id: { in: goneIds } }, data: { status: 'SUPPLIER_DELETED' } })
    result.markedDeleted = goneIds.length
  }
  await prisma.supplier.update({ where: { id: supplierId }, data: { lastSyncAt: new Date() } })
  return result
}

/* ──────────────── 後續階段才實作；先固定簽名，避免各頁自行呼叫供應商 ──────────────── */

function notYet(feature: string, phase: string): never {
  throw new SupplierIntegrationError(`${feature}尚未開放（${phase}）`, 'VALIDATION')
}

/** 正式環境建單時用的冪等鍵：同一平台訂單 × 供應商只會有一個 */
export function supplierOrderIdempotencyKey(platformOrderId: string, supplierId: string) {
  return `so:${platformOrderId}:${supplierId}`
}

export async function syncInventory(_supplierId: string, _env: SupplierEnv = 'TEST'): Promise<never> {
  notYet('庫存同步', '第二階段')
}
export async function syncPrices(_supplierId: string, _env: SupplierEnv = 'TEST'): Promise<never> {
  notYet('價格同步', '第二階段')
}
export async function createSupplierOrder(_supplierOrderId: string, _env: SupplierEnv = 'TEST'): Promise<never> {
  notYet('建立供應商訂單', '第三階段')
}
export async function getSupplierOrder(_supplierOrderId: string, _env: SupplierEnv = 'TEST'): Promise<never> {
  notYet('查詢供應商訂單', '第三階段')
}
export async function cancelSupplierOrder(_supplierOrderId: string, _reason: string, _env: SupplierEnv = 'TEST'): Promise<never> {
  notYet('取消供應商訂單', '第三階段')
}
export async function getShipmentStatus(_supplierOrderId: string, _env: SupplierEnv = 'TEST'): Promise<never> {
  notYet('物流狀態查詢', '第三階段')
}
export async function getTrackingNumber(_supplierOrderId: string, _env: SupplierEnv = 'TEST'): Promise<never> {
  notYet('物流編號查詢', '第三階段')
}
export async function requestRefund(_supplierOrderId: string, _reason: string, _env: SupplierEnv = 'TEST'): Promise<never> {
  notYet('退款申請', '第四階段')
}
export async function handleSupplierWebhook(_supplierId: string, _rawBody: string, _signature: string | null): Promise<never> {
  notYet('Webhook 處理', '第四階段')
}
