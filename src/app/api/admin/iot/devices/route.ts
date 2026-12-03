/**
 * API Route: GET /api/admin/iot/devices
 *
 * 查詢場館所有設備與其狀態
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

    if (!venueId) {
      return NextResponse.json(
        {
          error: 'Missing required parameter',
          required: 'venueId',
        },
        { status: 400 }
      )
    }

    // 3. 查詢場館
    const venue = await db.query.Venue.findFirst({
      where: { id: venueId },
    })

    if (!venue) {
      return NextResponse.json(
        { error: 'Venue not found', venueId },
        { status: 404 }
      )
    }

    // 4. 查詢所有設備
    const devices = await db.query.Circuit.findMany({
      where: { venueId },
      orderBy: { name: 'asc' },
    })

    // 5. 增強設備數據
    const enrichedDevices = devices.map(device => ({
      id: device.id,
      name: device.name,
      equipmentCode: device.equipmentCode,
      courtName: device.courtName,
      status: device.actualState || 'OFF',
      expectedState: device.expectedState,
      actualState: device.actualState,
      lastDeviceReport: device.lastDeviceReport,
      type: device.type,
      controlSource: device.controlSource,
      hubId: device.hubId,
    }))

    logger.info('Device list retrieved', {
      venueId,
      count: enrichedDevices.length,
    })

    // 6. 返回結果
    return NextResponse.json(
      {
        success: true,
        venueId,
        venueName: venue.name,
        devices: enrichedDevices,
        count: enrichedDevices.length,
      },
      { status: 200 }
    )
  } catch (error) {
    logger.error('Device list query failed', {
      error: error instanceof Error ? error.message : String(error),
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
