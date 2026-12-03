import 'server-only'
import { clientFor } from '@/lib/db'
import type { AdminContext } from '@/lib/admin-auth'

/**
 * Heartbeat 管理服務
 * - 記錄 Edge PC 的在線狀態
 * - 檢測心跳超時（90 秒）
 * - 管理浮動 IP 更新
 */

const HEARTBEAT_TIMEOUT_MS = 90_000 // 90 秒
const HEARTBEAT_STALE_MS = 60_000 // 60 秒視為有些不穩定

export interface HeartbeatData {
  venueId: string
  siteId: string
  edgeId: string
  courtName: string
  sequenceNumber: number
  currentTime: Date
  connectionStatus: 'ONLINE' | 'OFFLINE' | 'DEGRADED'
  hubAddress?: string
  latency?: number
  clockDrift?: number
  error?: string
}

export async function recordHeartbeat(ctx: AdminContext, data: HeartbeatData) {
  const db = clientFor(ctx.tenant)

  const heartbeat = await db.edgeHubHeartbeat.create({
    data: {
      venueId: data.venueId,
      siteId: data.siteId,
      edgeId: data.edgeId,
      courtName: data.courtName,
      sequenceNumber: data.sequenceNumber,
      currentTime: data.currentTime,
      connectionStatus: data.connectionStatus,
      hubAddress: data.hubAddress,
      latency: data.latency,
      clockDrift: data.clockDrift,
      lastError: data.error,
      lastSeenAt: new Date(),
      reportedAt: data.currentTime,
    },
  })

  return heartbeat
}

export async function getLatestHeartbeat(ctx: AdminContext, siteId: string) {
  const db = clientFor(ctx.tenant)

  const heartbeat = await db.edgeHubHeartbeat.findFirst({
    where: { siteId },
    orderBy: { lastSeenAt: 'desc' },
  })

  if (!heartbeat) return null

  // 判斷是否超時
  const timeSinceLastHeartbeat = Date.now() - heartbeat.lastSeenAt.getTime()
  const status = timeSinceLastHeartbeat > HEARTBEAT_TIMEOUT_MS ? 'OFFLINE' :
                 timeSinceLastHeartbeat > HEARTBEAT_STALE_MS ? 'DEGRADED' :
                 heartbeat.connectionStatus

  return {
    ...heartbeat,
    connectionStatus: status,
    timeSinceLastHeartbeat,
  }
}

export async function getHeartbeatHistory(ctx: AdminContext, siteId: string, limit = 50) {
  const db = clientFor(ctx.tenant)

  const heartbeats = await db.edgeHubHeartbeat.findMany({
    where: { siteId },
    orderBy: { lastSeenAt: 'desc' },
    take: limit,
  })

  return heartbeats.map(h => ({
    ...h,
    timeSinceLastHeartbeat: Date.now() - h.lastSeenAt.getTime(),
  }))
}

export async function getEdgeStatus(ctx: AdminContext, venueId: string) {
  const db = clientFor(ctx.tenant)

  // 獲取該場館最新的 LIVE 和 SIMULATOR heartbeat
  const liveHeartbeat = await db.edgeHubHeartbeat.findFirst({
    where: { venueId, siteId: { endsWith: '-LIVE' } },
    orderBy: { lastSeenAt: 'desc' },
  })

  const simHeartbeat = await db.edgeHubHeartbeat.findFirst({
    where: { venueId, siteId: { endsWith: '-SIMULATOR' } },
    orderBy: { lastSeenAt: 'desc' },
  })

  const getStatus = (hb: typeof liveHeartbeat) => {
    if (!hb) return 'NOT_CONFIGURED'
    const timeSince = Date.now() - hb.lastSeenAt.getTime()
    if (timeSince > HEARTBEAT_TIMEOUT_MS) return 'OFFLINE'
    if (timeSince > HEARTBEAT_STALE_MS) return 'DEGRADED'
    return hb.connectionStatus
  }

  return {
    liveStatus: getStatus(liveHeartbeat),
    liveHeartbeat,
    simulatorStatus: getStatus(simHeartbeat),
    simulatorHeartbeat: simHeartbeat,
  }
}
