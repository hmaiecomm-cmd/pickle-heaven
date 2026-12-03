/**
 * IoT Watchdog 監控服務
 *
 * 定期檢測所有 Hub 的心跳，自動標記離線
 * 應通過 Cron Job 定期執行（建議每 30 秒）
 */

import { db } from '~/lib/db'
import { IoTHubRegistry } from '~/server/iot-hub-registration'
import { logger } from '~/lib/logger'

export class IoTWatchdog {
  /**
   * 執行完整的 Hub 監控檢查
   *
   * 1. 查詢所有已註冊的 Hub
   * 2. 檢查每個 Hub 是否在線
   * 3. 更新狀態（ONLINE → OFFLINE，OFFLINE → ONLINE）
   * 4. 建立或解決 Watchdog 告警
   */
  static async checkAllHubs(): Promise<{
    checked: number
    online: number
    offline: number
    statusChanged: number
  }> {
    const stats = {
      checked: 0,
      online: 0,
      offline: 0,
      statusChanged: 0,
    }

    try {
      // 1. 取得所有已註冊的 Hub（按場館分組）
      const heartbeats = await db.query.HubHeartbeat.findMany({
        distinct: ['venueId'],
      })

      const venues = new Set(heartbeats.map(h => h.venueId))

      // 2. 對每個場館進行檢查
      for (const venueId of venues) {
        const venue = await db.query.Venue.findFirst({
          where: { id: venueId },
        })

        if (!venue) continue

        // 取得該場館的超時設定
        const timeoutSeconds = venue.heartbeatTimeoutSeconds || 30

        // 3. 檢查該場館所有 Hub
        const venueHeartbeats = await db.query.HubHeartbeat.findMany({
          where: { venueId },
        })

        for (const heartbeat of venueHeartbeats) {
          stats.checked++

          // 檢查是否在線
          const isOnline = await IoTHubRegistry.isHubOnline(
            venueId,
            heartbeat.courtName,
            timeoutSeconds
          )

          if (isOnline) {
            stats.online++

            // 如果之前是離線，現在恢復上線
            if (heartbeat.connectionStatus !== 'ONLINE') {
              await IoTHubRegistry.markHubOnline(
                venueId,
                heartbeat.courtName
              )
              stats.statusChanged++

              logger.info('Hub came back online', {
                venueId,
                courtName: heartbeat.courtName,
                hubId: heartbeat.id,
              })
            }
          } else {
            stats.offline++

            // 如果之前是在線，現在標記為離線
            if (heartbeat.connectionStatus === 'ONLINE') {
              const ageSeconds =
                (Date.now() - new Date(heartbeat.lastSeenAt).getTime()) / 1000

              await IoTHubRegistry.markHubOffline(
                venueId,
                heartbeat.courtName,
                `No heartbeat for ${Math.round(ageSeconds)} seconds (timeout: ${timeoutSeconds}s)`
              )
              stats.statusChanged++

              logger.warn('Hub went offline', {
                venueId,
                courtName: heartbeat.courtName,
                hubId: heartbeat.id,
                ageSeconds,
                timeoutSeconds,
              })
            }
          }
        }
      }

      logger.info('Watchdog check completed', stats)
      return stats
    } catch (error) {
      logger.error('Watchdog check failed', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      })

      return stats
    }
  }

  /**
   * 清理過期的 Watchdog 告警
   *
   * 移除已解決且超過 7 天的告警
   */
  static async cleanupOldAlerts(): Promise<number> {
    try {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)

      // 查找需要清理的告警
      const alertsToDelete = await db.query.WatchdogAlert.findMany({
        where: {
          status: 'RESOLVED',
          resolvedAt: {
            lt: sevenDaysAgo,
          },
        },
      })

      const count = alertsToDelete.length

      if (count > 0) {
        // 批量刪除
        for (const alert of alertsToDelete) {
          await db.delete('WatchdogAlert', {
            where: { id: alert.id },
          })
        }

        logger.info('Cleaned up old Watchdog alerts', { count })
      }

      return count
    } catch (error) {
      logger.error('Watchdog alert cleanup failed', {
        error: error instanceof Error ? error.message : String(error),
      })

      return 0
    }
  }

  /**
   * 生成 Watchdog 狀態報告
   */
  static async generateReport(): Promise<{
    timestamp: string
    totalVenues: number
    totalHubs: number
    onlineHubs: number
    offlineHubs: number
    pendingAlerts: number
    venueStatus: Array<{
      venueId: string
      venueName: string
      hubCount: number
      onlineCount: number
      offlineCount: number
      alerts: number
    }>
  }> {
    try {
      const venues = await db.query.Venue.findMany()

      const venueStatus = []
      let totalHubs = 0
      let onlineHubs = 0
      let offlineHubs = 0
      let pendingAlerts = 0

      for (const venue of venues) {
        const heartbeats = await db.query.HubHeartbeat.findMany({
          where: { venueId: venue.id },
        })

        const onlineCount = heartbeats.filter(
          h => h.connectionStatus === 'ONLINE'
        ).length
        const offlineCount = heartbeats.length - onlineCount

        const alerts = await db.query.WatchdogAlert.findMany({
          where: {
            venueId: venue.id,
            status: 'PENDING',
          },
        })

        venueStatus.push({
          venueId: venue.id,
          venueName: venue.name,
          hubCount: heartbeats.length,
          onlineCount,
          offlineCount,
          alerts: alerts.length,
        })

        totalHubs += heartbeats.length
        onlineHubs += onlineCount
        offlineHubs += offlineCount
        pendingAlerts += alerts.length
      }

      return {
        timestamp: new Date().toISOString(),
        totalVenues: venues.length,
        totalHubs,
        onlineHubs,
        offlineHubs,
        pendingAlerts,
        venueStatus,
      }
    } catch (error) {
      logger.error('Report generation failed', {
        error: error instanceof Error ? error.message : String(error),
      })

      return {
        timestamp: new Date().toISOString(),
        totalVenues: 0,
        totalHubs: 0,
        onlineHubs: 0,
        offlineHubs: 0,
        pendingAlerts: 0,
        venueStatus: [],
      }
    }
  }
}

export { IoTWatchdog }
