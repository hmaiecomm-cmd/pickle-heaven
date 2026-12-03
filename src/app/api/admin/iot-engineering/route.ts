import { pagePermission } from '@/lib/admin-auth'
import { clientFor } from '@/lib/db'
import { getLatestHeartbeat, getHeartbeatHistory } from '@/server/iot/heartbeat-service'
import { getApiLogs, getApiStats } from '@/server/iot/api-log-service'
import { getLatestDeviceStatus } from '@/server/iot/device-status-service'
import { getCommandStats } from '@/server/iot/command-history-service'
import { getSyncStats } from '@/server/iot/lockcode-sync-service'
import { siteIdFor } from '@/server/iot/site-id'

/**
 * IoT 工程測試 API
 * - GET ?view=venues - 獲取場館列表
 * - GET ?view=heartbeat&siteId=xxx - 獲取心跳狀態
 * - GET ?view=api-logs&siteId=xxx - 獲取 API 日誌
 * - GET ?view=stats&siteId=xxx - 獲取統計信息
 */

export async function GET(request: Request) {
  const ctx = await pagePermission('device')
  if (ctx === 'forbidden') {
    return Response.json({ error: '無權限' }, { status: 403 })
  }

  const url = new URL(request.url)
  const view = url.searchParams.get('view') || 'venues'
  const siteId = url.searchParams.get('siteId')
  const limit = Math.min(parseInt(url.searchParams.get('limit') || '50'), 500)

  const db = clientFor(ctx.tenant)

  try {
    if (view === 'venues') {
      // 獲取所有場館列表
      const venues = await db.venue.findMany({
        where: { siteCode: { not: null }, ...(ctx.venueId ? { id: ctx.venueId } : {}) },
        select: { id: true, name: true, siteCode: true, iotTarget: true },
        orderBy: { name: 'asc' },
      })

      return Response.json({ venues })
    }

    if (!siteId) {
      return Response.json({ error: 'siteId required' }, { status: 400 })
    }

    if (view === 'heartbeat') {
      const heartbeat = await getLatestHeartbeat(ctx, siteId)
      const history = await getHeartbeatHistory(ctx, siteId, 20)
      return Response.json({ heartbeat, history })
    }

    if (view === 'api-logs') {
      const logs = await getApiLogs(ctx, siteId, { limit })
      const stats = await getApiStats(ctx, siteId)
      return Response.json({ logs, stats })
    }

    if (view === 'stats') {
      const heartbeat = await getLatestHeartbeat(ctx, siteId)
      const apiStats = await getApiStats(ctx, siteId)
      const commandStats = await getCommandStats(ctx, siteId)
      const lockcodeStats = await getSyncStats(ctx, siteId)

      return Response.json({
        heartbeat,
        apiStats,
        commandStats,
        lockcodeStats,
      })
    }

    return Response.json({ error: 'Unknown view' }, { status: 400 })
  } catch (error) {
    console.error('IoT Engineering API error:', error)
    return Response.json({ error: (error as Error).message }, { status: 500 })
  }
}
