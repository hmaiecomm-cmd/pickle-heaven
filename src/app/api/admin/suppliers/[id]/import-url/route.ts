import { NextRequest, NextResponse } from 'next/server'
import { pagePermission } from '@/lib/admin-auth'
import { importProductFromUrl } from '@/server/supplier-page-import'
import { supplierError } from '@/server/supplier-route-errors'

export const dynamic = 'force-dynamic'

/** 從供應商官網商品頁匯入：{ url } → 建立／更新一筆待審核導入紀錄 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: '無權限' }, { status: 403 })
  try {
    const body = (await req.json().catch(() => ({}))) as { url?: unknown }
    return NextResponse.json(await importProductFromUrl((await params).id, body.url, ctx.username))
  } catch (e) {
    return supplierError(e)
  }
}
