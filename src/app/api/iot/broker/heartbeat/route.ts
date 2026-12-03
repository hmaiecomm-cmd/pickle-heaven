/**
 * API Route: /api/iot/broker/heartbeat
 *
 * 接收地端 PC 的心跳信號
 * 自動更新 Hub 連線狀態與位址資訊
 *
 * 請求格式（來自地端 PC）:
 * POST /api/iot/broker/heartbeat
 * {
 *   "venueId": "...",
 *   "courtName": "新店 001",
 *   "publicAddress": "203.x.x.x" or "192.168.x.x",
 *   "sourcePort": 2000,
 *   "payload": {
 *     "CreateDate": "2026-12-03",
 *     "CreateTime": "12:34:56",
 *     "CourtName": "新店 001",
 *     "SequenceNumber": 1795336780048
 *   }
 * }
 */

import { NextRequest, NextResponse } from 'next/server'
import { IoTHubRegistry } from '~/server/iot-hub-registration'
import { iotBroker } from '~/server/iot-broker'
import { db } from '~/lib/db'
import { logger } from '~/lib/logger'

export async function POST(request: NextRequest) {
  try {
    // 1. 解析請求
    const body = await request.json()
    const {
      venueId,
      courtName,
      publicAddress,
      sourcePort,
      payload,
    } = body

    // 2. 驗證必填欄位
    if (!venueId || !courtName || !payload) {
      logger.warn('Invalid heartbeat request', {
        missing: !venueId ? 'venueId' : !courtName ? 'courtName' : 'payload',
      })

      return NextResponse.json(
        {
          error: 'Missing required fields',
          required: ['venueId', 'courtName', 'payload'],
        },
        { status: 400 }
      )
    }

    // 3. 驗證 payload 必填欄位
    if (!payload.CreateDate || !payload.CreateTime || !payload.SequenceNumber) {
      return NextResponse.json(
        {
          error: 'Invalid payload',
          required: ['CreateDate', 'CreateTime', 'SequenceNumber'],
        },
        { status: 400 }
      )
    }

    // 4. 通過 Hub 註冊服務處理心跳
    const result = await IoTHubRegistry.handleHeartbeat({
      venueId,
      courtName,
      publicAddress: publicAddress || request.headers.get('x-forwarded-for') || request.ip,
      sourcePort: sourcePort || 2000,
      payload: {
        CreateDate: payload.CreateDate,
        CreateTime: payload.CreateTime,
        CourtName: payload.CourtName || courtName,
        SequenceNumber: BigInt(payload.SequenceNumber),
      },
    })

    if (!result.success) {
      logger.error('Heartbeat registration failed', {
        venueId,
        courtName,
        reason: result.message,
      })

      return NextResponse.json(
        {
          error: 'Heartbeat registration failed',
          message: result.message,
        },
        { status: 400 }
      )
    }

    // 5. 記錄成功的心跳
    logger.info('Heartbeat received', {
      venueId,
      courtName,
      hubId: result.hubId,
      status: result.status,
      publicAddress,
    })

    // 6. 返回心跳確認回應
    // 格式同 Heartbeat API 規格
    const responsePayload = {
      CreateDate: new Date().toISOString().split('T')[0],
      CreateTime: new Date().toTimeString().split(' ')[0],
      CurrentTime: BigInt(Date.now()),
      CourtName: courtName,
      Status: 'Success',
      SequenceNumber: payload.SequenceNumber,
    }

    // 7. 也記錄此回應到 IoTApiResponse（追蹤所有API）
    try {
      await db.insert('IoTApiResponse', {
        id: `RESP-${Date.now()}`,
        venueId,
        courtName,
        endpoint: 'heartbeat',
        responsePayload: JSON.stringify(responsePayload),
        httpStatus: 200,
      })
    } catch (err) {
      // 忽略日誌記錄錯誤
      logger.debug('Failed to log heartbeat response', { error: err })
    }

    return NextResponse.json(responsePayload, { status: 200 })
  } catch (error) {
    logger.error('Heartbeat endpoint error', {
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

/**
 * GET /api/iot/broker/heartbeat — 查詢場館所有 Hub 狀態
 */
export async function GET(request: NextRequest) {
  try {
    const venueId = request.nextUrl.searchParams.get('venueId')

    if (!venueId) {
      return NextResponse.json(
        { error: 'Missing venueId parameter' },
        { status: 400 }
      )
    }

    // 查詢該場館的所有 Hub 狀態
    const hubStatus = await IoTHubRegistry.getVenueHubStatus(venueId)

    return NextResponse.json(
      {
        venueId,
        hubs: hubStatus,
        timestamp: new Date().toISOString(),
      },
      { status: 200 }
    )
  } catch (error) {
    logger.error('Heartbeat GET endpoint error', {
      error: error instanceof Error ? error.message : String(error),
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
