import { NextRequest, NextResponse } from 'next/server'
import { pagePermission } from '@/lib/admin-auth'
import { approveImport, rejectImport } from '@/server/supplier-admin'
import { supplierError } from '@/server/supplier-route-errors'

export const dynamic = 'force-dynamic'

/**
 * 審核導入商品
 *   { action: 'APPROVE', categoryId, price, msrp?, sku?, name? } → 建立草稿商品
 *   { action: 'REJECT', reason? }
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: '無權限' }, { status: 403 })
  const id = (await params).id
  try {
    const body = (await req.json()) as Record<string, unknown>
    if (body.action === 'APPROVE') return NextResponse.json(await approveImport(id, body, ctx.venueId, ctx.username))
    if (body.action === 'REJECT') {
      await rejectImport(id, body.reason, ctx.username)
      return NextResponse.json({ ok: true })
    }
    return NextResponse.json({ error: 'action 只能是 APPROVE 或 REJECT' }, { status: 400 })
  } catch (e) {
    return supplierError(e)
  }
}
