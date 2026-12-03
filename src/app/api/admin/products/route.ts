import { NextRequest, NextResponse } from 'next/server'
import { pagePermission } from '@/lib/admin-auth'
import { prisma } from '@/lib/db'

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

  const body = await req.json()
  const { name, description, categoryId, sku, price, msrp } = body

  const date = new Date().toISOString().split('T')[0].replace(/-/g, '')
  const random = Math.random().toString(36).substring(2, 6).toUpperCase()
  const code = `PD-${date}-${random}`

  const product = await prisma.product.create({
    data: {
      code,
      name,
      description,
      categoryId,
      sku,
      price,
      msrp,
      venueId: ctx.venueId!,
      status: 'INACTIVE',
    },
    include: { images: true, inventory: true },
  })

  // 建立庫存紀錄
  await prisma.productInventory.create({
    data: {
      productId: product.id,
      currentQuantity: 0,
      availableQuantity: 0,
    },
  })

  return NextResponse.json(product)
}

/**
 * PATCH /api/admin/products
 * 更新商品
 */
export async function PATCH(req: NextRequest) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const url = new URL(req.url)
  const id = url.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'ID required' }, { status: 400 })

  const body = await req.json()

  const product = await prisma.product.update({
    where: { id },
    data: body,
    include: { images: true, inventory: true },
  })

  return NextResponse.json(product)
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

  await prisma.product.delete({ where: { id } })

  return NextResponse.json({ success: true })
}
