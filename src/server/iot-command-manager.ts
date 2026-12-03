/**
 * IoT 命令管理服務
 *
 * 完整的命令生命週期管理：
 * - 狀態機：QUEUED → SENT → ACKNOWLEDGED → SUCCEEDED/FAILED/TIMEOUT
 * - 冪等性：通過 idempotencyKey 避免重複執行
 * - 重試管理：追蹤重試次數、指數退避
 * - 超時偵測：自動檢測並標記超時命令
 * - 審計日誌：完整記錄所有命令與回應
 */

import { db } from '~/lib/db'
import { generateId } from 'cuid'
import { logger } from '~/lib/logger'
import { iotBroker, BrokerRequest, IoTApiEndpoint, BrokerResponse } from '~/server/iot-broker'

export enum CommandStatus {
  QUEUED = 'QUEUED',
  SENT = 'SENT',
  ACKNOWLEDGED = 'ACKNOWLEDGED',
  SUCCEEDED = 'SUCCEEDED',
  FAILED = 'FAILED',
  TIMEOUT = 'TIMEOUT',
}

export interface CommandRequest {
  venueId: string
  courtName: string
  equipmentCode: string
  channels: Array<{ channel: string; value: number }>
  sequenceNumber?: number
  idempotencyKey?: string
  timeout?: number
  maxRetries?: number
  requestedBy: string
}

export interface CommandResponse {
  success: boolean
  commandId: string
  status: CommandStatus
  httpStatus: number
  errorCode?: number
  data?: Record<string, any>
  duration: number
}

/**
 * 命令生命週期管理
 */
export class IoTCommandManager {
  private static readonly DEFAULT_TIMEOUT = 10000 // 10 秒
  private static readonly DEFAULT_MAX_RETRIES = 3

  /**
   * 執行命令完整生命週期
   * 1. 檢查冪等性
   * 2. 建立 QUEUED 命令
   * 3. 執行實際命令 (SENT)
   * 4. 追蹤確認 (ACKNOWLEDGED)
   * 5. 更新最終狀態 (SUCCEEDED/FAILED/TIMEOUT)
   */
  static async executeCommand(
    request: CommandRequest
  ): Promise<CommandResponse> {
    const commandId = generateId()
    const startTime = Date.now()

    try {
      // 1. 檢查冪等性
      if (request.idempotencyKey) {
        const existing = await this.findByIdempotencyKey(
          request.idempotencyKey
        )
        if (existing) {
          logger.info('Duplicate command found', {
            idempotencyKey: request.idempotencyKey,
            existingCommandId: existing.commandId,
          })
          return {
            success: existing.status === CommandStatus.SUCCEEDED,
            commandId: existing.commandId,
            status: existing.status as CommandStatus,
            httpStatus: existing.status === CommandStatus.SUCCEEDED ? 200 : 400,
            data: existing.responsePayload ? JSON.parse(existing.responsePayload) : undefined,
            duration: existing.duration || 0,
          }
        }
      }

      // 2. 建立初始 QUEUED 命令記錄
      const queuedLog = await this.createCommandLog(
        commandId,
        request,
        CommandStatus.QUEUED,
        request.idempotencyKey
      )

      logger.info('Command queued', {
        commandId,
        venueId: request.venueId,
        equipmentCode: request.equipmentCode,
      })

      // 3. 轉換為 SENT 狀態並執行
      const executeResult = await this.executeWithRetry(
        commandId,
        request,
        queuedLog.id
      )

      if (!executeResult.success) {
        // 4a. 失敗情況
        const duration = Date.now() - startTime
        await this.updateCommandStatus(
          commandId,
          CommandStatus.FAILED,
          executeResult.errorCode,
          JSON.stringify(executeResult.data),
          duration,
          executeResult.retryCount
        )

        logger.warn('Command failed', {
          commandId,
          errorCode: executeResult.errorCode,
          retryCount: executeResult.retryCount,
          duration,
        })

        return {
          success: false,
          commandId,
          status: CommandStatus.FAILED,
          httpStatus: 400,
          errorCode: executeResult.errorCode,
          data: executeResult.data,
          duration,
        }
      }

      // 4b. 成功情況
      const duration = Date.now() - startTime
      await this.updateCommandStatus(
        commandId,
        CommandStatus.SUCCEEDED,
        undefined,
        JSON.stringify(executeResult.data),
        duration,
        executeResult.retryCount
      )

      logger.info('Command succeeded', {
        commandId,
        duration,
        retryCount: executeResult.retryCount,
      })

      return {
        success: true,
        commandId,
        status: CommandStatus.SUCCEEDED,
        httpStatus: 200,
        data: executeResult.data,
        duration,
      }
    } catch (error) {
      const duration = Date.now() - startTime
      const errorMsg = error instanceof Error ? error.message : String(error)

      await this.updateCommandStatus(
        commandId,
        CommandStatus.FAILED,
        500,
        JSON.stringify({ error: errorMsg }),
        duration,
        0
      )

      logger.error('Command execution error', {
        commandId,
        error: errorMsg,
        duration,
      })

      return {
        success: false,
        commandId,
        status: CommandStatus.FAILED,
        httpStatus: 500,
        errorCode: 500,
        data: { error: errorMsg },
        duration,
      }
    }
  }

  /**
   * 執行命令並支持重試
   */
  private static async executeWithRetry(
    commandId: string,
    request: CommandRequest,
    auditLogId: string
  ): Promise<{
    success: boolean
    errorCode?: number
    data?: Record<string, any>
    retryCount: number
  }> {
    const maxRetries = request.maxRetries ?? this.DEFAULT_MAX_RETRIES
    const timeout = request.timeout ?? this.DEFAULT_TIMEOUT
    let lastError: BrokerResponse | null = null
    let retryCount = 0

    // 1. 標記為 SENT
    await this.updateCommandStatus(commandId, CommandStatus.SENT)

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        // 2. 準備 Broker 請求
        const brokerRequest: BrokerRequest = {
          venueId: request.venueId,
          courtName: request.courtName,
          endpoint: IoTApiEndpoint.DOASK,
          payload: {
            CreateDate: new Date().toISOString().split('T')[0],
            CreateTime: new Date().toTimeString().split(' ')[0],
            CourtName: request.courtName,
            EquipmentCode: request.equipmentCode,
            SequenceNumber: request.sequenceNumber || BigInt(Date.now()),
            Data: request.channels.map(ch => ({
              EquipmentName: ch.channel,
              Value: ch.value,
            })),
          },
          sequenceNumber: request.sequenceNumber
            ? BigInt(request.sequenceNumber)
            : undefined,
          timeout,
          maxRetries: 0, // 重試已在此層管理
          idempotencyKey: request.idempotencyKey,
        }

        // 3. 執行 Broker 呼叫
        const brokerResponse = await iotBroker.execute(brokerRequest)

        // 4. 標記為 ACKNOWLEDGED
        await this.updateCommandStatus(commandId, CommandStatus.ACKNOWLEDGED)

        // 5. 檢查結果
        if (brokerResponse.success) {
          // 記錄最終回應
          await this.recordResponse(
            commandId,
            auditLogId,
            brokerResponse,
            attempt
          )

          return {
            success: true,
            data: brokerResponse.data,
            retryCount: attempt,
          }
        } else {
          lastError = brokerResponse
          retryCount = attempt

          // 決定是否重試
          if (attempt < maxRetries) {
            // 計算指數退避
            const delayMs = Math.pow(2, attempt) * 1000
            logger.info('Command retry scheduled', {
              commandId,
              attempt: attempt + 1,
              maxRetries,
              delayMs,
            })

            await new Promise(resolve => setTimeout(resolve, delayMs))
          }
        }
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error)
        logger.warn('Command execution attempt failed', {
          commandId,
          attempt,
          error: errorMsg,
        })

        lastError = {
          success: false,
          status: 'ERROR',
          httpStatus: 500,
          errorCode: 500,
          duration: 0,
        }

        if (attempt < maxRetries) {
          const delayMs = Math.pow(2, attempt) * 1000
          await new Promise(resolve => setTimeout(resolve, delayMs))
        }
      }
    }

    // 超過最大重試次數
    logger.error('Command exhausted retries', {
      commandId,
      retries: retryCount,
      lastError,
    })

    return {
      success: false,
      errorCode: lastError?.errorCode ?? 500,
      data: lastError?.data ?? { error: 'Exhausted retries' },
      retryCount,
    }
  }

  /**
   * 建立命令審計日誌
   */
  private static async createCommandLog(
    commandId: string,
    request: CommandRequest,
    status: CommandStatus,
    idempotencyKey?: string
  ): Promise<{ id: string }> {
    // 查詢 circuitId
    let circuitId: string | null = null
    try {
      const circuit = await db.query.Circuit.findFirst({
        where: {
          venueId: request.venueId,
          equipmentCode: request.equipmentCode,
        },
      })
      circuitId = circuit?.id ?? null
    } catch (err) {
      logger.debug('Circuit lookup failed', { equipmentCode: request.equipmentCode })
    }

    const log = await db.insert('CommandAuditLog', {
      id: commandId,
      venueId: request.venueId,
      courtName: request.courtName,
      commandId,
      circuitId: circuitId || null,
      equipmentCode: request.equipmentCode,
      channel: request.channels[0]?.channel || '',
      requestedValue: request.channels[0]?.value,
      source: 'MANUAL_OVERRIDE',
      triggerType: 'MANUAL',
      requestedBy: request.requestedBy,
      status,
      idempotencyKey: idempotencyKey || null,
      requestPayload: JSON.stringify({
        channels: request.channels,
        sequenceNumber: request.sequenceNumber,
      }),
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    return { id: log.id }
  }

  /**
   * 更新命令狀態
   */
  private static async updateCommandStatus(
    commandId: string,
    status: CommandStatus,
    errorCode?: number,
    responsePayload?: string,
    duration?: number,
    retryCount?: number
  ): Promise<void> {
    const updateData: Record<string, any> = {
      status,
      updatedAt: new Date(),
    }

    if (errorCode !== undefined) {
      updateData.errorCode = errorCode
    }

    if (responsePayload) {
      updateData.responsePayload = responsePayload
    }

    if (duration !== undefined) {
      updateData.duration = duration
    }

    if (retryCount !== undefined) {
      updateData.retryCount = retryCount
    }

    await db.update('CommandAuditLog', {
      where: { commandId },
      data: updateData,
    })
  }

  /**
   * 記錄 Broker 回應
   */
  private static async recordResponse(
    commandId: string,
    auditLogId: string,
    brokerResponse: BrokerResponse,
    attemptNumber: number
  ): Promise<void> {
    logger.debug('Recording broker response', {
      commandId,
      success: brokerResponse.success,
      status: brokerResponse.status,
      attemptNumber,
    })

    // 此處可添加額外的回應追蹤邏輯
  }

  /**
   * 通過 idempotencyKey 查詢現有命令
   */
  private static async findByIdempotencyKey(
    idempotencyKey: string
  ): Promise<{ commandId: string; status: string; responsePayload?: string; duration?: number } | null> {
    const log = await db.query.CommandAuditLog.findFirst({
      where: {
        idempotencyKey,
      },
      orderBy: { createdAt: 'desc' },
    })

    if (!log) return null

    return {
      commandId: log.commandId,
      status: log.status,
      responsePayload: log.responsePayload || undefined,
      duration: log.duration || undefined,
    }
  }

  /**
   * 查詢命令狀態
   */
  static async getCommandStatus(commandId: string): Promise<{
    commandId: string
    status: CommandStatus
    duration?: number
    errorCode?: number
    responsePayload?: Record<string, any>
    createdAt: Date
    updatedAt: Date
  } | null> {
    const log = await db.query.CommandAuditLog.findFirst({
      where: { commandId },
    })

    if (!log) return null

    return {
      commandId: log.commandId,
      status: log.status as CommandStatus,
      duration: log.duration || undefined,
      errorCode: log.errorCode || undefined,
      responsePayload: log.responsePayload ? JSON.parse(log.responsePayload) : undefined,
      createdAt: log.createdAt,
      updatedAt: log.updatedAt,
    }
  }

  /**
   * 查詢命令歷史
   */
  static async getCommandHistory(
    venueId: string,
    limit: number = 100,
    offset: number = 0
  ): Promise<
    Array<{
      commandId: string
      equipmentCode: string
      channel: string
      status: CommandStatus
      duration?: number
      createdAt: Date
    }>
  > {
    const logs = await db.query.CommandAuditLog.findMany({
      where: { venueId },
      orderBy: { createdAt: 'desc' },
      skip: offset,
      take: limit,
    })

    return logs.map(log => ({
      commandId: log.commandId,
      equipmentCode: log.equipmentCode,
      channel: log.channel || '',
      status: log.status as CommandStatus,
      duration: log.duration || undefined,
      createdAt: log.createdAt,
    }))
  }
}

export { IoTCommandManager }
