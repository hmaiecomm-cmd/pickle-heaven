import { NextRequest, NextResponse } from 'next/server'
import { pagePermission } from '@/lib/admin-auth'
import { createSupplier, listSuppliers } from '@/server/supplier-admin'
import { supplierError } from '@/server/supplier-route-errors'

export const dynamic = 'force-dynamic'

export async function GET() {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: '無權限' }, { status: 403 })
  return NextResponse.json({ data: await listSuppliers() })
}

export async function POST(req: NextRequest) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: '無權限' }, { status: 403 })
  try {
    return NextResponse.json(await createSupplier(await req.json(), ctx.username), { status: 201 })
  } catch (e) {
    return supplierError(e)
  }
}
