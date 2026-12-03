/**
 * IoT API Broker — 統一的雲端→地端 API 通道管理
 *
 * 職責：
 * - 認證與授權
 * - Hub 選擇與路由邏輯
 * - Simulator vs Real Hub 動態切換
 * - Request/Response 日誌記錄
 * - Timeout & Retry 管理
 * - SequenceNumber 去重
 * - 錯誤對應與重試決策
 */

import { db } from '~/lib/db'
import { generateId } from 'cuid'
import { HEARTBEAT_TIMEOUT_SECONDS } from './constants'

export enum BrokerMode {
  SIMULATOR = 'SIMULATOR',
  REAL_HUB = 'LIVE',
  AUTO_FALLBACK = 'AUTO_FALLBACK',
  DISABLED = 'DISABLED',
}

export enum IoTApiEndpoint {
  HEARTBEAT = 'heartbeat',
  BOOKINFO = 'bookinfo',
  DOASK = 'doask',
  DOSTATUS = 'dostatus',
  LOCKCODE = 'lockcode',
}

export interface BrokerRequest {
  venueId: string
  courtName: string
  endpoint: IoTApiEndpoint
  payload: Record<string, any>
  sequenceNumber?: bigint
  timeout?: number // milliseconds
  maxRetries?: number
  idempotencyKey?: string
}

export interface BrokerResponse {
  success: boolean
  status: string
  httpStatus: number
  errorCode?: number
  data?: Record<string, any>
  duration: number
  sequenceNumber?: bigint
}

interface BrokerContext {
  requestId: string
  mode: BrokerMode
  sentAt: Date
  sentToHub?: {
    address: string
    port: number
    publicKey: string
  }
  retryCount: number
  lastError?: string
}

/**
 * IoT Broker 主類
 */
export class IoTBroker {
  /**
   * 執行一個 API 呼叫，自動選擇 Simulator 或 Real Hub
   */
  async execute(request: BrokerRequest): Promise<BrokerResponse> {
    const requestId = generateId()
    const context: BrokerContext = {
      requestId,
      mode: BrokerMode.REAL_HUB,
      sentAt: new Date(),
      retryCount: 0,
    }

    // 1. 驗證會場
    const venue = await db.query.Venue.findFirst({
      where: { id: request.venueId },
    })

    if (!venue) {
      throw new Error(`Venue not found: ${request.venueId}`)
    }

    // 2. 決定模式：SIMULATOR or REAL_HUB
    context.mode = this.determineMode(venue.iotTarget as string)

    // 3. 檢查 SequenceNumber 去重
    if (request.sequenceNumber) {
      const isDuplicate = await this.checkDuplicate(
        request.venueId,
        request.endpoint,
        request.sequenceNumber
      )
      if (isDuplicate) {
        // Return cached response if available
        const cachedResponse = await this.getCachedResponse(
          request.venueId,
          request.sequenceNumber
        )
        if (cachedResponse) {
          return cachedResponse
        }
      }
    }

    // 4. 記錄 API 請求日誌
    const apiRequest = await db.insert('IoTApiRequest', {
      id: requestId,
      venueId: request.venueId,
      courtName: request.courtName,
      endpoint: request.endpoint,
      method: 'POST',
      requestPayload: JSON.stringify(request.payload),
      sequenceNumber: request.sequenceNumber,
      timeout: request.timeout || 10000,
      retryCount: 0,
    })

    let response: BrokerResponse

    // 5. 執行實際呼叫（含重試）
    try {
      response = await this.callWithRetry(
        request,
        context,
        venue
      )
    } catch (error) {
      // 6. 處理失敗：記錄、決定重試或 fallback
      response = await this.handleFailure(
        error,
        request,
        context,
        venue
      )
    }

    // 7. 記錄 API 回應日誌
    await db.insert('IoTApiResponse', {
      id: generateId(),
      venueId: request.venueId,
      courtName: request.courtName,
      requestId,
      endpoint: request.endpoint,
      responsePayload: JSON.stringify(response.data),
      httpStatus: response.httpStatus,
      errorCode: response.errorCode,
      duration: response.duration,
    })

    // 8. 快取成功的回應（用於去重）
    if (response.success && request.sequenceNumber) {
      await this.cacheResponse(
        request.venueId,
        request.sequenceNumber,
        response
      )
    }

    return response
  }

  /**
   * 決定使用 Simulator 或 Real Hub
   */
  private determineMode(iotTarget: string): BrokerMode {
    switch (iotTarget?.toUpperCase()) {
      case 'SIMULATOR':
      case 'SIMULATOR-SIM':
        return BrokerMode.SIMULATOR
      case 'LIVE':
      case 'REAL_HUB':
        return BrokerMode.REAL_HUB
      case 'AUTO_FALLBACK':
        return BrokerMode.AUTO_FALLBACK
      case 'DISABLED':
        return BrokerMode.DISABLED
      default:
        return BrokerMode.REAL_HUB
    }
  }

  /**
   * 檢查是否為重複請求（相同 SequenceNumber）
   */
  private async checkDuplicate(
    venueId: string,
    endpoint: IoTApiEndpoint,
    sequenceNumber: bigint
  ): Promise<boolean> {
    const existing = await db.query.IoTApiRequest.findFirst({
      where: {
        venueId,
        endpoint,
        sequenceNumber,
      },
    })
    return !!existing
  }

  /**
   * 獲取快取的回應（用於冪等）
   */
  private async getCachedResponse(
    venueId: string,
    sequenceNumber: bigint
  ): Promise<BrokerResponse | null> {
    const response = await db.query.IoTApiResponse.findFirst({
      where: {
        venueId,
        request: {
          sequenceNumber,
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    if (response && response.responsePayload) {
      const data = JSON.parse(response.responsePayload)
      return {
        success: true,
        status: 'Success',
        httpStatus: response.httpStatus || 200,
        data,
        duration: 0, // Cached response
        sequenceNumber,
      }
    }

    return null
  }

  /**
   * 快取成功的回應
   */
  private async cacheResponse(
    venueId: string,
    sequenceNumber: bigint,
    response: BrokerResponse
  ): Promise<void> {
    // 實裝快取邏輯（可用 Redis 或資料庫）
    // 此處簡化，資料庫已記錄完整回應
  }

  /**
   * 帶重試的 API 呼叫
   */
  private async callWithRetry(
    request: BrokerRequest,
    context: BrokerContext,
    venue: any
  ): Promise<BrokerResponse> {
    const maxRetries = request.maxRetries || 3
    let lastError: Error | null = null

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      context.retryCount = attempt

      try {
        return await this.executeCall(request, context, venue)
      } catch (error) {
        lastError = error as Error
        context.lastError = lastError.message

        // 決定是否重試
        if (attempt < maxRetries && this.isRetryable(error)) {
          // 指數退避
          const delayMs = Math.min(
            1000 * Math.pow(2, attempt),
            10000
          )
          await new Promise(resolve => setTimeout(resolve, delayMs))
          continue
        }

        throw error
      }
    }

    throw lastError
  }

  /**
   * 執行實際的 API 呼叫
   */
  private async executeCall(
    request: BrokerRequest,
    context: BrokerContext,
    venue: any
  ): Promise<BrokerResponse> {
    const startTime = Date.now()

    let response: BrokerResponse

    if (context.mode === BrokerMode.SIMULATOR) {
      response = await this.callSimulator(request, venue)
    } else {
      response = await this.callRealHub(request, venue, context)
    }

    response.duration = Date.now() - startTime

    if (!response.success) {
      throw new Error(
        `API call failed: ${response.status} (${response.errorCode})`
      )
    }

    return response
  }

  /**
   * 呼叫 Simulator（網頁模擬器）
   */
  private async callSimulator(
    request: BrokerRequest,
    venue: any
  ): Promise<BrokerResponse> {
    // 動態導入 simulator adapter
    const simulatorAdapter = await import('./iot-simulator-adapter')
    return simulatorAdapter.SimulatorAdapter.call(request)
  }

  /**
   * 呼叫 Real Hub（地端 PC）
   */
  private async callRealHub(
    request: BrokerRequest,
    venue: any,
    context: BrokerContext
  ): Promise<BrokerResponse> {
    // 導入 real hub adapter
    const hubAdapter = await import('./iot-hub-adapter')

    // 取得最新的 Hub 心跳資料
    const heartbeat = await db.query.HubHeartbeat.findFirst({
      where: {
        venueId: venue.id,
        courtName: request.courtName,
      },
      orderBy: { lastSeenAt: 'desc' },
    })

    if (!heartbeat) {
      throw new Error(
        `No Hub registered for venue ${venue.id}, court ${request.courtName}`
      )
    }

    // 檢查 Hub 是否在線
    const isOnline = this.isHubOnline(heartbeat)
    if (!isOnline) {
      throw new Error(
        `Hub offline for ${request.courtName}. Last seen: ${heartbeat.lastSeenAt}`
      )
    }

    // 呼叫地端 API
    return hubAdapter.RealHubAdapter.call(
      request,
      {
        address: heartbeat.publicAddress,
        port: heartbeat.sourcePort,
      },
      context
    )
  }

  /**
   * 檢查 Hub 是否在線
   */
  private isHubOnline(heartbeat: any): boolean {
    const lastSeen = new Date(heartbeat.lastSeenAt).getTime()
    const now = Date.now()
    const ageSeconds = (now - lastSeen) / 1000

    return ageSeconds < HEARTBEAT_TIMEOUT_SECONDS
  }

  /**
   * 決定錯誤是否可重試
   */
  private isRetryable(error: any): boolean {
    const message = error.message?.toLowerCase() || ''

    // 不可重試的錯誤
    if (
      message.includes('unauthorized') ||
      message.includes('forbidden') ||
      message.includes('invalid')
    ) {
      return false
    }

    // 可重試的錯誤
    if (
      message.includes('timeout') ||
      message.includes('connection') ||
      message.includes('econnrefused') ||
      message.includes('hub offline')
    ) {
      return true
    }

    return true // 預設可重試
  }

  /**
   * 處理失敗：決定是否 fallback、重試或返回錯誤
   */
  private async handleFailure(
    error: any,
    request: BrokerRequest,
    context: BrokerContext,
    venue: any
  ): Promise<BrokerResponse> {
    // 如果是 Real Hub 失敗且啟用 AUTO_FALLBACK，嘗試 Simulator
    if (
      context.mode === BrokerMode.REAL_HUB &&
      venue.iotTarget === BrokerMode.AUTO_FALLBACK
    ) {
      try {
        context.mode = BrokerMode.SIMULATOR
        return await this.executeCall(request, context, venue)
      } catch (fallbackError) {
        // Fallback 也失敗，返回原始錯誤
        console.error('Fallback to Simulator failed:', fallbackError)
      }
    }

    // 返回錯誤回應
    return {
      success: false,
      status: 'Failed',
      httpStatus: 500,
      errorCode: -1,
      duration: 0,
      data: {
        error: error.message,
        retryCount: context.retryCount,
      },
    }
  }
}

// Singleton 實例
export const iotBroker = new IoTBroker()
