import { NextRequest, NextResponse } from 'next/server'
import { pagePermission } from '@/lib/admin-auth'
import { listImports } from '@/server/supplier-admin'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: '無權限' }, { status: 403 })
  const url = new URL(req.url)
  const supplierId = url.searchParams.get('supplierId')
  if (!supplierId) return NextResponse.json({ error: '缺少 supplierId' }, { status: 400 })
  return NextResponse.json({ data: await listImports(supplierId, url.searchParams.get('status')) })
}
