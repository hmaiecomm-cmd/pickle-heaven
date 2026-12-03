/**
 * IoT 儀表板 API
 *
 * GET /api/admin/iot/dashboard
 */

import { NextRequest } from 'next/server'
import { pagePermission } from '@/lib/admin-auth'
import { gatewayErrorResponse } from '@/server/iot/edge-logs'
import { engineerVenues, overview } from '@/server/iot/engineer'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const ctx = await pagePermission('device')
  if (ctx === 'forbidden') return Response.json({ error: '權限不足' }, { status: 403 })

  try {
    const venues = await engineerVenues(ctx)
    if (venues.length === 0) {
      return Response.json({
        error: 'NO_VENUE',
        message: '還沒有場館設定場館代碼（Venue.siteCode）',
        venues: [],
        hubs: [],
        devices: [],
      })
    }

    // 取得所有場館的概覽信息
    const overviews = await Promise.all(venues.map(v => overview(v).catch(e => ({ error: e.message, venue: v }))))

    return Response.json({
      error: null,
      venues,
      overviews,
    })
  } catch (e) {
    return gatewayErrorResponse(e)
  }
}
