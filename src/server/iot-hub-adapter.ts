/**
 * Real Hub Adapter — 與實際地端 Linux PC 通信
 *
 * 通過 HTTP 與地端 API 通信：
 * - POST http://[地端IP]:2000/heartbeat
 * - POST http://[地端IP]:2000/bookinfo
 * - POST http://[地端IP]:2000/doask
 * - POST http://[地端IP]:2000/dostatus
 * - POST http://[地端IP]:2000/lockcode
 */

import { BrokerRequest, BrokerResponse, IoTApiEndpoint } from './iot-broker'

interface HubAddress {
  address?: string | null
  port?: number | null
}

interface BrokerContext {
  requestId: string
  retryCount: number
  sentAt: Date
}

export class RealHubAdapter {
  private static readonly DEFAULT_TIMEOUT = 10000 // 10 seconds

  /**
   * 呼叫地端 API
   */
  static async call(
    request: BrokerRequest,
    hubAddress: HubAddress,
    context: BrokerContext
  ): Promise<BrokerResponse> {
    // 1. 驗證 Hub 位址
    if (!hubAddress.address || !hubAddress.port) {
      throw new Error('Invalid Hub address: missing address or port')
    }

    // 2. 構建請求 URL
    const url = this.buildUrl(hubAddress, request.endpoint)

    // 3. 構建請求 Payload
    const payload = this.buildPayload(request)

    // 4. 設定超時
    const timeout = request.timeout || this.DEFAULT_TIMEOUT

    // 5. 發送 HTTP POST 請求
    const response = await this.sendRequest(
      url,
      payload,
      timeout,
      context
    )

    // 6. 解析與驗證回應
    return this.parseResponse(response, request.endpoint)
  }

  /**
   * 構建 API URL
   */
  private static buildUrl(
    hubAddress: HubAddress,
    endpoint: IoTApiEndpoint
  ): string {
    const protocol = process.env.IOT_HUB_PROTOCOL || 'http'
    const host = hubAddress.address
    const port = hubAddress.port
    const path = `/${endpoint}`

    return `${protocol}://${host}:${port}${path}`
  }

  /**
   * 構建請求 Payload
   */
  private static buildPayload(request: BrokerRequest): string {
    // 添加標準欄位（如果未提供）
    const payload = {
      CreateDate: new Date().toISOString().split('T')[0],
      CreateTime: new Date().toTimeString().split(' ')[0],
      ...request.payload,
    }

    return JSON.stringify(payload)
  }

  /**
   * 發送 HTTP POST 請求
   */
  private static async sendRequest(
    url: string,
    payload: string,
    timeout: number,
    context: BrokerContext
  ): Promise<any> {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), timeout)

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Request-ID': context.requestId,
          'X-Retry-Count': context.retryCount.toString(),
        },
        body: payload,
        signal: controller.signal,
      })

      clearTimeout(timeoutId)

      // 讀取回應
      const text = await response.text()
      let data: any

      try {
        data = JSON.parse(text)
      } catch {
        // 非 JSON 回應
        data = { rawResponse: text }
      }

      return {
        httpStatus: response.status,
        data,
        ok: response.ok,
      }
    } catch (error: any) {
      clearTimeout(timeoutId)

      if (error.name === 'AbortError') {
        throw new Error(`Hub API call timeout after ${timeout}ms`)
      }

      throw new Error(`Hub API call failed: ${error.message}`)
    }
  }

  /**
   * 解析與驗證 API 回應
   */
  private static parseResponse(
    response: any,
    endpoint: IoTApiEndpoint
  ): BrokerResponse {
    const { httpStatus, data, ok } = response

    // HTTP 層錯誤
    if (!ok || httpStatus !== 200) {
      return {
        success: false,
        status: data?.Status || 'Failed',
        httpStatus,
        errorCode: data?.ErrorCode || httpStatus,
        data,
        duration: 0,
      }
    }

    // 業務層驗證（依據各 API 規格）
    return this.validateByEndpoint(endpoint, data, httpStatus)
  }

  /**
   * 依據各 API 端點驗證回應
   */
  private static validateByEndpoint(
    endpoint: IoTApiEndpoint,
    data: any,
    httpStatus: number
  ): BrokerResponse {
    // 通用驗證
    if (!data.Status || data.Status !== 'Success') {
      return {
        success: false,
        status: data.Status || 'Unknown',
        httpStatus,
        errorCode: data.ErrorCode,
        data,
        duration: 0,
      }
    }

    // 端點特定驗證
    switch (endpoint) {
      case IoTApiEndpoint.HEARTBEAT:
        return this.validateHeartbeat(data)

      case IoTApiEndpoint.BOOKINFO:
        return this.validateBookinfo(data)

      case IoTApiEndpoint.DOASK:
        return this.validateDoask(data)

      case IoTApiEndpoint.DOSTATUS:
        return this.validateDostatus(data)

      case IoTApiEndpoint.LOCKCODE:
        return this.validateLockcode(data)

      default:
        return {
          success: true,
          status: 'Success',
          httpStatus,
          data,
          duration: 0,
        }
    }
  }

  /**
   * 驗證 Heartbeat 回應
   */
  private static validateHeartbeat(data: any): BrokerResponse {
    // 必填欄位：CreateDate, CreateTime, CurrentTime, Status, SequenceNumber
    const required = [
      'CreateDate',
      'CreateTime',
      'CurrentTime',
      'Status',
      'SequenceNumber',
    ]

    for (const field of required) {
      if (!data[field]) {
        return {
          success: false,
          status: `Missing required field: ${field}`,
          httpStatus: 400,
          errorCode: -1,
          data,
          duration: 0,
        }
      }
    }

    return {
      success: true,
      status: 'Success',
      httpStatus: 200,
      data,
      duration: 0,
      sequenceNumber: BigInt(data.SequenceNumber),
    }
  }

  /**
   * 驗證 Bookinfo 回應
   */
  private static validateBookinfo(data: any): BrokerResponse {
    // 必填欄位：DataArrayCnt, DataArray
    if (typeof data.DataArrayCnt !== 'number') {
      return {
        success: false,
        status: 'Missing or invalid DataArrayCnt',
        httpStatus: 400,
        errorCode: -1,
        data,
        duration: 0,
      }
    }

    if (!Array.isArray(data.DataArray)) {
      return {
        success: false,
        status: 'DataArray must be an array',
        httpStatus: 400,
        errorCode: -1,
        data,
        duration: 0,
      }
    }

    if (data.DataArray.length !== data.DataArrayCnt) {
      return {
        success: false,
        status: 'DataArrayCnt mismatch with DataArray length',
        httpStatus: 400,
        errorCode: -1,
        data,
        duration: 0,
      }
    }

    return {
      success: true,
      status: 'Success',
      httpStatus: 200,
      data,
      duration: 0,
    }
  }

  /**
   * 驗證 Doask 回應
   */
  private static validateDoask(data: any): BrokerResponse {
    // 必填欄位：DataArray（16 個通道）
    if (!Array.isArray(data.DataArray)) {
      return {
        success: false,
        status: 'DataArray must be an array',
        httpStatus: 400,
        errorCode: -1,
        data,
        duration: 0,
      }
    }

    // Doask 應該回傳 16 個通道狀態
    const expectedChannels = 16
    if (data.DataArray.length < expectedChannels) {
      return {
        success: false,
        status: `Expected at least ${expectedChannels} channels, got ${data.DataArray.length}`,
        httpStatus: 400,
        errorCode: -1,
        data,
        duration: 0,
      }
    }

    // 驗證每個通道都有必填欄位
    for (const channel of data.DataArray.slice(0, expectedChannels)) {
      if (!channel.EquipmentName || channel.Status === undefined) {
        return {
          success: false,
          status: 'Channel missing required fields',
          httpStatus: 400,
          errorCode: -1,
          data,
          duration: 0,
        }
      }
    }

    return {
      success: true,
      status: 'Success',
      httpStatus: 200,
      data,
      duration: 0,
    }
  }

  /**
   * 驗證 Dostatus 回應
   */
  private static validateDostatus(data: any): BrokerResponse {
    // 與 Doask 類似的驗證
    return this.validateDoask(data)
  }

  /**
   * 驗證 Lockcode 回應
   */
  private static validateLockcode(data: any): BrokerResponse {
    // 必填欄位：AcceptedCount, RejectedCount
    if (typeof data.AcceptedCount !== 'number' || typeof data.RejectedCount !== 'number') {
      return {
        success: false,
        status: 'Missing or invalid AcceptedCount/RejectedCount',
        httpStatus: 400,
        errorCode: -1,
        data,
        duration: 0,
      }
    }

    return {
      success: true,
      status: 'Success',
      httpStatus: 200,
      data,
      duration: 0,
    }
  }
}

export { RealHubAdapter }
