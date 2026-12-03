import { NextRequest, NextResponse } from 'next/server'
import { pagePermission } from '@/lib/admin-auth'
import { prisma } from '@/lib/db'

export async function GET(request: NextRequest) {
  try {
    if ((await pagePermission('marketing')) === 'forbidden') {
      return NextResponse.json({ error: '無權限' }, { status: 403 })
    }

    const suppliers = await prisma.supplier.findMany({
      where: { active: true },
      orderBy: { name: 'asc' },
    })

    return NextResponse.json(suppliers)
  } catch (error) {
    console.error('[API] GET suppliers error:', error)
    return NextResponse.json({ error: '取得供應商失敗' }, { status: 500 })
  }
}
