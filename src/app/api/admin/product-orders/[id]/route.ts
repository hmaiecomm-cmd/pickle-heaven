import { NextRequest, NextResponse } from 'next/server'
import { pagePermission } from '@/lib/admin-auth'
import { can } from '@/lib/admin-permissions'
import { getProductOrderDetail, ProductOrderActionError, REFUND_ACTIONS, runProductOrderAction, type ProductOrderAction } from '@/server/product-orders-admin'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

/** GET /api/admin/product-orders/:id — 商品訂單完整明細（含付款、退款、出貨、庫存異動、操作紀錄） */
export async function GET(_req: NextRequest, { params }: Params) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: '無權限' }, { status: 403 })
  const detail = await getProductOrderDetail((await params).id)
  if (!detail) return NextResponse.json({ error: '訂單不存在' }, { status: 404 })
  return NextResponse.json({ data: detail, perms: { refund: can(ctx.role, 'refund') } })
}

/** POST /api/admin/product-orders/:id — 執行訂單操作，body: { action, ...欄位 } */
export async function POST(req: NextRequest, { params }: Params) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: '無權限' }, { status: 403 })
  const body = (await req.json().catch(() => null)) as ProductOrderAction | null
  if (!body || typeof body.action !== 'string') return NextResponse.json({ error: '缺少操作類型' }, { status: 400 })
  if (REFUND_ACTIONS.has(body.action) && !can(ctx.role, 'refund')) return NextResponse.json({ error: '目前帳號沒有退款核准權限' }, { status: 403 })
  try {
    await runProductOrderAction((await params).id, body, ctx.username)
  } catch (e) {
    if (e instanceof ProductOrderActionError) return NextResponse.json({ error: e.message }, { status: 400 })
    throw e
  }
  return NextResponse.json({ success: true })
}
