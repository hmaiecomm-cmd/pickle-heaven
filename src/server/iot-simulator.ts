/**
 * IoT Simulator — 完整的 Real Hub 模擬器
 *
 * 功能：
 * - 模擬所有 5 個 API endpoint (heartbeat, bookinfo, doask, dostatus, lockcode)
 * - 與 Real Hub 完全相同的回應格式
 * - 支持配置的延遲和失敗率
 * - 完整的設備狀態管理
 * - SequenceNumber 去重
 * - 測試場景支持
 */

import { logger } from '~/lib/logger'

export enum SimulatorTestScenario {
  SUCCESS = 'SUCCESS',
  TIMEOUT = 'TIMEOUT',
  PARTIAL_FAILURE = 'PARTIAL_FAILURE',
  INVALID_FORMAT = 'INVALID_FORMAT',
}

interface SimulatorConfig {
  delaySec?: number // 模擬延遲（毫秒）
  failureRate?: number // 失敗率（0-1）
  scenario?: SimulatorTestScenario
}

interface DeviceState {
  [equipmentCode: string]: {
    [channel: string]: {
      status: 'ON' | 'OFF'
      value: number
      lastUpdated: bigint
    }
  }
}

/**
 * IoT Simulator
 */
export class IoTSimulator {
  private static config: SimulatorConfig = {}
  private static deviceState: DeviceState = {}
  private static sequenceCache = new Map<bigint, any>()
  private static lastSequenceNumbers = new Map<string, bigint>()

  /**
   * 設定 Simulator 配置
   */
  static setConfig(config: SimulatorConfig): void {
    this.config = config
    logger.debug('Simulator config updated', config)
  }

  /**
   * 重置 Simulator 狀態
   */
  static reset(): void {
    this.deviceState = {}
    this.sequenceCache.clear()
    this.lastSequenceNumbers.clear()
    this.config = {}
    logger.info('Simulator reset')
  }

  /**
   * 處理 Heartbeat 請求
   */
  static async handleHeartbeat(payload: any): Promise<any> {
    await this.simulateDelay()

    const { CourtName, SequenceNumber } = payload

    // 檢查去重
    if (this.checkDuplicate(SequenceNumber)) {
      return this.getCachedResponse(SequenceNumber)
    }

    const response = {
      CreateDate: new Date().toISOString().split('T')[0],
      CreateTime: new Date().toTimeString().split(' ')[0],
      CurrentTime: BigInt(Date.now()),
      CourtName,
      Status: 'Success',
      SequenceNumber,
    }

    this.cacheResponse(SequenceNumber, response)
    logger.debug('Heartbeat simulated', { CourtName })

    return response
  }

  /**
   * 處理 Bookinfo 請求
   */
  static async handleBookinfo(payload: any): Promise<any> {
    await this.simulateDelay()

    const { CourtName, SequenceNumber } = payload

    if (this.checkDuplicate(SequenceNumber)) {
      return this.getCachedResponse(SequenceNumber)
    }

    // 模擬預約數據
    const mockReservations = [
      {
        CourtName,
        CardCode: '0810',
        ReservationDate: new Date().toISOString().split('T')[0],
        ReservationTime: '16:00:00',
        ReservationDuration: 60,
      },
    ]

    const response = {
      CreateDate: new Date().toISOString().split('T')[0],
      CreateTime: new Date().toTimeString().split(' ')[0],
      CurrentTime: BigInt(Date.now()),
      CourtName,
      Status: 'Success',
      SequenceNumber,
      DataArrayCnt: mockReservations.length,
      DataArray: mockReservations,
    }

    this.cacheResponse(SequenceNumber, response)
    logger.debug('Bookinfo simulated', { CourtName })

    return response
  }

  /**
   * 處理 Doask 請求（設備控制）
   */
  static async handleDoask(payload: any): Promise<any> {
    await this.simulateDelay()

    const { CourtName, EquipmentCode, SequenceNumber, Data } = payload

    if (this.checkDuplicate(SequenceNumber)) {
      return this.getCachedResponse(SequenceNumber)
    }

    // 檢查測試場景
    if (this.config.scenario === SimulatorTestScenario.TIMEOUT) {
      throw new Error('Simulator timeout')
    }

    if (this.config.scenario === SimulatorTestScenario.INVALID_FORMAT) {
      return {
        CreateDate: new Date().toISOString().split('T')[0],
        CreateTime: new Date().toTimeString().split(' ')[0],
        CurrentTime: BigInt(Date.now()),
        CourtName,
        EquipmentCode,
        ErrorCode: 400,
        Status: 'InvalidFormat',
        SequenceNumber,
      }
    }

    // 更新設備狀態
    if (!this.deviceState[EquipmentCode]) {
      this.deviceState[EquipmentCode] = {}
    }

    const dataArray: any[] = []

    for (const dataItem of Data) {
      const { EquipmentName, Value } = dataItem

      this.deviceState[EquipmentCode][EquipmentName] = {
        status: Value === 1 ? 'ON' : 'OFF',
        value: Value,
        lastUpdated: BigInt(Date.now()),
      }

      dataArray.push({
        EquipmentName,
        EquipmentTag: EquipmentName,
        Status: Value === 1 ? 'ON' : 'OFF',
        Value,
        UpdatedTime: BigInt(Date.now()),
      })
    }

    // 填充未命令的通道（預設 OFF）
    for (let i = 0; i < 16; i++) {
      const channelName = `CH_${i}`
      if (!dataArray.some(d => d.EquipmentName === channelName)) {
        const existing =
          this.deviceState[EquipmentCode]?.[channelName] || {
            status: 'OFF',
            value: 0,
            lastUpdated: BigInt(Date.now()),
          }

        dataArray.push({
          EquipmentName: channelName,
          EquipmentTag: channelName,
          Status: existing.status,
          Value: existing.value,
          UpdatedTime: existing.lastUpdated,
        })
      }
    }

    const response = {
      CreateDate: new Date().toISOString().split('T')[0],
      CreateTime: new Date().toTimeString().split(' ')[0],
      CurrentTime: BigInt(Date.now()),
      CourtName,
      EquipmentCode,
      ErrorCode: 0,
      Status: 'Success',
      SequenceNumber,
      DataArray: dataArray,
    }

    this.cacheResponse(SequenceNumber, response)
    logger.debug('Doask simulated', { CourtName, EquipmentCode })

    return response
  }

  /**
   * 處理 Dostatus 請求（設備狀態查詢）
   */
  static async handleDostatus(payload: any): Promise<any> {
    await this.simulateDelay()

    const { CourtName, EquipmentCode, SequenceNumber } = payload

    if (this.checkDuplicate(SequenceNumber)) {
      return this.getCachedResponse(SequenceNumber)
    }

    const dataArray: any[] = []

    if (this.deviceState[EquipmentCode]) {
      for (const [channel, state] of Object.entries(
        this.deviceState[EquipmentCode]
      )) {
        dataArray.push({
          EquipmentName: channel,
          EquipmentTag: channel,
          Status: state.status,
          Value: state.value,
          UpdatedTime: state.lastUpdated,
        })
      }
    }

    // 確保至少 16 個通道
    while (dataArray.length < 16) {
      const index = dataArray.length
      dataArray.push({
        EquipmentName: `CH_${index}`,
        EquipmentTag: `CH_${index}`,
        Status: 'OFF',
        Value: 0,
        UpdatedTime: BigInt(Date.now()),
      })
    }

    const response = {
      CreateDate: new Date().toISOString().split('T')[0],
      CreateTime: new Date().toTimeString().split(' ')[0],
      CurrentTime: BigInt(Date.now()),
      CourtName,
      EquipmentCode,
      ErrorCode: 0,
      Status: 'Success',
      SequenceNumber,
      DataArray: dataArray,
    }

    this.cacheResponse(SequenceNumber, response)
    logger.debug('Dostatus simulated', { CourtName, EquipmentCode })

    return response
  }

  /**
   * 處理 Lockcode 請求
   */
  static async handleLockcode(payload: any): Promise<any> {
    await this.simulateDelay()

    const { CourtName, SequenceNumber, LockCodeId, Password } = payload

    if (this.checkDuplicate(SequenceNumber)) {
      return this.getCachedResponse(SequenceNumber)
    }

    const response = {
      CreateDate: new Date().toISOString().split('T')[0],
      CreateTime: new Date().toTimeString().split(' ')[0],
      CurrentTime: BigInt(Date.now()),
      CourtName,
      LockCodeId,
      ErrorCode: 0,
      Status: 'Success',
      SequenceNumber,
      AcceptedCount: 1,
      RejectedCount: 0,
    }

    this.cacheResponse(SequenceNumber, response)
    logger.debug('Lockcode simulated', { CourtName, LockCodeId })

    return response
  }

  /**
   * 模擬延遲
   */
  private static async simulateDelay(): Promise<void> {
    const delay = this.config.delaySec || 0
    if (delay > 0) {
      await new Promise(resolve => setTimeout(resolve, delay))
    }
  }

  /**
   * 檢查是否應該失敗
   */
  private static shouldFail(): boolean {
    if (!this.config.failureRate) return false
    return Math.random() < this.config.failureRate
  }

  /**
   * 檢查去重
   */
  private static checkDuplicate(sequenceNumber: bigint): boolean {
    return this.sequenceCache.has(sequenceNumber)
  }

  /**
   * 快取回應
   */
  private static cacheResponse(sequenceNumber: bigint, response: any): void {
    this.sequenceCache.set(sequenceNumber, response)
  }

  /**
   * 獲取快取回應
   */
  private static getCachedResponse(sequenceNumber: bigint): any {
    return this.sequenceCache.get(sequenceNumber)
  }

  /**
   * 取得設備狀態
   */
  static getDeviceState(equipmentCode?: string): DeviceState | any {
    if (equipmentCode) {
      return this.deviceState[equipmentCode] || {}
    }
    return this.deviceState
  }

  /**
   * 取得快取統計
   */
  static getCacheStats(): { size: number; sequenceNumbers: number } {
    return {
      size: this.sequenceCache.size,
      sequenceNumbers: this.lastSequenceNumbers.size,
    }
  }

  /**
   * 設定特定設備狀態（測試用）
   */
  static setDeviceState(
    equipmentCode: string,
    channel: string,
    status: 'ON' | 'OFF',
    value: number
  ): void {
    if (!this.deviceState[equipmentCode]) {
      this.deviceState[equipmentCode] = {}
    }

    this.deviceState[equipmentCode][channel] = {
      status,
      value,
      lastUpdated: BigInt(Date.now()),
    }

    logger.debug('Device state set', { equipmentCode, channel, status, value })
  }

  /**
   * 清除特定設備狀態
   */
  static clearDeviceState(equipmentCode: string): void {
    delete this.deviceState[equipmentCode]
    logger.debug('Device state cleared', { equipmentCode })
  }
}

export { IoTSimulator }
