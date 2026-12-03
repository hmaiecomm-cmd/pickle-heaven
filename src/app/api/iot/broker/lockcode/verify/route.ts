/**
 * API Route: POST /api/iot/broker/lockcode/verify
 *
 * 驗證臨時密碼
 * 通常由訪客或系統調用（例如門禁機）
 */

import { NextRequest, NextResponse } from 'next/server'
import { IoTLockCodeManager } from '~/server/iot-lockcode-manager'
import { logger } from '~/lib/logger'

export async function POST(request: NextRequest) {
  try {
    // 1. 解析請求
    const body = await request.json()
    const { venueId, courtName, password } = body

    // 2. 驗證必填欄位
    if (!venueId || !courtName || !password) {
      return NextResponse.json(
        {
          error: 'Missing required fields',
          required: ['venueId', 'courtName', 'password'],
        },
        { status: 400 }
      )
    }

    // 3. 驗證密碼
    const result = await IoTLockCodeManager.verifyLockCode(
      venueId,
      courtName,
      password
    )

    // 4. 記錄驗證嘗試
    if (result.valid) {
      logger.info('Lock code verified successfully', {
        lockCodeId: result.lockCodeId,
        venueId,
        courtName,
      })
    } else {
      logger.warn('Lock code verification failed', {
        reason: result.message,
        venueId,
        courtName,
      })
    }

    // 5. 返回結果
    return NextResponse.json(
      {
        valid: result.valid,
        lockCodeId: result.lockCodeId,
        message: result.message,
      },
      { status: result.valid ? 200 : 401 }
    )
  } catch (error) {
    logger.error('Lock code verification error', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    })

    return NextResponse.json(
      {
        valid: false,
        message: 'Verification error',
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}
