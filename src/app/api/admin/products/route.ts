import { NextRequest, NextResponse } from 'next/server'
import { pagePermission } from '@/lib/admin-auth'
import { prisma } from '@/lib/db'
import { createProduct, deleteProduct, ProductInputError, updateProduct } from '@/server/product-admin'

export const dynamic = 'force-dynamic'

/**
 * GET /api/admin/products
 * 商品列表（帶搜尋和篩選）
 */
export async function GET(req: NextRequest) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const url = new URL(req.url)
  const q = url.searchParams.get('q') || ''
  const categoryId = url.searchParams.get('categoryId') || ''
  const status = url.searchParams.get('status') || ''
  const page = parseInt(url.searchParams.get('page') || '1')
  const pageSize = 20

  const where: any = {}

  if (q) {
    where.OR = [
      { name: { contains: q } },
      { sku: { contains: q } },
      { code: { contains: q } },
    ]
  }

  if (categoryId) where.categoryId = categoryId
  if (status) where.status = status

  const [products, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: {
        images: { orderBy: { sortOrder: 'asc' } },
        inventory: true,
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.product.count({ where }),
  ])

  return NextResponse.json({
    data: products.map((p) => ({
      ...p,
      images: p.images || [],
    })),
    total,
    page,
    pageSize,
    pages: Math.ceil(total / pageSize),
  })
}

/**
 * POST /api/admin/products
 * 新增商品
 */
export async function POST(req: NextRequest) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  try {
    return NextResponse.json(await createProduct(ctx.venueId, await req.json()))
  } catch (e) {
    return inputError(e)
  }
}

/**
 * PATCH /api/admin/products
 * 更新商品（只接受可編輯欄位）
 */
export async function PATCH(req: NextRequest) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const url = new URL(req.url)
  const id = url.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'ID required' }, { status: 400 })
  try {
    return NextResponse.json(await updateProduct(id, await req.json()))
  } catch (e) {
    return inputError(e)
  }
}

function inputError(e: unknown) {
  if (e instanceof ProductInputError) return NextResponse.json({ error: e.message }, { status: 400 })
  throw e
}

/**
 * DELETE /api/admin/products
 * 刪除商品
 */
export async function DELETE(req: NextRequest) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const url = new URL(req.url)
  const id = url.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'ID required' }, { status: 400 })

  try {
    await deleteProduct(id)
  } catch (e) {
    return inputError(e)
  }

  return NextResponse.json({ success: true })
}
