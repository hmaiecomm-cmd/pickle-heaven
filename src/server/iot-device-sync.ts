/**
 * IoT 設備狀態同步服務
 *
 * 處理 dostatus 回應與狀態異動事件記錄
 * - 更新設備最新狀態
 * - 記錄狀態歷史
 * - 偵測狀態不一致（commanded ≠ actual）
 * - 建立異常事件
 */

import { db } from '~/lib/db'
import { generateId } from 'cuid'
import { logger } from '~/lib/logger'

export interface ChannelStatus {
  EquipmentName: string
  EquipmentTag?: string
  Status: 'ON' | 'OFF'
  Value: number
  UpdatedTime: bigint
}

export interface DostatusResponse {
  DataArray: ChannelStatus[]
  SequenceNumber?: bigint
}

/**
 * 設備狀態同步
 */
export class IoTDeviceSync {
  /**
   * 處理 dostatus 回應並記錄狀態異動
   */
  static async handleDostatusResponse(
    venueId: string,
    courtName: string,
    equipmentCode: string,
    response: DostatusResponse
  ): Promise<void> {
    try {
      const now = new Date()

      // 1. 為每個通道更新狀態
      for (const channel of response.DataArray) {
        await this.updateChannelState(
          venueId,
          courtName,
          equipmentCode,
          channel,
          now
        )
      }

      logger.info('Dostatus processed', {
        venueId,
        courtName,
        equipmentCode,
        channelCount: response.DataArray.length,
      })
    } catch (error) {
      logger.error('Dostatus processing failed', {
        error: error instanceof Error ? error.message : String(error),
        venueId,
        courtName,
      })
    }
  }

  /**
   * 更新單個通道狀態並檢測異常
   */
  private static async updateChannelState(
    venueId: string,
    courtName: string,
    equipmentCode: string,
    channel: ChannelStatus,
    timestamp: Date
  ): Promise<void> {
    // 1. 查詢對應的 Circuit（通過 equipmentCode 與 channel）
    const circuit = await db.query.Circuit.findFirst({
      where: {
        venueId,
        equipmentCode,
      },
    })

    if (!circuit) {
      logger.debug('Circuit not found', {
        equipmentCode,
        channel: channel.EquipmentName,
      })
      return
    }

    // 2. 取得前一個狀態
    const previousHistory = await db.query.DeviceStatusHistory.findFirst({
      where: {
        circuitId: circuit.id,
      },
      orderBy: { recordedAt: 'desc' },
    })

    const previousState = previousHistory?.currentState

    // 3. 狀態是否改變？
    const stateChanged = previousState !== channel.Status

    // 4. 記錄狀態歷史
    await db.insert('DeviceStatusHistory', {
      id: generateId(),
      venueId,
      circuitId: circuit.id,
      courtName,
      equipmentCode,
      channel: channel.EquipmentName,
      previousState: previousState,
      currentState: channel.Status,
      actualValue: channel.Value,
      recordedAt: timestamp,
      source: 'dostatus',
    })

    // 5. 檢測不一致（commanded ≠ actual）
    if (circuit.expectedState && circuit.expectedState !== channel.Status) {
      await this.createMismatchEvent(
        venueId,
        circuit.id,
        channel.EquipmentName,
        circuit.expectedState,
        channel.Status,
        timestamp
      )
    }

    // 6. 如果狀態改變，建立事件
    if (stateChanged) {
      await db.insert('ControlEvent', {
        id: generateId(),
        venueId,
        circuitId: circuit.id,
        eventType: 'STATUS_MISMATCH', // 或 DEVICE_ONLINE / DEVICE_OFFLINE
        description: `${channel.EquipmentName} changed from ${previousState} to ${channel.Status}`,
        occurredAt: timestamp,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
    }

    // 7. 更新 Circuit 表的實際狀態
    await db.update('Circuit', {
      where: { id: circuit.id },
      data: {
        actualState: channel.Status,
        lastDeviceReport: timestamp,
      },
    })
  }

  /**
   * 檢測並記錄 commanded ≠ actual 不一致
   */
  private static async createMismatchEvent(
    venueId: string,
    circuitId: string,
    channelName: string,
    commandedState: string,
    actualState: string,
    timestamp: Date
  ): Promise<void> {
    // 檢查是否已有未解決的相同不一致
    const existingAnomaly = await db.query.DeviceAnomaly.findFirst({
      where: {
        circuitId,
        type: 'state_mismatch',
        status: 'pending',
      },
    })

    if (!existingAnomaly) {
      await db.insert('DeviceAnomaly', {
        id: generateId(),
        circuitId,
        type: 'state_mismatch',
        severity: 'warning',
        status: 'pending',
        occurredAt: timestamp,
        lastReportedAt: timestamp,
        notes: `${channelName}: commanded=${commandedState}, actual=${actualState}`,
        createdAt: timestamp,
        updatedAt: timestamp,
      })

      logger.warn('State mismatch detected', {
        circuitId,
        channelName,
        commanded: commandedState,
        actual: actualState,
      })
    }
  }

  /**
   * 查詢設備狀態歷史
   */
  static async getStatusHistory(
    circuitId: string,
    limit: number = 100
  ): Promise<
    Array<{
      timestamp: Date
      previousState: string | null
      currentState: string | null
      source: string
    }>
  > {
    const history = await db.query.DeviceStatusHistory.findMany({
      where: { circuitId },
      orderBy: { recordedAt: 'desc' },
      take: limit,
    })

    return history.map(h => ({
      timestamp: h.recordedAt,
      previousState: h.previousState,
      currentState: h.currentState,
      source: h.source,
    }))
  }
}

export { IoTDeviceSync }
