/**
 * IoT Hub 自動註冊與管理服務
 *
 * 核心概念：地端 PC 定期發送 Heartbeat，自動更新在雲端的註冊資訊
 * 不再依賴固定 IP，支持浮動 IP 與動態網絡環境
 */

import { db } from '~/lib/db'
import { generateId } from 'cuid'
import crypto from 'crypto'

export interface HeartbeatPayload {
  CreateDate: string // YYYY-MM-DD
  CreateTime: string // HH:mm:ss
  CourtName: string
  SequenceNumber: bigint
}

export interface HeartbeatRequest {
  venueId: string
  courtName: string
  hubId?: string
  publicAddress: string | null // 地端 PC 的公網或局域網 IP
  sourcePort?: number // 地端 API 監聽的 Port（預設 2000）
  payload: HeartbeatPayload
}

export interface HeartbeatResult {
  success: boolean
  hubId: string
  status: 'ONLINE' | 'REGISTERED' | 'UPDATED'
  message: string
  registrationKey?: string
}

/**
 * Hub 註冊與狀態管理
 */
export class IoTHubRegistry {
  /**
   * 處理地端 PC 的 Heartbeat
   *
   * 1. 驗證場館和球場
   * 2. 檢查或創建 Hub 註冊
   * 3. 更新連線資訊和時間戳
   * 4. 返回成功確認
   */
  static async handleHeartbeat(
    request: HeartbeatRequest
  ): Promise<HeartbeatResult> {
    try {
      // 1. 驗證場館存在
      const venue = await db.query.Venue.findFirst({
        where: { id: request.venueId },
      })

      if (!venue) {
        return {
          success: false,
          hubId: '',
          status: 'ONLINE',
          message: `Venue not found: ${request.venueId}`,
        }
      }

      // 2. 檢查是否已存在 Hub 註冊
      let hubId = request.hubId || this.generateHubId(venue.id, request.courtName)

      const existingHeartbeat = await db.query.HubHeartbeat.findFirst({
        where: {
          venueId: request.venueId,
          courtName: request.courtName,
        },
        orderBy: { lastSeenAt: 'desc' },
      })

      // 3. 建立或更新 Hub Heartbeat 記錄
      const now = new Date()
      let registrationKey: string | undefined

      if (existingHeartbeat) {
        // 更新現有記錄
        await db.update('HubHeartbeat', {
          where: { id: existingHeartbeat.id },
          data: {
            publicAddress: request.publicAddress,
            sourcePort: request.sourcePort || 2000,
            lastSeenAt: now,
            connectionStatus: 'ONLINE',
            currentTime: BigInt(Date.now()),
            sequenceNumber: request.payload.SequenceNumber,
            updatedAt: now,
          },
        })

        hubId = existingHeartbeat.id
      } else {
        // 創建新的 Hub 註冊
        registrationKey = this.generateRegistrationKey(venue.id, request.courtName)

        const newHeartbeat = await db.insert('HubHeartbeat', {
          id: generateId(),
          venueId: request.venueId,
          courtName: request.courtName,
          hubId,
          publicAddress: request.publicAddress,
          sourcePort: request.sourcePort || 2000,
          lastSeenAt: now,
          connectionStatus: 'ONLINE',
          currentTime: BigInt(Date.now()),
          sequenceNumber: request.payload.SequenceNumber,
          disconnectionCount: 0,
          lastOnlineAt: now,
          createdAt: now,
          updatedAt: now,
        })

        // 保存註冊金鑰到 Venue
        await db.update('Venue', {
          where: { id: request.venueId },
          data: {
            hubRegistrationKey: registrationKey,
            iotTarget: 'LIVE', // 標記為已連接真實 Hub
          },
        })
      }

      return {
        success: true,
        hubId,
        status: existingHeartbeat ? 'UPDATED' : 'REGISTERED',
        message: existingHeartbeat
          ? `Hub ${hubId} updated at ${now.toISOString()}`
          : `Hub ${hubId} registered successfully`,
        registrationKey,
      }
    } catch (error) {
      return {
        success: false,
        hubId: '',
        status: 'ONLINE',
        message: `Heartbeat handling error: ${error instanceof Error ? error.message : String(error)}`,
      }
    }
  }

  /**
   * 檢查 Hub 是否在線
   */
  static async isHubOnline(
    venueId: string,
    courtName: string,
    timeoutSeconds: number = 30
  ): Promise<boolean> {
    const heartbeat = await db.query.HubHeartbeat.findFirst({
      where: {
        venueId,
        courtName,
      },
      orderBy: { lastSeenAt: 'desc' },
    })

    if (!heartbeat) {
      return false
    }

    const lastSeenMs = new Date(heartbeat.lastSeenAt).getTime()
    const nowMs = Date.now()
    const ageSeconds = (nowMs - lastSeenMs) / 1000

    return ageSeconds < timeoutSeconds
  }

  /**
   * 取得 Hub 連線資訊
   */
  static async getHubAddress(
    venueId: string,
    courtName: string
  ): Promise<{ address: string | null; port: number } | null> {
    const heartbeat = await db.query.HubHeartbeat.findFirst({
      where: {
        venueId,
        courtName,
      },
      orderBy: { lastSeenAt: 'desc' },
    })

    if (!heartbeat) {
      return null
    }

    return {
      address: heartbeat.publicAddress,
      port: heartbeat.sourcePort || 2000,
    }
  }

  /**
   * 生成 Hub ID（唯一識別符）
   */
  private static generateHubId(venueId: string, courtName: string): string {
    return `HUB-${venueId.substring(0, 8)}-${courtName.replace(/\s+/g, '-').toLowerCase()}`
  }

  /**
   * 生成註冊金鑰（用於驗證）
   */
  private static generateRegistrationKey(venueId: string, courtName: string): string {
    const data = `${venueId}-${courtName}-${Date.now()}`
    return crypto.createHash('sha256').update(data).digest('hex')
  }

  /**
   * 標記 Hub 離線（Watchdog 檢測到無心跳）
   */
  static async markHubOffline(
    venueId: string,
    courtName: string,
    reason: string = 'No heartbeat detected'
  ): Promise<void> {
    const heartbeat = await db.query.HubHeartbeat.findFirst({
      where: {
        venueId,
        courtName,
      },
      orderBy: { lastSeenAt: 'desc' },
    })

    if (heartbeat && heartbeat.connectionStatus === 'ONLINE') {
      await db.update('HubHeartbeat', {
        where: { id: heartbeat.id },
        data: {
          connectionStatus: 'OFFLINE',
          lastOfflineAt: new Date(),
          disconnectionCount: (heartbeat.disconnectionCount || 0) + 1,
        },
      })

      // 發送告警
      await this.createWatchdogAlert(
        venueId,
        courtName,
        'OFFLINE',
        'error',
        reason
      )
    }
  }

  /**
   * 標記 Hub 恢復上線
   */
  static async markHubOnline(
    venueId: string,
    courtName: string
  ): Promise<void> {
    const heartbeat = await db.query.HubHeartbeat.findFirst({
      where: {
        venueId,
        courtName,
      },
      orderBy: { lastSeenAt: 'desc' },
    })

    if (heartbeat && heartbeat.connectionStatus !== 'ONLINE') {
      await db.update('HubHeartbeat', {
        where: { id: heartbeat.id },
        data: {
          connectionStatus: 'ONLINE',
          lastOnlineAt: new Date(),
        },
      })

      // 解決告警
      const alert = await db.query.WatchdogAlert.findFirst({
        where: {
          venueId,
          courtName,
          status: { in: ['PENDING', 'ACKNOWLEDGED'] },
        },
        orderBy: { occurredAt: 'desc' },
      })

      if (alert) {
        await db.update('WatchdogAlert', {
          where: { id: alert.id },
          data: {
            status: 'RESOLVED',
            resolvedAt: new Date(),
          },
        })
      }
    }
  }

  /**
   * 建立 Watchdog 告警
   */
  private static async createWatchdogAlert(
    venueId: string,
    courtName: string,
    status: string,
    severity: string,
    description: string
  ): Promise<void> {
    // 檢查是否已有未解決的相同告警
    const existingAlert = await db.query.WatchdogAlert.findFirst({
      where: {
        venueId,
        courtName,
        alertType: 'HUB_OFFLINE',
        status: { in: ['PENDING', 'ACKNOWLEDGED'] },
      },
    })

    if (!existingAlert) {
      await db.insert('WatchdogAlert', {
        id: generateId(),
        venueId,
        courtName,
        alertType: 'HUB_OFFLINE',
        status: 'PENDING',
        severity: severity as any, // HEALTHY, DEGRADED, OFFLINE, ERROR
        description,
        occurredAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    }
  }

  /**
   * 獲取場館的所有 Hub 狀態
   */
  static async getVenueHubStatus(venueId: string): Promise<
    Array<{
      courtName: string
      status: string
      lastSeen: Date | null
      address: string | null
      port: number
    }>
  > {
    const heartbeats = await db.query.HubHeartbeat.findMany({
      where: { venueId },
      orderBy: { courtName: 'asc' },
    })

    return heartbeats.map(hb => ({
      courtName: hb.courtName,
      status: hb.connectionStatus,
      lastSeen: hb.lastSeenAt,
      address: hb.publicAddress,
      port: hb.sourcePort || 2000,
    }))
  }
}

export { IoTHubRegistry }
