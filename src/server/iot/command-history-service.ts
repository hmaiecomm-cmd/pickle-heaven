import 'server-only'
import { clientFor } from '@/lib/db'
import type { AdminContext } from '@/lib/admin-auth'

/**
 * Doask 命令歷史服務
 * - 記錄所有下發的控制命令
 * - 追蹤命令執行狀態
 * - 偵測命令失敗和超時
 */

const COMMAND_TIMEOUT_MS = 30_000 // 30 秒

export interface DoaskCommandRecord {
  venueId: string
  siteId: string
  commandId: string
  sequenceNumber: number

  // 目標設備
  equipmentCode: string
  equipmentName: string
  channel?: number

  // 命令內容
  requestedValue: string
  source: string // "BOOKING", "MANUAL", "SIMULATOR"
  triggerType?: string
  bookingId?: string

  // 時間戳
  requestedAt: Date

  // 重試
  retryCount?: number
}

export interface DoaskCommandResponse {
  commandId: string
  status: 'PENDING' | 'SENT' | 'ACKED' | 'COMPLETED' | 'FAILED' | 'TIMEOUT'
  errorCode?: string
  responsePayload?: Record<string, unknown>
  sentAt?: Date
  acknowledgedAt?: Date
  completedAt?: Date
}

export async function recordCommand(ctx: AdminContext, record: DoaskCommandRecord) {
  const db = clientFor(ctx.tenant)

  return db.doaskCommandHistory.create({
    data: {
      venueId: record.venueId,
      siteId: record.siteId,
      commandId: record.commandId,
      sequenceNumber: record.sequenceNumber,
      equipmentCode: record.equipmentCode,
      equipmentName: record.equipmentName,
      channel: record.channel,
      requestedValue: record.requestedValue,
      source: record.source,
      triggerType: record.triggerType,
      bookingId: record.bookingId,
      requestedAt: record.requestedAt,
      retryCount: record.retryCount ?? 0,
      status: 'PENDING',
    },
  })
}

export async function updateCommandStatus(ctx: AdminContext, commandId: string, response: DoaskCommandResponse) {
  const db = clientFor(ctx.tenant)

  return db.doaskCommandHistory.update({
    where: { commandId },
    data: {
      status: response.status,
      errorCode: response.errorCode,
      responsePayload: response.responsePayload ? JSON.stringify(response.responsePayload) : null,
      sentAt: response.sentAt,
      acknowledgedAt: response.acknowledgedAt,
      completedAt: response.completedAt,
    },
  })
}

export async function getCommand(ctx: AdminContext, commandId: string) {
  const db = clientFor(ctx.tenant)
  return db.doaskCommandHistory.findUnique({ where: { commandId } })
}

export async function getCommandsByStatus(ctx: AdminContext, siteId: string, status: string, limit = 50) {
  const db = clientFor(ctx.tenant)

  return db.doaskCommandHistory.findMany({
    where: {
      siteId,
      status: status as any,
    },
    orderBy: { requestedAt: 'desc' },
    take: limit,
  })
}

export async function getPendingCommands(ctx: AdminContext, siteId: string) {
  const db = clientFor(ctx.tenant)
  const now = Date.now()

  const commands = await db.doaskCommandHistory.findMany({
    where: {
      siteId,
      status: { in: ['PENDING', 'SENT'] },
    },
    orderBy: { requestedAt: 'asc' },
  })

  // 檢查超時
  return commands.map(cmd => ({
    ...cmd,
    timedOut: (now - cmd.requestedAt.getTime()) > COMMAND_TIMEOUT_MS,
  }))
}

export async function getFailedCommands(ctx: AdminContext, siteId: string, limit = 50) {
  const db = clientFor(ctx.tenant)

  return db.doaskCommandHistory.findMany({
    where: {
      siteId,
      status: { in: ['FAILED', 'TIMEOUT'] },
    },
    orderBy: { requestedAt: 'desc' },
    take: limit,
  })
}

export async function getCommandStats(ctx: AdminContext, siteId: string, timeWindowMs = 24 * 60 * 60 * 1000) {
  const db = clientFor(ctx.tenant)

  const since = new Date(Date.now() - timeWindowMs)
  const commands = await db.doaskCommandHistory.findMany({
    where: {
      siteId,
      requestedAt: { gte: since },
    },
  })

  const stats = {
    total: commands.length,
    completed: commands.filter(c => c.status === 'COMPLETED').length,
    failed: commands.filter(c => c.status === 'FAILED').length,
    timeout: commands.filter(c => c.status === 'TIMEOUT').length,
    pending: commands.filter(c => ['PENDING', 'SENT', 'ACKED'].includes(c.status)).length,
    successRate: 0,
    averageRetries: 0,
  }

  if (stats.total > 0) {
    stats.successRate = Math.round((stats.completed / stats.total) * 100)
    stats.averageRetries = Math.round(commands.reduce((sum, c) => sum + (c.retryCount ?? 0), 0) / stats.total)
  }

  return stats
}

export async function retryCommand(ctx: AdminContext, commandId: string) {
  const db = clientFor(ctx.tenant)

  const cmd = await db.doaskCommandHistory.findUnique({ where: { commandId } })
  if (!cmd) throw new Error('Command not found')

  return db.doaskCommandHistory.update({
    where: { commandId },
    data: {
      retryCount: (cmd.retryCount ?? 0) + 1,
      status: 'PENDING',
      sentAt: null,
      completedAt: null,
    },
  })
}

export async function getCommandsByEquipment(ctx: AdminContext, siteId: string, equipmentCode: string, limit = 100) {
  const db = clientFor(ctx.tenant)

  return db.doaskCommandHistory.findMany({
    where: {
      siteId,
      equipmentCode,
    },
    orderBy: { requestedAt: 'desc' },
    take: limit,
  })
}
