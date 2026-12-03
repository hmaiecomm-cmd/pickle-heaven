/**
 * Cron Job: /api/cron/iot-lockcode-cleanup
 *
 * 定期清理過期的臨時密碼
 * 應通過 Vercel Cron 或其他定時服務調用（建議每天一次）
 *
 * 也可手動調用測試：
 * curl -X POST http://localhost:3000/api/cron/iot-lockcode-cleanup
 */

import { NextRequest, NextResponse } from 'next/server'
import { IoTLockCodeManager } from '~/server/iot-lockcode-manager'
import { logger } from '~/lib/logger'

// Vercel Cron Job 授權
const CRON_SECRET = process.env.CRON_SECRET || 'dev'

export async function POST(request: NextRequest) {
  try {
    // 驗證 Cron 授權（可選，開發環境可跳過）
    const authHeader = request.headers.get('authorization')
    if (process.env.NODE_ENV === 'production') {
      if (authHeader !== `Bearer ${CRON_SECRET}`) {
        logger.warn('Unauthorized Cron attempt for lockcode cleanup')
        return NextResponse.json(
          { error: 'Unauthorized' },
          { status: 401 }
        )
      }
    }

    logger.info('IoT Lockcode cleanup Cron started')

    const startTime = Date.now()

    // 執行清理
    const cleanupResult = await IoTLockCodeManager.cleanupExpiredLockCodes()

    const duration = Date.now() - startTime

    logger.info('IoT Lockcode cleanup completed', {
      duration,
      cleanedCount: cleanupResult.cleaned,
    })

    return NextResponse.json(
      {
        success: true,
        message: 'Lock code cleanup completed',
        duration,
        cleanedCount: cleanupResult.cleaned,
      },
      { status: 200 }
    )
  } catch (error) {
    logger.error('Lockcode cleanup Cron failed', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    })

    return NextResponse.json(
      {
        error: 'Cleanup failed',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}
