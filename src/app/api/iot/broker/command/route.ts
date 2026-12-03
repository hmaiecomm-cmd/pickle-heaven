/**
 * API Route: /api/iot/broker/command
 *
 * 統一的設備控制命令接口
 * 前端通過此 API 下達所有設備控制命令（燈光、風扇、門禁等）
 *
 * 此路由會自動選擇 Simulator 或 Real Hub，支持重試與冪等
 */

import { NextRequest, NextResponse } from 'next/server'
import { iotBroker, BrokerRequest, IoTApiEndpoint } from '~/server/iot-broker'
import { db } from '~/lib/db'
import { validateAuth } from '~/lib/auth'
import { logger } from '~/lib/logger'

export async function POST(request: NextRequest) {
  try {
    // 1. 驗證授權
    const auth = await validateAuth(request)
    if (!auth) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // 2. 解析請求
    const body = await request.json()
    const {
      venueId,
      courtName,
      equipmentCode,
      channels, // Array of { channel: 'CH_0', value: 1 }
      sequenceNumber,
      timeout,
      maxRetries,
      idempotencyKey,
    } = body

    // 3. 驗證必填欄位
    if (!venueId || !courtName || !equipmentCode || !Array.isArray(channels)) {
      return NextResponse.json(
        {
          error: 'Missing required fields',
          required: ['venueId', 'courtName', 'equipmentCode', 'channels'],
        },
        { status: 400 }
      )
    }

    // 4. 檢查冪等 Key（如提供）
    if (idempotencyKey) {
      const existing = await db.query.CommandAuditLog.findFirst({
        where: {
          responsePayload: { contains: idempotencyKey },
        },
      })

      if (existing) {
        logger.info('Duplicate command detected', {
          idempotencyKey,
          commandId: existing.commandId,
        })
        return NextResponse.json(
          {
            message: 'Duplicate request (idempotent)',
            commandId: existing.commandId,
          },
          { status: 200 }
        )
      }
    }

    // 5. 準備 Broker 請求
    const brokerRequest: BrokerRequest = {
      venueId,
      courtName,
      endpoint: IoTApiEndpoint.DOASK,
      payload: {
        CreateDate: new Date().toISOString().split('T')[0],
        CreateTime: new Date().toTimeString().split(' ')[0],
        CourtName: courtName,
        EquipmentCode: equipmentCode,
        SequenceNumber: sequenceNumber || Date.now(),
        Data: channels.map(ch => ({
          EquipmentName: ch.channel,
          Value: ch.value,
        })),
      },
      sequenceNumber: sequenceNumber ? BigInt(sequenceNumber) : undefined,
      timeout: timeout || 10000,
      maxRetries: maxRetries ?? 3,
      idempotencyKey,
    }

    // 6. 執行 Broker 呼叫
    const startTime = Date.now()
    const brokerResponse = await iotBroker.execute(brokerRequest)
    const duration = Date.now() - startTime

    // 7. 記錄命令審計日誌
    const commandId = `CMD-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
    await db.insert('CommandAuditLog', {
      id: commandId,
      venueId,
      courtName,
      commandId,
      circuitId: '', // 待實裝：從 equipmentCode 轉換
      equipmentCode,
      channel: channels[0]?.channel, // 第一個通道
      requestedValue: channels[0]?.value,
      source: 'MANUAL_OVERRIDE', // 待實裝：依據請求來源
      triggerType: 'MANUAL',
      requestedBy: auth.userId,
      status: brokerResponse.success ? 'SUCCEEDED' : 'FAILED',
      errorCode: brokerResponse.errorCode,
      responsePayload: JSON.stringify(brokerResponse),
      retryCount: 0, // 待實裝：追蹤實際重試次數
    })

    // 8. 返回結果
    return NextResponse.json(
      {
        success: brokerResponse.success,
        commandId,
        status: brokerResponse.status,
        httpStatus: brokerResponse.httpStatus,
        errorCode: brokerResponse.errorCode,
        duration,
        data: brokerResponse.data,
      },
      { status: brokerResponse.httpStatus }
    )
  } catch (error) {
    logger.error('IoT Broker command failed', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    })

    return NextResponse.json(
      {
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}
