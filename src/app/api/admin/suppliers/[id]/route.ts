import { NextRequest, NextResponse } from 'next/server'
import { pagePermission } from '@/lib/admin-auth'
import { getSupplier, runSupplierAction, updateSupplier } from '@/server/supplier-admin'
import { supplierError } from '@/server/supplier-route-errors'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: Ctx) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: '無權限' }, { status: 403 })
  try {
    return NextResponse.json(await getSupplier((await params).id))
  } catch (e) {
    return supplierError(e)
  }
}

/** 編輯供應商資料與金鑰 */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: '無權限' }, { status: 403 })
  try {
    return NextResponse.json(await updateSupplier((await params).id, await req.json(), ctx.username))
  } catch (e) {
    return supplierError(e)
  }
}

/** 授權狀態操作：{ action: 'SUBMIT' | 'AUTHORIZE' | 'SUSPEND' | 'TERMINATE' } */
export async function POST(req: NextRequest, { params }: Ctx) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: '無權限' }, { status: 403 })
  try {
    const body = (await req.json()) as { action?: unknown }
    return NextResponse.json(await runSupplierAction((await params).id, body.action, ctx.username))
  } catch (e) {
    return supplierError(e)
  }
}
