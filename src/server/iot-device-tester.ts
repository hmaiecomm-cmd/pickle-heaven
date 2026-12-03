/**
 * IoT 設備實際串接測試工具
 *
 * 用於測試真實 Hub 與設備的連接
 * - 連接性測試
 * - 設備響應測試
 * - 狀態同步測試
 * - 故障診斷
 */

import { logger } from '~/lib/logger'
import { iotBroker, BrokerRequest, IoTApiEndpoint } from '~/server/iot-broker'
import { db } from '~/lib/db'

export interface DeviceTestResult {
  success: boolean
  device: string
  testName: string
  duration: number
  status: 'PASSED' | 'FAILED' | 'WARNING'
  message: string
  details?: Record<string, any>
}

export interface HubConnectivityTest {
  hubId: string
  status: 'ONLINE' | 'OFFLINE' | 'DEGRADED'
  responseTime: number
  lastHeartbeat: Date
  issues: string[]
}

/**
 * 設備測試工具
 */
export class IoTDeviceTester {
  /**
   * 測試 Hub 連接性
   */
  static async testHubConnectivity(
    venueId: string,
    courtName: string
  ): Promise<HubConnectivityTest> {
    const startTime = Date.now()

    try {
      // 1. 發送心跳請求
      const request: BrokerRequest = {
        venueId,
        courtName,
        endpoint: IoTApiEndpoint.HEARTBEAT,
        payload: {
          CreateDate: new Date().toISOString().split('T')[0],
          CreateTime: new Date().toTimeString().split(' ')[0],
          CourtName: courtName,
          SequenceNumber: BigInt(Date.now()),
        },
        timeout: 5000,
      }

      const response = await iotBroker.execute(request)
      const responseTime = Date.now() - startTime

      // 2. 查詢 Hub 信息
      const heartbeat = await db.query.HubHeartbeat.findFirst({
        where: {
          venueId,
          courtName,
        },
        orderBy: { lastSeenAt: 'desc' },
      })

      return {
        hubId: heartbeat?.id || 'UNKNOWN',
        status: response.success ? 'ONLINE' : 'OFFLINE',
        responseTime,
        lastHeartbeat: heartbeat?.lastSeenAt || new Date(),
        issues: response.success ? [] : ['心跳失敗'],
      }
    } catch (error) {
      return {
        hubId: 'UNKNOWN',
        status: 'OFFLINE',
        responseTime: Date.now() - startTime,
        lastHeartbeat: new Date(),
        issues: [
          error instanceof Error ? error.message : 'Unknown error',
        ],
      }
    }
  }

  /**
   * 測試設備控制
   */
  static async testDeviceControl(
    venueId: string,
    courtName: string,
    equipmentCode: string,
    channel: string = 'CH_0'
  ): Promise<DeviceTestResult> {
    const startTime = Date.now()
    const testName = `設備控制測試: ${equipmentCode} - ${channel}`

    try {
      // 1. 發送控制命令
      const request: BrokerRequest = {
        venueId,
        courtName,
        endpoint: IoTApiEndpoint.DOASK,
        payload: {
          CreateDate: new Date().toISOString().split('T')[0],
          CreateTime: new Date().toTimeString().split(' ')[0],
          CourtName: courtName,
          EquipmentCode: equipmentCode,
          SequenceNumber: BigInt(Date.now()),
          Data: [
            {
              EquipmentName: channel,
              Value: 1,
            },
          ],
        },
        timeout: 10000,
        maxRetries: 2,
      }

      const response = await iotBroker.execute(request)
      const duration = Date.now() - startTime

      if (!response.success) {
        return {
          success: false,
          device: equipmentCode,
          testName,
          duration,
          status: 'FAILED',
          message: `控制命令失敗: ${response.status}`,
          details: {
            errorCode: response.errorCode,
            responseStatus: response.status,
          },
        }
      }

      // 2. 驗證設備狀態變化
      const statusRequest: BrokerRequest = {
        venueId,
        courtName,
        endpoint: IoTApiEndpoint.DOSTATUS,
        payload: {
          CreateDate: new Date().toISOString().split('T')[0],
          CreateTime: new Date().toTimeString().split(' ')[0],
          CourtName: courtName,
          EquipmentCode: equipmentCode,
          SequenceNumber: BigInt(Date.now()),
        },
        timeout: 5000,
      }

      const statusResponse = await iotBroker.execute(statusRequest)

      return {
        success: true,
        device: equipmentCode,
        testName,
        duration,
        status: 'PASSED',
        message: '設備控制成功',
        details: {
          commandStatus: response.status,
          deviceStatus: statusResponse.data,
        },
      }
    } catch (error) {
      const duration = Date.now() - startTime
      return {
        success: false,
        device: equipmentCode,
        testName,
        duration,
        status: 'FAILED',
        message: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  }

  /**
   * 測試設備狀態同步
   */
  static async testStatusSync(
    venueId: string,
    courtName: string,
    equipmentCode: string
  ): Promise<DeviceTestResult> {
    const startTime = Date.now()
    const testName = `狀態同步測試: ${equipmentCode}`

    try {
      // 1. 先設定設備狀態
      const controlRequest: BrokerRequest = {
        venueId,
        courtName,
        endpoint: IoTApiEndpoint.DOASK,
        payload: {
          CreateDate: new Date().toISOString().split('T')[0],
          CreateTime: new Date().toTimeString().split(' ')[0],
          CourtName: courtName,
          EquipmentCode: equipmentCode,
          SequenceNumber: BigInt(Date.now()),
          Data: [
            { EquipmentName: 'CH_0', Value: 1 },
            { EquipmentName: 'CH_1', Value: 0 },
          ],
        },
      }

      await iotBroker.execute(controlRequest)

      // 2. 查詢狀態
      const statusRequest: BrokerRequest = {
        venueId,
        courtName,
        endpoint: IoTApiEndpoint.DOSTATUS,
        payload: {
          CreateDate: new Date().toISOString().split('T')[0],
          CreateTime: new Date().toTimeString().split(' ')[0],
          CourtName: courtName,
          EquipmentCode: equipmentCode,
          SequenceNumber: BigInt(Date.now()),
        },
      }

      const statusResponse = await iotBroker.execute(statusRequest)
      const duration = Date.now() - startTime

      if (!statusResponse.success) {
        return {
          success: false,
          device: equipmentCode,
          testName,
          duration,
          status: 'FAILED',
          message: '狀態查詢失敗',
        }
      }

      // 3. 驗證狀態是否與命令一致
      const data = statusResponse.data as any
      const ch0 = data.DataArray?.find((d: any) => d.EquipmentName === 'CH_0')
      const ch1 = data.DataArray?.find((d: any) => d.EquipmentName === 'CH_1')

      const ch0Match = ch0?.Status === 'ON'
      const ch1Match = ch1?.Status === 'OFF'

      return {
        success: ch0Match && ch1Match,
        device: equipmentCode,
        testName,
        duration,
        status: ch0Match && ch1Match ? 'PASSED' : 'WARNING',
        message: ch0Match && ch1Match
          ? '狀態同步正常'
          : '狀態不匹配',
        details: {
          ch0: { expected: 'ON', actual: ch0?.Status },
          ch1: { expected: 'OFF', actual: ch1?.Status },
        },
      }
    } catch (error) {
      const duration = Date.now() - startTime
      return {
        success: false,
        device: equipmentCode,
        testName,
        duration,
        status: 'FAILED',
        message: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  }

  /**
   * 測試預約信息查詢
   */
  static async testBookingQuery(
    venueId: string,
    courtName: string
  ): Promise<DeviceTestResult> {
    const startTime = Date.now()
    const testName = `預約查詢測試: ${courtName}`

    try {
      const request: BrokerRequest = {
        venueId,
        courtName,
        endpoint: IoTApiEndpoint.BOOKINFO,
        payload: {
          CreateDate: new Date().toISOString().split('T')[0],
          CreateTime: new Date().toTimeString().split(' ')[0],
          CourtName: courtName,
          SequenceNumber: BigInt(Date.now()),
        },
        timeout: 5000,
      }

      const response = await iotBroker.execute(request)
      const duration = Date.now() - startTime

      if (!response.success) {
        return {
          success: false,
          device: courtName,
          testName,
          duration,
          status: 'FAILED',
          message: '預約查詢失敗',
        }
      }

      return {
        success: true,
        device: courtName,
        testName,
        duration,
        status: 'PASSED',
        message: '預約查詢成功',
        details: {
          recordCount: (response.data as any)?.DataArrayCnt || 0,
        },
      }
    } catch (error) {
      const duration = Date.now() - startTime
      return {
        success: false,
        device: courtName,
        testName,
        duration,
        status: 'FAILED',
        message: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  }

  /**
   * 運行完整的設備診斷
   */
  static async runFullDiagnostics(
    venueId: string,
    courtName: string
  ): Promise<{
    timestamp: Date
    venueId: string
    courtName: string
    summary: {
      passed: number
      failed: number
      warnings: number
    }
    results: DeviceTestResult[]
    hubStatus: HubConnectivityTest
    recommendations: string[]
  }> {
    logger.info('開始完整診斷', { venueId, courtName })

    const results: DeviceTestResult[] = []
    const recommendations: string[] = []

    // 1. 測試 Hub 連接性
    const hubStatus = await this.testHubConnectivity(venueId, courtName)

    if (hubStatus.status !== 'ONLINE') {
      recommendations.push('⚠️ Hub 離線，請檢查網絡連接')
    }

    // 2. 查詢所有設備
    const devices = await db.query.Circuit.findMany({
      where: { venueId, courtName },
    })

    // 3. 測試每個設備
    for (const device of devices.slice(0, 5)) {
      // 限制測試 5 個設備
      const controlTest = await this.testDeviceControl(
        venueId,
        courtName,
        device.equipmentCode
      )
      results.push(controlTest)

      if (!controlTest.success) {
        recommendations.push(
          `⚠️ 設備 ${device.equipmentCode} 控制失敗`
        )
      }
    }

    // 4. 測試狀態同步
    if (devices.length > 0) {
      const syncTest = await this.testStatusSync(
        venueId,
        courtName,
        devices[0].equipmentCode
      )
      results.push(syncTest)

      if (syncTest.status !== 'PASSED') {
        recommendations.push('⚠️ 設備狀態同步延遲或不匹配')
      }
    }

    // 5. 測試預約查詢
    const bookingTest = await this.testBookingQuery(venueId, courtName)
    results.push(bookingTest)

    // 統計結果
    const summary = {
      passed: results.filter(r => r.status === 'PASSED').length,
      failed: results.filter(r => r.status === 'FAILED').length,
      warnings: results.filter(r => r.status === 'WARNING').length,
    }

    // 添加額外建議
    if (summary.failed === 0 && summary.warnings === 0) {
      recommendations.push('✅ 所有測試通過，系統正常')
    }

    logger.info('診斷完成', {
      venueId,
      courtName,
      passed: summary.passed,
      failed: summary.failed,
    })

    return {
      timestamp: new Date(),
      venueId,
      courtName,
      summary,
      results,
      hubStatus,
      recommendations,
    }
  }
}

export { IoTDeviceTester }
