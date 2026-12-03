/**
 * Cron Job: /api/cron/iot-watchdog
 *
 * 定期執行 Hub 心跳檢查
 * 應通過 Vercel Cron 或其他定時服務調用（建議每 30 秒）
 *
 * 也可手動調用測試：
 * curl -X POST http://localhost:3000/api/cron/iot-watchdog
 */

import { NextRequest, NextResponse } from 'next/server'
import { IoTWatchdog } from '~/server/iot-watchdog'
import { logger } from '~/lib/logger'

// Vercel Cron Job 授權
const CRON_SECRET = process.env.CRON_SECRET || 'dev'

export async function POST(request: NextRequest) {
  try {
    // 驗證 Cron 授權（可選，開發環境可跳過）
    const authHeader = request.headers.get('authorization')
    if (process.env.NODE_ENV === 'production') {
      if (authHeader !== `Bearer ${CRON_SECRET}`) {
        logger.warn('Unauthorized Cron attempt')
        return NextResponse.json(
          { error: 'Unauthorized' },
          { status: 401 }
        )
      }
    }

    logger.info('IoT Watchdog Cron started')

    const startTime = Date.now()

    // 1. 執行 Hub 監控檢查
    const checkStats = await IoTWatchdog.checkAllHubs()

    // 2. 清理過期的告警（每天一次即可）
    const cleanupCount = await IoTWatchdog.cleanupOldAlerts()

    // 3. 生成報告
    const report = await IoTWatchdog.generateReport()

    const duration = Date.now() - startTime

    logger.info('IoT Watchdog Cron completed', {
      duration,
      checkStats,
      alertsDeleted: cleanupCount,
    })

    return NextResponse.json(
      {
        success: true,
        message: 'Watchdog check completed',
        duration,
        checkStats,
        alertsDeleted: cleanupCount,
        report,
      },
      { status: 200 }
    )
  } catch (error) {
    logger.error('Watchdog Cron failed', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    })

    return NextResponse.json(
      {
        error: 'Watchdog check failed',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}
