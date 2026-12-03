/**
 * API Route: /api/iot/broker/command
 *
 * 統一的設備控制命令接口
 * 前端通過此 API 下達所有設備控制命令（燈光、風扇、門禁等）
 *
 * 完整生命週期管理：
 * - QUEUED：命令已入隊等待執行
 * - SENT：命令已發送給 Hub/Simulator
 * - ACKNOWLEDGED：Hub 已確認收到
 * - SUCCEEDED：命令執行成功
 * - FAILED：命令執行失敗
 * - TIMEOUT：命令執行逾時
 *
 * 冪等性：通過 idempotencyKey 避免重複執行
 */

import { NextRequest, NextResponse } from 'next/server'
import { IoTCommandManager, CommandStatus } from '~/server/iot-command-manager'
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

    if (channels.length === 0) {
      return NextResponse.json(
        {
          error: 'channels array cannot be empty',
        },
        { status: 400 }
      )
    }

    // 4. 執行命令（含完整生命週期管理）
    const result = await IoTCommandManager.executeCommand({
      venueId,
      courtName,
      equipmentCode,
      channels,
      sequenceNumber: sequenceNumber ? Number(sequenceNumber) : undefined,
      timeout,
      maxRetries,
      idempotencyKey,
      requestedBy: auth.userId,
    })

    logger.info('Command completed', {
      commandId: result.commandId,
      status: result.status,
      success: result.success,
      duration: result.duration,
    })

    // 5. 返回結果
    return NextResponse.json(
      {
        success: result.success,
        commandId: result.commandId,
        status: result.status,
        httpStatus: result.httpStatus,
        errorCode: result.errorCode,
        duration: result.duration,
        data: result.data,
      },
      { status: result.httpStatus }
    )
  } catch (error) {
    logger.error('IoT command endpoint error', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    })

    return NextResponse.json(
      {
        success: false,
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}
