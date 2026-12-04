import { NextRequest, NextResponse } from 'next/server'
import { pagePermission } from '@/lib/admin-auth'
import { syncProducts } from '@/server/supplier-integration'
import { parseEnv, supplierError } from '@/server/supplier-route-errors'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: '無權限' }, { status: 403 })
  try {
    const body = (await req.json().catch(() => ({}))) as { environment?: unknown }
    return NextResponse.json(await syncProducts((await params).id, parseEnv(body.environment)))
  } catch (e) {
    return supplierError(e)
  }
}
