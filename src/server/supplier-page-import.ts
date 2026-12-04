import 'server-only'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { estimateCost } from '@/lib/supplier-pricing'
import { SupplierInputError } from '@/server/supplier-admin'

/**
 * 從供應商官網的商品頁匯入（給沒有 API 的 MANUAL／AFFILIATE 供應商）。
 * - 只允許抓供應商「官網網址」同網域（含子網域）的頁面，避免被拿來打任意網址（SSRF）。
 * - 解析順序：schema.org JSON-LD Product → Open Graph → 頁面上的劃線原價、庫存字樣、兩欄規格表、圖庫。
 * - 結果寫成「待審核」導入紀錄，不會直接建立或上架商品。
 */

const FETCH_TIMEOUT_MS = 15_000
const MAX_HTML_BYTES = 3 * 1024 * 1024
const MAX_REDIRECTS = 3
const MAX_IMAGES = 10
const MAX_SPECS = 30

export interface ParsedProduct {
  externalProductId: string
  name: string
  description: string | null
  brand: string | null
  price: number | null
  listPrice: number | null
  inStock: boolean | null
  stock: number | null
  images: string[]
  specs: { name: string; value: string }[]
  sourceUrl: string
}

/* ─────────────────────────── 解析（純函式，可單元測試） ─────────────────────────── */

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" }
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e: string) => {
    const k = e.toLowerCase()
    if (k.startsWith('#x')) return String.fromCodePoint(parseInt(k.slice(2), 16))
    if (k.startsWith('#') && /^#\d+$/.test(k)) return String.fromCodePoint(Number(k.slice(1)))
    return ENTITIES[k] ?? m
  })
}
const text = (html: string) => decodeEntities(html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t ]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim()
const attr = (tag: string, name: string) => {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'))
  return m ? decodeEntities(m[2] ?? m[3] ?? '') : null
}
const toInt = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(String(v).replace(/[,\s]/g, ''))
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null
}

function jsonLdNodes(html: string): Record<string, any>[] {
  const out: Record<string, any>[] = []
  for (const m of html.matchAll(/<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (v: any) => {
        if (Array.isArray(v)) v.forEach(walk)
        else if (v && typeof v === 'object') {
          out.push(v)
          if (Array.isArray(v['@graph'])) v['@graph'].forEach(walk)
        }
      }
      walk(JSON.parse(m[1].trim()))
    } catch {
      // 壞掉的 JSON-LD 略過，改用其他來源
    }
  }
  return out
}
const isType = (n: Record<string, any>, t: string) => (Array.isArray(n['@type']) ? n['@type'].includes(t) : n['@type'] === t)

function meta(html: string, prop: string): string | null {
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0]
    if ((attr(tag, 'property') ?? attr(tag, 'name')) === prop) return attr(tag, 'content')
  }
  return null
}

export function parseProductPage(html: string, pageUrl: string): ParsedProduct {
  const baseHref = html.match(/<base\b[^>]*>/i)?.[0]
  const base = new URL(baseHref ? (attr(baseHref, 'href') ?? pageUrl) : pageUrl, pageUrl)
  const abs = (u: string | null | undefined) => {
    if (!u) return null
    try {
      const r = new URL(u.trim(), base)
      return r.protocol === 'http:' || r.protocol === 'https:' ? r.toString() : null
    } catch {
      return null
    }
  }

  const ld = jsonLdNodes(html).find((n) => isType(n, 'Product'))
  const ogType = meta(html, 'og:type')
  if (!ld && ogType !== 'product' && ogType !== 'og:product') throw new SupplierInputError('這個網址不是單一商品頁（找不到商品資料），請貼商品頁而不是分類頁')

  const name = text(String(ld?.name ?? meta(html, 'og:title') ?? '')).slice(0, 200)
  if (!name) throw new SupplierInputError('商品頁沒有商品名稱')

  const offers = Array.isArray(ld?.offers) ? ld.offers[0] : ld?.offers
  const price = toInt(offers?.price ?? offers?.lowPrice ?? meta(html, 'product:price:amount'))
  const availability = String(offers?.availability ?? '')
  const inStock = availability ? /InStock|LimitedAvailability|PreOrder/i.test(availability) : null

  const strike = html.match(/(?:text-decoration\s*:\s*line-through[^>]*>|<(?:del|s)\b[^>]*>)\s*(?:NT\$|NTD|\$|＄)?\s*([\d,]{2,})/i)
  const listPrice = toInt(strike?.[1])
  const stockM = text(html).match(/(?:現貨|庫存)\s*[:：]?\s*(\d{1,6})\s*(?:件|個|支)?/)
  const stock = stockM ? Number(stockM[1]) : null

  const brandRaw = ld?.brand
  const brand = (typeof brandRaw === 'string' ? brandRaw : brandRaw?.name) ?? null

  // 圖庫：JSON-LD／OG 主圖 + alt 含商品名稱的圖片（排除頁面下方其他商品）
  const images: string[] = []
  const push = (u: string | null) => u && !images.includes(u) && images.push(u)
  for (const u of [ld?.image].flat()) push(abs(typeof u === 'string' ? u : u?.url))
  push(abs(meta(html, 'og:image')))
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const alt = attr(m[0], 'alt') ?? ''
    if (alt && alt.includes(name)) push(abs(attr(m[0], 'src') ?? attr(m[0], 'data-src')))
  }

  const specs: { name: string; value: string }[] = []
  const addSpec = (k: string, v: string) => {
    const key = k.trim()
    const value = v.trim()
    if (key && value && key.length <= 30 && value.length <= 300 && !specs.some((s) => s.name === key)) specs.push({ name: key, value })
  }
  for (const m of html.matchAll(/<tr\b[^>]*>\s*<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>\s*<td\b[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/gi)) addSpec(text(m[1]), text(m[2]))
  for (const p of Array.isArray(ld?.additionalProperty) ? ld.additionalProperty : []) if (p?.name && p?.value != null) addSpec(String(p.name), String(p.value))

  const path = new URL(pageUrl).pathname.split('/').filter(Boolean)
  const externalProductId = String(ld?.sku ?? ld?.productID ?? path[path.length - 1] ?? name).slice(0, 80)
  const description = text(String(ld?.description ?? meta(html, 'og:description') ?? '')) || null

  return {
    externalProductId,
    name,
    description,
    brand: brand ? String(brand).slice(0, 80) : null,
    price,
    listPrice: listPrice && price && listPrice > price ? listPrice : null,
    inStock,
    stock,
    images: images.slice(0, MAX_IMAGES),
    specs: specs.slice(0, MAX_SPECS),
    sourceUrl: pageUrl,
  }
}

/** 導入紀錄的商品說明：原說明＋規格表（Product 只有一個說明欄位） */
export function descriptionWithSpecs(p: Pick<ParsedProduct, 'description' | 'specs'>): string | null {
  const spec = p.specs.length ? `產品規格\n${p.specs.map((s) => `・${s.name}：${s.value}`).join('\n')}` : ''
  return [p.description ?? '', spec].filter(Boolean).join('\n\n') || null
}

/* ─────────────────────────── 抓取 ─────────────────────────── */

const bareHost = (h: string) => h.toLowerCase().replace(/^www\./, '')

/** 網址必須是供應商官網同網域（或子網域）；不接受 IP 與 localhost */
export function assertAllowedUrl(raw: string, website: string | null): URL {
  if (!website) throw new SupplierInputError('請先在供應商資料填寫「官網網址」，只能匯入官網上的商品頁')
  let u: URL
  try {
    u = new URL(raw.trim())
  } catch {
    throw new SupplierInputError('商品網址格式不正確')
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new SupplierInputError('商品網址必須是 http 或 https')
  if (u.username || u.password) throw new SupplierInputError('商品網址不可含帳號密碼')
  const host = bareHost(u.hostname)
  if (host === 'localhost' || /^[\d.]+$/.test(host) || host.includes(':')) throw new SupplierInputError('不接受 IP 或本機網址')
  const site = bareHost(new URL(website).hostname)
  if (host !== site && !host.endsWith(`.${site}`)) throw new SupplierInputError(`只能匯入供應商官網（${site}）的商品頁`)
  return u
}

async function fetchHtml(url: URL, website: string): Promise<{ html: string; status: number; finalUrl: string }> {
  let current = url
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await fetch(current, {
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { Accept: 'text/html,application/xhtml+xml', 'User-Agent': 'Mozilla/5.0 (compatible; PickleHeaven-SupplierImport/1.0)' },
      cache: 'no-store',
    })
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      current = assertAllowedUrl(new URL(res.headers.get('location')!, current).toString(), website)
      continue
    }
    if (!res.ok) throw new SupplierInputError(`供應商網站回應 HTTP ${res.status}`)
    if (!/html/i.test(res.headers.get('content-type') ?? '')) throw new SupplierInputError('網址不是網頁（Content-Type 不是 HTML）')
    const buf = await res.arrayBuffer()
    if (buf.byteLength > MAX_HTML_BYTES) throw new SupplierInputError('網頁太大，無法匯入')
    return { html: new TextDecoder('utf-8').decode(buf), status: res.status, finalUrl: current.toString() }
  }
  throw new SupplierInputError('網址轉址次數過多')
}

export async function importProductFromUrl(supplierId: string, rawUrl: unknown, actor: string) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) throw new SupplierInputError('請貼上商品網址')
  const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } })
  if (!supplier) throw new SupplierInputError('供應商不存在')
  if (supplier.status === 'SUSPENDED' || supplier.status === 'TERMINATED') throw new SupplierInputError('供應商已停用或合作結束')
  const url = assertAllowedUrl(rawUrl, supplier.website)

  const t0 = Date.now()
  let parsed: ParsedProduct
  let status: number | null = null
  try {
    const r = await fetchHtml(url, supplier.website!)
    status = r.status
    parsed = parseProductPage(r.html, r.finalUrl)
  } catch (e) {
    const msg = e instanceof SupplierInputError ? e.message : e instanceof Error && e.name === 'TimeoutError' ? '連線逾時' : '無法連線到供應商網站'
    await prisma.supplierApiLog.create({
      data: { supplierId, action: 'importFromUrl', environment: 'PRODUCTION', requestPayload: { method: 'GET', url: url.toString() }, httpStatus: status, success: false, errorMessage: msg, durationMs: Date.now() - t0 },
    })
    throw e instanceof SupplierInputError ? e : new SupplierInputError(msg)
  }

  const cost = estimateCost(supplier, { suggestedPrice: parsed.price, supplierCost: null })
  const data = {
    name: parsed.name,
    description: descriptionWithSpecs(parsed),
    images: parsed.images as Prisma.InputJsonValue,
    specifications: parsed.specs as unknown as Prisma.InputJsonValue,
    brand: parsed.brand,
    supplierCost: cost,
    supplierStock: parsed.stock,
    supplierListed: parsed.inStock !== false,
    suggestedPrice: parsed.price,
    listPrice: parsed.listPrice,
    sourceUrl: parsed.sourceUrl,
    rawData: { source: 'PAGE', url: parsed.sourceUrl, fetchedAt: new Date().toISOString(), price: parsed.price, listPrice: parsed.listPrice, inStock: parsed.inStock } as Prisma.InputJsonValue,
    syncError: null,
  }
  // (supplierId, externalProductId, externalVariantId=null) 在 SQLite 唯一索引擋不住重複，先查再寫
  const existing = await prisma.supplierProductImport.findFirst({ where: { supplierId, externalProductId: parsed.externalProductId, externalVariantId: null } })
  const reopen = !existing || ['PENDING_REVIEW', 'SYNC_ERROR', 'DELISTED'].includes(existing.status)
  const row = existing
    ? await prisma.supplierProductImport.update({ where: { id: existing.id }, data: { ...data, ...(reopen ? { status: 'PENDING_REVIEW' as const } : {}) } })
    : await prisma.supplierProductImport.create({ data: { ...data, supplierId, externalProductId: parsed.externalProductId, status: 'PENDING_REVIEW' } })

  await prisma.supplierApiLog.create({
    data: {
      supplierId,
      action: 'importFromUrl',
      environment: 'PRODUCTION',
      requestPayload: { method: 'GET', url: url.toString() },
      responsePayload: { externalProductId: parsed.externalProductId, name: parsed.name, price: parsed.price, images: parsed.images.length, specs: parsed.specs.length },
      httpStatus: status,
      success: true,
      durationMs: Date.now() - t0,
    },
  })
  await prisma.auditLog.create({ data: { actor, action: 'SUPPLIER_IMPORT_FROM_URL', target: `supplier:${supplierId}`, detail: { importId: row.id, url: parsed.sourceUrl, created: !existing } } })
  return { import: row, created: !existing }
}
