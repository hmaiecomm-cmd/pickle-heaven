import { NextRequest, NextResponse } from 'next/server'
import { pagePermission } from '@/lib/admin-auth'
import { createCategory, deleteCategory, listCategories, ProductInputError, renameCategory } from '@/server/product-admin'

export const dynamic = 'force-dynamic'

function inputError(e: unknown) {
  if (e instanceof ProductInputError) return NextResponse.json({ error: e.message }, { status: 400 })
  throw e
}

export async function GET() {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  return NextResponse.json({ data: await listCategories(ctx.venueId) })
}

export async function POST(req: NextRequest) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  try {
    return NextResponse.json(await createCategory(ctx.venueId, await req.json()))
  } catch (e) {
    return inputError(e)
  }
}

export async function PATCH(req: NextRequest) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'ID required' }, { status: 400 })
  try {
    return NextResponse.json(await renameCategory(id, await req.json()))
  } catch (e) {
    return inputError(e)
  }
}

export async function DELETE(req: NextRequest) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'ID required' }, { status: 400 })
  try {
    await deleteCategory(id)
    return NextResponse.json({ success: true })
  } catch (e) {
    return inputError(e)
  }
}
