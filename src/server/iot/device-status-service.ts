import 'server-only'
import { clientFor } from '@/lib/db'
import type { AdminContext } from '@/lib/admin-auth'

/**
 * 設備狀態同步服務
 * - 記錄 dostatus API 回應的設備狀態
 * - 偵測狀態過期（10 分鐘）
 * - 偵測狀態不一致
 */

const STATUS_EXPIRY_MS = 10 * 60 * 1000 // 10 分鐘

export interface DeviceStatusUpdate {
  venueId: string
  deviceId: string
  value?: string // "ON", "OFF" 等
  status: string // "OK", "ERROR", "OFFLINE" 等
  source: string // "BOOKING", "BUSINESS_HOURS", "NIGHT_RULE", "MANUAL", "SIMULATOR", "UNKNOWN"
  sequenceNumber?: number
  errorCode?: string
  reservationId?: string
  lastCommandId?: string
  reportedAt: Date
}

export async function recordDeviceStatus(ctx: AdminContext, update: DeviceStatusUpdate) {
  const db = clientFor(ctx.tenant)

  // 檢查上一次的命令狀態
  const lastStatus = await db.deviceStatusHistory.findFirst({
    where: { deviceId: update.deviceId },
    orderBy: { reportedAt: 'desc' },
  })

  // 偵測不一致
  let mismatch = false
  if (lastStatus?.lastCommandId && lastStatus.lastCommandStatus !== 'COMPLETED') {
    // 如果上一次命令還沒完成，但設備狀態已改變，則可能不一致
    mismatch = lastStatus.lastCommandStatus !== update.status
  }

  const history = await db.deviceStatusHistory.create({
    data: {
      venueId: update.venueId,
      deviceId: update.deviceId,
      value: update.value,
      status: update.status,
      source: update.source,
      sequenceNumber: update.sequenceNumber,
      errorCode: update.errorCode,
      reservationId: update.reservationId,
      lastCommandId: update.lastCommandId,
      reportedAt: update.reportedAt,
      stateExpired: false,
      mismatch,
    },
  })

  return history
}

export async function getLatestDeviceStatus(ctx: AdminContext, deviceId: string) {
  const db = clientFor(ctx.tenant)

  const status = await db.deviceStatusHistory.findFirst({
    where: { deviceId },
    orderBy: { reportedAt: 'desc' },
  })

  if (!status) return null

  // 檢查是否過期
  const timeSinceUpdate = Date.now() - status.reportedAt.getTime()
  const stateExpired = timeSinceUpdate > STATUS_EXPIRY_MS

  return {
    ...status,
    stateExpired,
    timeSinceUpdate,
  }
}

export async function getDeviceStatusHistory(ctx: AdminContext, deviceId: string, limit = 100) {
  const db = clientFor(ctx.tenant)

  const statuses = await db.deviceStatusHistory.findMany({
    where: { deviceId },
    orderBy: { reportedAt: 'desc' },
    take: limit,
  })

  const now = Date.now()
  return statuses.map(s => ({
    ...s,
    stateExpired: (now - s.reportedAt.getTime()) > STATUS_EXPIRY_MS,
  }))
}

export async function getDevicesByStatus(ctx: AdminContext, venueId: string, status?: string) {
  const db = clientFor(ctx.tenant)

  // 獲取所有設備的最新狀態
  const devices = await db.deviceStatusHistory.findMany({
    where: { venueId },
    orderBy: { deviceId: 'asc', reportedAt: 'desc' },
    distinct: ['deviceId'],
  })

  const now = Date.now()
  const statuses = devices.map(d => ({
    ...d,
    stateExpired: (now - d.reportedAt.getTime()) > STATUS_EXPIRY_MS,
  }))

  if (status) {
    return statuses.filter(s => s.status === status)
  }

  return statuses
}

export async function getAnomalousDevices(ctx: AdminContext, venueId: string) {
  const db = clientFor(ctx.tenant)

  const devices = await db.deviceStatusHistory.findMany({
    where: { venueId },
    orderBy: { deviceId: 'asc', reportedAt: 'desc' },
    distinct: ['deviceId'],
  })

  const now = Date.now()
  const anomalous = devices.filter(d => {
    const timeSince = now - d.reportedAt.getTime()
    return d.mismatch || timeSince > STATUS_EXPIRY_MS || d.status === 'ERROR' || d.errorCode
  })

  return anomalous
}

export async function detectMismatchEvents(ctx: AdminContext, venueId: string, limit = 50) {
  const db = clientFor(ctx.tenant)

  return db.deviceStatusHistory.findMany({
    where: {
      venueId,
      mismatch: true,
    },
    orderBy: { reportedAt: 'desc' },
    take: limit,
  })
}

export async function getSummaryStats(ctx: AdminContext, venueId: string) {
  const db = clientFor(ctx.tenant)

  // 獲取所有設備的最新狀態
  const devices = await getDevicesByStatus(ctx, venueId)

  const now = Date.now()
  const stats = {
    totalDevices: devices.length,
    online: devices.filter(d => d.status === 'OK').length,
    offline: devices.filter(d => d.status === 'OFFLINE' || (now - d.reportedAt.getTime()) > STATUS_EXPIRY_MS).length,
    error: devices.filter(d => d.status === 'ERROR').length,
    mismatch: devices.filter(d => d.mismatch).length,
    staleData: devices.filter(d => (now - d.reportedAt.getTime()) > STATUS_EXPIRY_MS).length,
  }

  return stats
}
