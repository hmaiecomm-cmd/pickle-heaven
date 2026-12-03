import 'server-only'
import { clientFor } from '@/lib/db'
import type { AdminContext } from '@/lib/admin-auth'

/**
 * Lockcode 同步管理服務
 * - 管理 30 天滑動窗口密碼
 * - 追蹤 FULL/INCREMENTAL 同步
 * - 記錄被拒絕的密碼
 */

export interface LockcodeSyncRecord {
  venueId: string
  siteId: string
  syncId: string
  sequenceNumber: number
  syncType: 'FULL' | 'INCREMENTAL_ADD' | 'INCREMENTAL_DELETE'

  totalCodes: number
  validStartTime?: Date
  validEndTime?: Date

  requestedAt: Date
}

export interface LockcodeSyncResponse {
  syncId: string
  status: 'PENDING' | 'COMPLETED' | 'PARTIAL' | 'FAILED'
  acceptedCodes: number
  rejectedCodes: number
  errorCode?: string
  errorMessage?: string
  rejectedDetail?: Array<{ code: string; reason: string }>
  responseAt?: Date
}

export async function recordSyncRequest(ctx: AdminContext, record: LockcodeSyncRecord) {
  const db = clientFor(ctx.tenant)

  return db.lockcodeSyncHistory.create({
    data: {
      venueId: record.venueId,
      siteId: record.siteId,
      syncId: record.syncId,
      sequenceNumber: record.sequenceNumber,
      syncType: record.syncType,
      totalCodes: record.totalCodes,
      validStartTime: record.validStartTime,
      validEndTime: record.validEndTime,
      requestedAt: record.requestedAt,
      status: 'PENDING',
      acceptedCodes: 0,
      rejectedCodes: 0,
    },
  })
}

export async function updateSyncResponse(ctx: AdminContext, syncId: string, response: LockcodeSyncResponse) {
  const db = clientFor(ctx.tenant)

  return db.lockcodeSyncHistory.update({
    where: { syncId },
    data: {
      status: response.status,
      acceptedCodes: response.acceptedCodes,
      rejectedCodes: response.rejectedCodes,
      errorCode: response.errorCode,
      errorMessage: response.errorMessage,
      rejectedDetail: response.rejectedDetail ? JSON.stringify(response.rejectedDetail) : null,
      responseAt: response.responseAt ?? new Date(),
    },
  })
}

export async function getSyncRecord(ctx: AdminContext, syncId: string) {
  const db = clientFor(ctx.tenant)
  return db.lockcodeSyncHistory.findUnique({ where: { syncId } })
}

export async function getLatestSync(ctx: AdminContext, siteId: string) {
  const db = clientFor(ctx.tenant)

  return db.lockcodeSyncHistory.findFirst({
    where: { siteId },
    orderBy: { requestedAt: 'desc' },
  })
}

export async function getSyncHistory(ctx: AdminContext, siteId: string, limit = 50) {
  const db = clientFor(ctx.tenant)

  return db.lockcodeSyncHistory.findMany({
    where: { siteId },
    orderBy: { requestedAt: 'desc' },
    take: limit,
  })
}

export async function getSyncStats(ctx: AdminContext, siteId: string, timeWindowMs = 7 * 24 * 60 * 60 * 1000) {
  const db = clientFor(ctx.tenant)

  const since = new Date(Date.now() - timeWindowMs)
  const syncs = await db.lockcodeSyncHistory.findMany({
    where: {
      siteId,
      requestedAt: { gte: since },
    },
  })

  const stats = {
    totalSyncs: syncs.length,
    completedSyncs: syncs.filter(s => s.status === 'COMPLETED').length,
    partialSyncs: syncs.filter(s => s.status === 'PARTIAL').length,
    failedSyncs: syncs.filter(s => s.status === 'FAILED').length,
    totalCodesSync: syncs.reduce((sum, s) => sum + s.totalCodes, 0),
    totalAccepted: syncs.reduce((sum, s) => sum + s.acceptedCodes, 0),
    totalRejected: syncs.reduce((sum, s) => sum + s.rejectedCodes, 0),
    successRate: 0,
  }

  if (stats.totalSyncs > 0) {
    stats.successRate = Math.round((stats.completedSyncs / stats.totalSyncs) * 100)
  }

  return stats
}

export async function getFailedSyncs(ctx: AdminContext, siteId: string, limit = 50) {
  const db = clientFor(ctx.tenant)

  return db.lockcodeSyncHistory.findMany({
    where: {
      siteId,
      status: { in: ['FAILED', 'PARTIAL'] },
    },
    orderBy: { requestedAt: 'desc' },
    take: limit,
  })
}

export async function checkPartialRejections(ctx: AdminContext, siteId: string) {
  const db = clientFor(ctx.tenant)

  const partials = await db.lockcodeSyncHistory.findMany({
    where: {
      siteId,
      status: 'PARTIAL',
      rejectedDetail: { not: null },
    },
    orderBy: { requestedAt: 'desc' },
    take: 10,
  })

  return partials.map(p => ({
    ...p,
    rejectedDetail: p.rejectedDetail ? JSON.parse(p.rejectedDetail) : [],
  }))
}

export async function validateSyncSequence(ctx: AdminContext, siteId: string, newSequence: number) {
  const db = clientFor(ctx.tenant)

  // 檢查上一筆同步的 SequenceNumber
  const lastSync = await db.lockcodeSyncHistory.findFirst({
    where: { siteId },
    orderBy: { sequenceNumber: 'desc' },
  })

  if (!lastSync) return true // 第一次同步

  // SequenceNumber 應該是遞增的
  return newSequence > lastSync.sequenceNumber
}

export async function getSyncDetailedReport(ctx: AdminContext, syncId: string) {
  const db = clientFor(ctx.tenant)

  const sync = await db.lockcodeSyncHistory.findUnique({ where: { syncId } })
  if (!sync) return null

  const details = {
    ...sync,
    duration: sync.responseAt ? sync.responseAt.getTime() - sync.requestedAt.getTime() : null,
    rejectedDetail: sync.rejectedDetail ? JSON.parse(sync.rejectedDetail) : [],
    successPercentage: sync.totalCodes > 0 ? Math.round((sync.acceptedCodes / sync.totalCodes) * 100) : 0,
  }

  return details
}
