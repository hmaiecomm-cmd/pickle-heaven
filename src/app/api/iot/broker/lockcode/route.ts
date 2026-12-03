/**
 * API Route: POST /api/iot/broker/lockcode
 *
 * 核發臨時門禁密碼
 * 用於訪客或臨時授權
 */

import { NextRequest, NextResponse } from 'next/server'
import { IoTLockCodeManager } from '~/server/iot-lockcode-manager'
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
      guestName,
      guestPhone,
      guestEmail,
      purpose,
      validityDays,
    } = body

    // 3. 驗證必填欄位
    if (!venueId || !courtName) {
      return NextResponse.json(
        {
          error: 'Missing required fields',
          required: ['venueId', 'courtName'],
        },
        { status: 400 }
      )
    }

    // 4. 計算有效期
    const startDate = new Date()
    const endDate = new Date(
      startDate.getTime() + (validityDays ?? 30) * 24 * 60 * 60 * 1000
    )

    // 5. 生成密碼
    const result = await IoTLockCodeManager.generateLockCode({
      venueId,
      courtName,
      guestName: guestName || undefined,
      guestPhone: guestPhone || undefined,
      guestEmail: guestEmail || undefined,
      startDate,
      endDate,
      purpose: purpose || 'Guest Access',
      createdBy: auth.userId,
    })

    logger.info('Lock code issued', {
      lockCodeId: result.lockCodeId,
      venueId,
      courtName,
      guestName,
    })

    // 6. 返回結果
    return NextResponse.json(
      {
        success: result.success,
        lockCodeId: result.lockCodeId,
        password: result.password,
        expiresAt: result.expiresAt,
        status: result.status,
        syncStatus: result.syncStatus,
      },
      { status: 200 }
    )
  } catch (error) {
    logger.error('Lock code issuance failed', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    })

    return NextResponse.json(
      {
        success: false,
        error: 'Lock code issuance failed',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}

/**
 * API Route: GET /api/iot/broker/lockcode
 *
 * 查詢場館活躍密碼列表
 */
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
    const venueId = searchParams.get('venueId')

    if (!venueId) {
      return NextResponse.json(
        {
          error: 'Missing required parameter',
          required: 'venueId',
        },
        { status: 400 }
      )
    }

    // 3. 查詢活躍密碼
    const activeCodes = await IoTLockCodeManager.getActiveCodesForVenue(venueId)

    logger.debug('Lock codes retrieved', {
      venueId,
      count: activeCodes.length,
    })

    // 4. 返回結果
    return NextResponse.json(
      {
        success: true,
        venueId,
        activeCodes,
        count: activeCodes.length,
      },
      { status: 200 }
    )
  } catch (error) {
    logger.error('Lock code query failed', {
      error: error instanceof Error ? error.message : String(error),
    })

    return NextResponse.json(
      {
        success: false,
        error: 'Lock code query failed',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}
