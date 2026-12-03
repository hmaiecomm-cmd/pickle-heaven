/**
 * API Route: GET /api/iot/broker/command/status
 *
 * 查詢命令執行狀態
 * 支持查詢單個命令或批量查詢
 */

import { NextRequest, NextResponse } from 'next/server'
import { IoTCommandManager } from '~/server/iot-command-manager'
import { validateAuth } from '~/lib/auth'
import { logger } from '~/lib/logger'

export async function GET(request: NextRequest) {
  try {
    // 1. 驗證授權
    const auth = await validateAuth(request)
    if (!auth) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // 2. 解析參數
    const { searchParams } = new URL(request.url)
    const commandId = searchParams.get('commandId')
    const venueId = searchParams.get('venueId')
    const limit = searchParams.get('limit') ? parseInt(searchParams.get('limit')!) : 100
    const offset = searchParams.get('offset') ? parseInt(searchParams.get('offset')!) : 0

    // 3. 單個命令查詢
    if (commandId) {
      const status = await IoTCommandManager.getCommandStatus(commandId)

      if (!status) {
        return NextResponse.json(
          { error: 'Command not found', commandId },
          { status: 404 }
        )
      }

      logger.debug('Command status retrieved', { commandId })

      return NextResponse.json(
        {
          success: true,
          command: status,
        },
        { status: 200 }
      )
    }

    // 4. 批量查詢（場館歷史）
    if (venueId) {
      const history = await IoTCommandManager.getCommandHistory(
        venueId,
        limit,
        offset
      )

      logger.debug('Command history retrieved', {
        venueId,
        count: history.length,
        limit,
        offset,
      })

      return NextResponse.json(
        {
          success: true,
          venueId,
          commands: history,
          limit,
          offset,
          count: history.length,
        },
        { status: 200 }
      )
    }

    // 5. 缺少查詢參數
    return NextResponse.json(
      {
        error: 'Missing required parameters',
        required: 'Either commandId or venueId',
      },
      { status: 400 }
    )
  } catch (error) {
    logger.error('Command status query error', {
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
