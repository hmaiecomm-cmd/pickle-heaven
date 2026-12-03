/**
 * IoT Simulator Adapter
 *
 * 連接 Broker 與 Simulator
 * 轉換 BrokerRequest 為 Simulator API 呼叫
 */

import { logger } from '~/lib/logger'
import { BrokerRequest, BrokerResponse, IoTApiEndpoint } from '~/server/iot-broker'
import { IoTSimulator } from '~/server/iot-simulator'

export class SimulatorAdapter {
  /**
   * 執行 Simulator API 呼叫
   */
  static async call(request: BrokerRequest): Promise<BrokerResponse> {
    try {
      const startTime = Date.now()

      // 1. 根據 endpoint 路由
      let responseData: any

      switch (request.endpoint) {
        case IoTApiEndpoint.HEARTBEAT:
          responseData = await IoTSimulator.handleHeartbeat({
            CreateDate: request.payload.CreateDate,
            CreateTime: request.payload.CreateTime,
            CourtName: request.payload.CourtName,
            SequenceNumber: request.payload.SequenceNumber,
          })
          break

        case IoTApiEndpoint.BOOKINFO:
          responseData = await IoTSimulator.handleBookinfo({
            CreateDate: request.payload.CreateDate,
            CreateTime: request.payload.CreateTime,
            CourtName: request.payload.CourtName,
            SequenceNumber: request.payload.SequenceNumber,
          })
          break

        case IoTApiEndpoint.DOASK:
          responseData = await IoTSimulator.handleDoask({
            CreateDate: request.payload.CreateDate,
            CreateTime: request.payload.CreateTime,
            CourtName: request.payload.CourtName,
            EquipmentCode: request.payload.EquipmentCode,
            SequenceNumber: request.payload.SequenceNumber,
            Data: request.payload.Data,
          })
          break

        case IoTApiEndpoint.DOSTATUS:
          responseData = await IoTSimulator.handleDostatus({
            CreateDate: request.payload.CreateDate,
            CreateTime: request.payload.CreateTime,
            CourtName: request.payload.CourtName,
            EquipmentCode: request.payload.EquipmentCode,
            SequenceNumber: request.payload.SequenceNumber,
          })
          break

        case IoTApiEndpoint.LOCKCODE:
          responseData = await IoTSimulator.handleLockcode({
            CreateDate: request.payload.CreateDate,
            CreateTime: request.payload.CreateTime,
            CourtName: request.payload.CourtName,
            SequenceNumber: request.payload.SequenceNumber,
            LockCodeId: request.payload.LockCodeId,
            Password: request.payload.Password,
          })
          break

        default:
          throw new Error(`Unknown endpoint: ${request.endpoint}`)
      }

      const duration = Date.now() - startTime

      // 2. 檢查回應中的 ErrorCode
      const isSuccess =
        !responseData.ErrorCode || responseData.ErrorCode === 0

      logger.debug('Simulator call completed', {
        endpoint: request.endpoint,
        courtName: request.courtName,
        success: isSuccess,
        duration,
      })

      // 3. 返回 BrokerResponse 格式
      return {
        success: isSuccess,
        status: responseData.Status || 'Success',
        httpStatus: isSuccess ? 200 : 400,
        errorCode: responseData.ErrorCode,
        data: responseData,
        duration,
        sequenceNumber: request.sequenceNumber,
      }
    } catch (error) {
      logger.error('Simulator call failed', {
        error: error instanceof Error ? error.message : String(error),
        endpoint: request.endpoint,
      })

      return {
        success: false,
        status: 'Error',
        httpStatus: 500,
        errorCode: 500,
        data: {
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        duration: 0,
        sequenceNumber: request.sequenceNumber,
      }
    }
  }

  /**
   * 設定 Simulator 配置（測試用）
   */
  static setConfig(config: any): void {
    IoTSimulator.setConfig(config)
  }

  /**
   * 重置 Simulator 狀態（測試用）
   */
  static reset(): void {
    IoTSimulator.reset()
  }

  /**
   * 取得設備狀態（測試用）
   */
  static getDeviceState(equipmentCode?: string): any {
    return IoTSimulator.getDeviceState(equipmentCode)
  }
}

export { SimulatorAdapter }
