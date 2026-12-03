import 'server-only'
import { clientFor } from '@/lib/db'
import type { AdminContext } from '@/lib/admin-auth'

/**
 * IoT API 日誌服務
 * - 記錄所有 API 請求和回應
 * - 掩蓋敏感信息（CardCode）
 * - 自動過期（30 天）
 */

const LOG_RETENTION_DAYS = 30

export interface ApiLogEntry {
  venueId: string
  siteId: string
  method: 'POST' | 'GET'
  path: string // "/heartbeat", "/bookinfo" 等
  sequenceNumber?: number

  // 請求
  requestBody?: Record<string, unknown>
  requestAt: Date

  // 回應
  statusCode: number
  responseBody?: Record<string, unknown>
  responseAt: Date
  latency: number // ms

  // 錯誤
  errorCode?: string
  errorMessage?: string

  // 重試
  retryCount?: number
}

function maskCardCode(obj: any): string | undefined {
  if (!obj) return undefined
  if (typeof obj !== 'object') return JSON.stringify(obj)

  // 深度複製並遮罩 CardCode
  const masked = JSON.parse(JSON.stringify(obj))

  function maskObj(o: any): void {
    if (!o || typeof o !== 'object') return
    for (const key in o) {
      if (key.toLowerCase().includes('card') || key.toLowerCase().includes('code')) {
        if (typeof o[key] === 'string' && o[key].length > 2) {
          o[key] = `****${o[key].slice(-2)}`
        }
      } else if (typeof o[key] === 'object') {
        maskObj(o[key])
      }
    }
  }

  maskObj(masked)
  return JSON.stringify(masked)
}

export async function logApiCall(ctx: AdminContext, entry: ApiLogEntry) {
  const db = clientFor(ctx.tenant)

  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + LOG_RETENTION_DAYS)

  return db.ioTApiLog.create({
    data: {
      venueId: entry.venueId,
      siteId: entry.siteId,
      method: entry.method,
      path: entry.path,
      sequenceNumber: entry.sequenceNumber,

      requestBody: maskCardCode(entry.requestBody),
      requestAt: entry.requestAt,

      statusCode: entry.statusCode,
      responseBody: maskCardCode(entry.responseBody),
      responseAt: entry.responseAt,
      latency: entry.latency,

      errorCode: entry.errorCode,
      errorMessage: entry.errorMessage,
      retryCount: entry.retryCount ?? 0,

      expiresAt,
    },
  })
}

export async function getApiLogs(ctx: AdminContext, siteId: string, filters?: {
  method?: string
  path?: string
  limit?: number
  offset?: number
}) {
  const db = clientFor(ctx.tenant)
  const limit = filters?.limit ?? 50
  const offset = filters?.offset ?? 0

  return db.ioTApiLog.findMany({
    where: {
      siteId,
      ...(filters?.method && { method: filters.method as any }),
      ...(filters?.path && { path: filters.path }),
    },
    orderBy: { requestAt: 'desc' },
    take: limit,
    skip: offset,
  })
}

export async function getApiStats(ctx: AdminContext, siteId: string) {
  const db = clientFor(ctx.tenant)

  // 過去 24 小時的統計
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000)

  const logs = await db.ioTApiLog.findMany({
    where: {
      siteId,
      requestAt: { gte: oneDayAgo },
    },
  })

  const stats = {
    totalRequests: logs.length,
    successCount: logs.filter(l => l.statusCode >= 200 && l.statusCode < 300).length,
    failureCount: logs.filter(l => l.statusCode >= 400).length,
    averageLatency: logs.length > 0 ? Math.round(logs.reduce((sum, l) => sum + l.latency, 0) / logs.length) : 0,
    byPath: {} as Record<string, number>,
    errors: [] as Array<{ path: string; errorCode?: string; count: number; lastAt: Date }>,
  }

  // 按路徑統計
  for (const log of logs) {
    stats.byPath[log.path] = (stats.byPath[log.path] ?? 0) + 1
  }

  // 錯誤統計
  const errorGroups = new Map<string, { count: number; lastAt: Date }>()
  for (const log of logs.filter(l => l.errorCode)) {
    const key = `${log.path}:${log.errorCode}`
    const existing = errorGroups.get(key)
    errorGroups.set(key, {
      count: (existing?.count ?? 0) + 1,
      lastAt: log.requestAt,
    })
  }

  for (const [key, data] of errorGroups.entries()) {
    const [path, errorCode] = key.split(':')
    stats.errors.push({ path, errorCode, ...data })
  }

  return stats
}

export async function cleanupExpiredLogs(ctx: AdminContext) {
  const db = clientFor(ctx.tenant)

  const deleted = await db.ioTApiLog.deleteMany({
    where: {
      expiresAt: { lte: new Date() },
    },
  })

  return deleted.count
}
