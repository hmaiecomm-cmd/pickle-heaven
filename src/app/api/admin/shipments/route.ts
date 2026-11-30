import { NextRequest, NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/session'
import { prisma } from '@/lib/db'

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser()
    if (!user || (user.role !== 'ADMIN' && user.role !== 'STAFF')) {
      return NextResponse.json({ error: '無權限' }, { status: 403 })
    }

    const shipments = await prisma.shipment.findMany({
      include: {
        order: { select: { id: true, code: true, recipientName: true } },
        items: { include: { product: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    })

    return NextResponse.json(shipments)
  } catch (error) {
    console.error('[API] GET shipments error:', error)
    return NextResponse.json({ error: '取得出貨單失敗' }, { status: 500 })
  }
}
