import { NextRequest, NextResponse } from 'next/server'
import { pagePermission } from '@/lib/admin-auth'
import { testConnection } from '@/server/supplier-integration'
import { parseEnv, supplierError } from '@/server/supplier-route-errors'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: '無權限' }, { status: 403 })
  try {
    const body = (await req.json().catch(() => ({}))) as { environment?: unknown }
    return NextResponse.json(await testConnection((await params).id, parseEnv(body.environment)))
  } catch (e) {
    return supplierError(e)
  }
}
