/**
 * API Route: GET /api/admin/iot/analytics/export
 *
 * 匯出 IoT 分析數據為 CSV 或 JSON
 */

import { NextRequest, NextResponse } from 'next/server'
import { validateAuth } from '~/lib/auth'
import { db } from '~/lib/db'
import { logger } from '~/lib/logger'

export async function GET(request: NextRequest) {
  try {
    // 1. 驗證授權
    const auth = await validateAuth(request)
    if (!auth || auth.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // 2. 解析參數
    const { searchParams } = new URL(request.url)
    const venueId = searchParams.get('venueId')
    const format = searchParams.get('format') || 'csv'
    const startDate = new Date(
      searchParams.get('startDate') || Date.now() - 7 * 24 * 60 * 60 * 1000
    )
    const endDate = new Date(searchParams.get('endDate') || Date.now())

    if (!venueId || !['csv', 'json'].includes(format)) {
      return NextResponse.json(
        { error: 'Invalid parameters' },
        { status: 400 }
      )
    }

    // 3. 查詢命令數據
    const commands = await db.query.CommandAuditLog.findMany({
      where: {
        venueId,
        createdAt: { gte: startDate, lte: endDate },
      },
      orderBy: { createdAt: 'desc' },
    })

    // 4. 轉換為匯出格式
    const data = commands.map(cmd => ({
      commandId: cmd.commandId,
      equipment: cmd.equipmentCode,
      channel: cmd.channel,
      status: cmd.status,
      duration: cmd.duration,
      retryCount: cmd.retryCount,
      createdAt: cmd.createdAt.toISOString(),
      requestedBy: cmd.requestedBy,
    }))

    // 5. 生成輸出
    let output: string | Buffer
    let contentType: string
    let filename: string

    if (format === 'csv') {
      // CSV 格式
      const headers = [
        'Command ID',
        'Equipment',
        'Channel',
        'Status',
        'Duration (ms)',
        'Retries',
        'Created At',
        'Requested By',
      ]

      const rows = data.map(d => [
        d.commandId,
        d.equipment,
        d.channel || '-',
        d.status,
        d.duration || '-',
        d.retryCount || 0,
        d.createdAt,
        d.requestedBy,
      ])

      output =
        [headers.map(h => `"${h}"`).join(',')]
          .concat(rows.map(r => r.map(v => `"${v}"`).join(',')))
          .join('\n')

      contentType = 'text/csv; charset=utf-8'
      filename = `iot-analytics-${venueId}-${Date.now()}.csv`
    } else {
      // JSON 格式
      output = JSON.stringify(
        {
          venueId,
          exportedAt: new Date().toISOString(),
          dateRange: {
            startDate: startDate.toISOString(),
            endDate: endDate.toISOString(),
          },
          totalRecords: data.length,
          data,
        },
        null,
        2
      )

      contentType = 'application/json; charset=utf-8'
      filename = `iot-analytics-${venueId}-${Date.now()}.json`
    }

    logger.info('Analytics data exported', {
      venueId,
      format,
      recordCount: data.length,
    })

    // 6. 返回下載
    return new NextResponse(output, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    })
  } catch (error) {
    logger.error('Analytics export failed', {
      error: error instanceof Error ? error.message : String(error),
    })

    return NextResponse.json(
      {
        success: false,
        error: 'Export failed',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}
