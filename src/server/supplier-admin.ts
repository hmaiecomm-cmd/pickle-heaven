import 'server-only'
import type { Prisma, Supplier, SupplierImportStatus, SupplierStatus } from '@prisma/client'
import { prisma } from '@/lib/db'
import { encryptSecret, getSecret, maskSecret } from '@/lib/supplier-encryption'
import { PRICING_MODES, suggestSalePrice } from '@/lib/supplier-pricing'
import { insertProduct, prepareProduct, resolveVenueId } from '@/server/product-admin'

export class SupplierInputError extends Error {}

/* ─────────────────────────── 對外資料（不含任何金鑰明文或密文） ─────────────────────────── */

const SECRET_FIELDS = {
  apiKey: 'apiKeyEncrypted',
  apiSecret: 'apiSecretEncrypted',
  oauthToken: 'oauthTokenEncrypted',
  oauthRefreshToken: 'oauthRefreshTokenEncrypted',
  webhookSecret: 'webhookSecretEncrypted',
} as const
type SecretName = keyof typeof SECRET_FIELDS

function masked(stored: string | null): string | null {
  if (!stored) return null
  try {
    return maskSecret(getSecret(stored))
  } catch {
    return '（無法解密，請重新輸入）'
  }
}

export function toPublicSupplier(s: Supplier) {
  const { apiKeyEncrypted, apiSecretEncrypted, oauthTokenEncrypted, oauthRefreshTokenEncrypted, webhookSecretEncrypted, ...rest } = s
  return {
    ...rest,
    secrets: {
      apiKey: masked(apiKeyEncrypted),
      apiSecret: masked(apiSecretEncrypted),
      oauthToken: masked(oauthTokenEncrypted),
      oauthRefreshToken: masked(oauthRefreshTokenEncrypted),
      webhookSecret: masked(webhookSecretEncrypted),
    } satisfies Record<SecretName, string | null>,
  }
}
export type PublicSupplier = ReturnType<typeof toPublicSupplier>

/* ─────────────────────────── 欄位驗證 ─────────────────────────── */

function optText(v: unknown, label: string, max = 200): string | null {
  if (v === undefined || v === null) return null
  const s = String(v).trim()
  if (s.length > max) throw new SupplierInputError(`${label}最多 ${max} 個字`)
  return s || null
}

function reqText(v: unknown, label: string, max = 60): string {
  const s = optText(v, label, max)
  if (!s) throw new SupplierInputError(`請填寫${label}`)
  return s
}

function optUrl(v: unknown, label: string): string | null {
  const s = optText(v, label, 500)
  if (!s) return null
  let u: URL
  try {
    u = new URL(s)
  } catch {
    throw new SupplierInputError(`${label}不是有效網址`)
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new SupplierInputError(`${label}必須是 http 或 https 網址`)
  return s
}

function optInt(v: unknown, label: string, min: number, max: number): number | null {
  if (v === undefined || v === null || v === '') return null
  const n = typeof v === 'number' ? v : Number(v)
  if (!Number.isInteger(n) || n < min || n > max) throw new SupplierInputError(`${label}需為 ${min}～${max} 的整數`)
  return n
}

function optDate(v: unknown, label: string): Date | null {
  const s = optText(v, label, 30)
  if (!s) return null
  const d = new Date(s)
  if (Number.isNaN(d.getTime())) throw new SupplierInputError(`${label}格式不正確`)
  return d
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[], label: string): T {
  if (typeof v !== 'string' || !(allowed as readonly string[]).includes(v)) throw new SupplierInputError(`${label}不正確`)
  return v as T
}

const AUTH_TYPES = ['NONE', 'API_KEY', 'OAUTH2'] as const
const MODES = ['API', 'AFFILIATE', 'MANUAL'] as const
const CYCLES = ['WEEKLY', 'BIWEEKLY', 'MONTHLY', 'CUSTOM'] as const
const COMMISSION_TYPES = ['PERCENTAGE', 'FIXED'] as const

type Data = Prisma.SupplierUncheckedCreateInput

/** 只挑出允許編輯的欄位；狀態只能透過 runSupplierAction 改 */
function parseFields(input: Record<string, unknown>, creating: boolean): Partial<Data> {
  const d: Partial<Data> = {}
  const has = (k: string) => creating || k in input
  if (has('name')) d.name = reqText(input.name, '供應商名稱')
  if (has('companyName')) d.companyName = optText(input.companyName, '公司名稱', 100)
  if (has('taxId')) {
    const t = optText(input.taxId, '統一編號', 8)
    if (t && !/^\d{8}$/.test(t)) throw new SupplierInputError('統一編號需為 8 位數字')
    d.taxId = t
  }
  if (has('contactName')) d.contactName = optText(input.contactName, '聯絡人', 50)
  if (has('contactPhone')) d.contactPhone = optText(input.contactPhone, '聯絡電話', 30)
  if (has('email')) {
    const e = optText(input.email, 'Email', 120)
    if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new SupplierInputError('Email 格式不正確')
    d.email = e
  }
  if (has('address')) d.address = optText(input.address, '公司地址', 200)
  if (has('website')) d.website = optUrl(input.website, '官網網址')
  if (has('apiBaseUrl')) d.apiBaseUrl = optUrl(input.apiBaseUrl, 'API Base URL')
  if (has('apiAuthType')) d.apiAuthType = input.apiAuthType === undefined ? 'NONE' : oneOf(input.apiAuthType, AUTH_TYPES, 'API 認證方式')
  if (has('apiVersion')) d.apiVersion = optText(input.apiVersion, 'API 版本', 20)
  if (has('webhookUrl')) d.webhookUrl = optUrl(input.webhookUrl, 'Webhook URL')
  if (has('integrationMode')) d.integrationMode = input.integrationMode === undefined ? 'API' : oneOf(input.integrationMode, MODES, '串接模式')
  if (has('cooperationStartDate')) d.cooperationStartDate = optDate(input.cooperationStartDate, '合作開始日期')
  if (has('cooperationEndDate')) d.cooperationEndDate = optDate(input.cooperationEndDate, '合作結束日期')
  if (has('settlementCycle')) d.settlementCycle = input.settlementCycle === undefined ? 'MONTHLY' : oneOf(input.settlementCycle, CYCLES, '結算週期')
  if (has('returnPolicy')) d.returnPolicy = optText(input.returnPolicy, '退貨規則', 2000)
  if (has('refundPolicy')) d.refundPolicy = optText(input.refundPolicy, '退款規則', 2000)
  if (has('defaultLeadDays')) d.defaultLeadDays = optInt(input.defaultLeadDays, '出貨時效（天）', 0, 365) ?? 7
  if (has('shippingMethods')) {
    const v = input.shippingMethods
    const list = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,，、]/) : []
    d.shippingMethods = list.map((x) => String(x).trim()).filter(Boolean).slice(0, 10)
  }
  if (has('afterSalesResponsibility')) d.afterSalesResponsibility = optText(input.afterSalesResponsibility, '售後責任歸屬', 500)
  if (has('commissionType')) d.commissionType = input.commissionType === undefined ? 'PERCENTAGE' : oneOf(input.commissionType, COMMISSION_TYPES, '佣金類型')
  if (has('commissionRate')) {
    // PERCENTAGE：萬分比（1250 = 12.5%）；FIXED：每件新台幣元
    d.commissionRate = optInt(input.commissionRate, '平台佣金', 0, 1_000_000) ?? 0
  }
  if (has('remark')) d.remark = optText(input.remark, '備註', 2000)
  if (has('pricingMode')) d.pricingMode = input.pricingMode === undefined ? 'SUPPLIER_PRICE' : oneOf(input.pricingMode, PRICING_MODES, '售價規則')
  if (has('pricingValue')) d.pricingValue = optInt(input.pricingValue, '售價加減比例', -9_000, 100_000) ?? 0
  if (has('priceRoundTo')) d.priceRoundTo = optInt(input.priceRoundTo, '售價進位單位', 1, 1_000) ?? 10
  if (has('defaultCostRate')) d.defaultCostRate = optInt(input.defaultCostRate, '預設成本比例', 0, 10_000)

  if (d.cooperationStartDate && d.cooperationEndDate && d.cooperationEndDate < d.cooperationStartDate) {
    throw new SupplierInputError('合作結束日期不能早於開始日期')
  }
  if (d.commissionType === 'PERCENTAGE' && (d.commissionRate ?? 0) > 10_000) throw new SupplierInputError('佣金比例不能超過 100%')
  return d
}

/** 金鑰：有值才加密覆寫；傳 null 代表清除；空字串或沒傳代表不變 */
function parseSecrets(input: Record<string, unknown>): Partial<Data> {
  const d: Record<string, string | null> = {}
  const raw = (input.secrets ?? {}) as Record<string, unknown>
  for (const [name, column] of Object.entries(SECRET_FIELDS)) {
    const v = raw[name]
    if (v === null) d[column] = null
    else if (typeof v === 'string' && v.trim()) {
      if (v.length > 2000) throw new SupplierInputError('金鑰長度過長')
      d[column] = encryptSecret(v.trim())
    }
  }
  return d
}

/* ─────────────────────────── 查詢與編輯 ─────────────────────────── */

export async function listSuppliers() {
  const rows = await prisma.supplier.findMany({
    orderBy: [{ active: 'desc' }, { createdAt: 'desc' }],
    include: { _count: { select: { products: true, productImports: { where: { status: 'PENDING_REVIEW' } } } } },
  })
  return rows.map(({ _count, ...s }) => ({ ...toPublicSupplier(s), productCount: _count.products, pendingImports: _count.productImports }))
}

export async function getSupplier(id: string) {
  const s = await prisma.supplier.findUnique({ where: { id } })
  if (!s) throw new SupplierInputError('供應商不存在')
  const [apiLogs, webhookLogs] = await Promise.all([
    prisma.supplierApiLog.findMany({ where: { supplierId: id }, orderBy: { createdAt: 'desc' }, take: 50 }),
    prisma.supplierWebhookLog.findMany({ where: { supplierId: id }, orderBy: { createdAt: 'desc' }, take: 50 }),
  ])
  return { supplier: toPublicSupplier(s), apiLogs, webhookLogs }
}

async function audit(actor: string, action: string, supplierId: string, detail: Record<string, unknown>) {
  await prisma.auditLog.create({ data: { actor, action, target: `supplier:${supplierId}`, detail: detail as Prisma.InputJsonValue } })
}

export async function createSupplier(input: Record<string, unknown>, actor: string) {
  const fields = parseFields(input, true)
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const code = `SUP-${date}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
  const s = await prisma.supplier.create({ data: { ...(fields as Data), ...parseSecrets(input), code, status: 'DRAFT' } })
  await audit(actor, 'SUPPLIER_CREATE', s.id, { code, name: s.name })
  return toPublicSupplier(s)
}

export async function updateSupplier(id: string, input: Record<string, unknown>, actor: string) {
  const fields = parseFields(input, false)
  const secrets = parseSecrets(input)
  const before = await prisma.supplier.findUnique({ where: { id }, select: { id: true } })
  if (!before) throw new SupplierInputError('供應商不存在')
  const s = await prisma.supplier.update({ where: { id }, data: { ...fields, ...secrets } })
  // 稽核只記改了哪些欄位，不記金鑰內容
  await audit(actor, 'SUPPLIER_UPDATE', id, { fields: Object.keys(fields), secretsChanged: Object.keys(secrets) })
  return toPublicSupplier(s)
}

/* ─────────────────────────── 授權狀態 ─────────────────────────── */

export type SupplierAction = 'SUBMIT' | 'AUTHORIZE' | 'SUSPEND' | 'TERMINATE'

const TRANSITIONS: Record<SupplierAction, { from: SupplierStatus[]; to: SupplierStatus }> = {
  SUBMIT: { from: ['DRAFT'], to: 'PENDING_REVIEW' },
  AUTHORIZE: { from: ['DRAFT', 'PENDING_REVIEW', 'SUSPENDED', 'API_ERROR'], to: 'AUTHORIZED' },
  SUSPEND: { from: ['DRAFT', 'PENDING_REVIEW', 'AUTHORIZED', 'API_ERROR'], to: 'SUSPENDED' },
  TERMINATE: { from: ['DRAFT', 'PENDING_REVIEW', 'AUTHORIZED', 'API_ERROR', 'SUSPENDED'], to: 'TERMINATED' },
}

export async function runSupplierAction(id: string, action: unknown, actor: string) {
  const a = oneOf(action, Object.keys(TRANSITIONS) as SupplierAction[], '操作')
  const s = await prisma.supplier.findUnique({ where: { id } })
  if (!s) throw new SupplierInputError('供應商不存在')
  const t = TRANSITIONS[a]
  if (!t.from.includes(s.status)) throw new SupplierInputError(`目前狀態不能執行此操作`)
  if (a === 'AUTHORIZE' && s.integrationMode === 'API') {
    if (!s.apiBaseUrl) throw new SupplierInputError('授權前請先設定 API Base URL')
    if (!s.lastSuccessAt) throw new SupplierInputError('授權前請先「測試連接」並確認成功')
  }
  // 結束合作不刪資料：保留歷史訂單與 log，只是不再出現在可用清單
  const updated = await prisma.supplier.update({ where: { id }, data: { status: t.to, ...(a === 'TERMINATE' ? { active: false } : {}) } })
  await audit(actor, `SUPPLIER_${a}`, id, { from: s.status, to: t.to })
  return toPublicSupplier(updated)
}


/* ─────────────────────────── 商品導入審核 ─────────────────────────── */

export async function listImports(supplierId: string, status?: string | null) {
  const where: Prisma.SupplierProductImportWhereInput = { supplierId }
  if (status) where.status = status as SupplierImportStatus
  return prisma.supplierProductImport.findMany({
    where,
    orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
    take: 200,
    include: { product: { select: { id: true, code: true, name: true, published: true, price: true } } },
  })
}

/**
 * 審核通過：建立一筆「供應商商品」（草稿、未上架），帶入供應商編號、成本與圖片。
 * 售價與分類由審核人員決定；供應商庫存只作為期初快照，之後的同步在第二階段。
 */
export async function approveImport(id: string, input: Record<string, unknown>, ctxVenueId: string | null, actor: string) {
  const imp = await prisma.supplierProductImport.findUnique({ where: { id }, include: { supplier: true } })
  if (!imp) throw new SupplierInputError('導入紀錄不存在')
  if (imp.status !== 'PENDING_REVIEW') throw new SupplierInputError('只有「待審核」的商品可以審核通過')
  if (imp.supplier.status === 'SUSPENDED' || imp.supplier.status === 'TERMINATED') throw new SupplierInputError('供應商已停用或合作結束')
  const venueId = await resolveVenueId(ctxVenueId)
  const suffix = imp.externalVariantId ? `-${imp.externalVariantId}` : ''
  const images = Array.isArray(imp.images) ? (imp.images as unknown[]).filter((u): u is string => typeof u === 'string') : []

  const prepared = await prepareProduct(venueId, {
    name: input.name ?? imp.name,
    sku: input.sku ?? `${imp.supplier.code}-${imp.externalProductId}${suffix}`.slice(0, 50),
    categoryId: input.categoryId,
    price: input.price ?? suggestSalePrice(imp.supplier, imp) ?? undefined,
    msrp: input.msrp ?? imp.listPrice ?? undefined,
    description: imp.description,
    initialStock: imp.supplierStock ?? 0,
    initialStockNote: '供應商商品導入：供應商庫存快照',
    sourceType: 'SUPPLIER',
    supplierId: imp.supplierId,
    externalProductId: imp.externalProductId,
    externalVariantId: imp.externalVariantId,
    supplierCost: imp.supplierCost,
    estimatedShipDays: imp.supplier.defaultLeadDays,
    showThirdPartyShippingLabel: true,
    showSupplierName: true,
  })

  return prisma.$transaction(
    async (tx) => {
      // 先佔住這筆導入，避免兩個人同時按通過而建立兩個商品
      const claimed = await tx.supplierProductImport.updateMany({ where: { id, status: 'PENDING_REVIEW' }, data: { status: 'APPROVED', reviewedAt: new Date(), reviewedBy: actor } })
      if (claimed.count !== 1) throw new SupplierInputError('這筆商品已被其他人處理')
      const product = await insertProduct(tx, prepared)
      if (images.length) {
      await tx.productImage.createMany({ data: images.slice(0, 10).map((url, i) => ({ productId: product.id, url, isCover: i === 0, sortOrder: i })) })
    }
      await tx.supplierProductImport.update({ where: { id }, data: { productId: product.id } })
      await tx.auditLog.create({ data: { actor, action: 'SUPPLIER_IMPORT_APPROVE', target: `supplier:${imp.supplierId}`, detail: { importId: id, productId: product.id, externalProductId: imp.externalProductId } } })
      return product
    },
    { timeout: 20_000 },
  )
}

export async function rejectImport(id: string, reason: unknown, actor: string) {
  const r = optText(reason, '原因', 200)
  const imp = await prisma.supplierProductImport.findUnique({ where: { id }, select: { status: true, supplierId: true } })
  if (!imp) throw new SupplierInputError('導入紀錄不存在')
  if (imp.status !== 'PENDING_REVIEW' && imp.status !== 'SYNC_ERROR') throw new SupplierInputError('只有待審核或同步異常的商品可以不採用')
  await prisma.supplierProductImport.update({ where: { id }, data: { status: 'DELISTED', reviewedAt: new Date(), reviewedBy: actor } })
  await audit(actor, 'SUPPLIER_IMPORT_REJECT', imp.supplierId, { importId: id, reason: r })
}
