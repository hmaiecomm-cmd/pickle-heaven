import { NextRequest, NextResponse } from 'next/server'
import { pagePermission } from '@/lib/admin-auth'
import { prisma } from '@/lib/db'

export const dynamic = 'force-dynamic'
export const config = { api: { bodyParser: { sizeLimit: '5mb' } } }

export async function POST(req: NextRequest) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const formData = await req.formData()
  const file = formData.get('file') as File
  const productId = formData.get('productId') as string
  const isCover = formData.get('isCover') === 'true'

  if (!file) return NextResponse.json({ error: 'No file' }, { status: 400 })
  if (!productId) return NextResponse.json({ error: 'No productId' }, { status: 400 })

  if (file.size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: 'File too large' }, { status: 400 })
  }

  if (!file.type.startsWith('image/')) {
    return NextResponse.json({ error: 'Invalid file type' }, { status: 400 })
  }

  // 轉換為 Base64
  const bytes = await file.arrayBuffer()
  const base64 = Buffer.from(bytes).toString('base64')
  const dataUrl = `data:${file.type};base64,${base64}`

  // 保存圖片記錄
  if (isCover) {
    await prisma.productImage.updateMany({
      where: { productId, isCover: true },
      data: { isCover: false },
    })
  }

  const image = await prisma.productImage.create({
    data: {
      productId,
      url: dataUrl,
      isCover: isCover || false,
      sortOrder: 0,
    },
  })

  return NextResponse.json(image)
}
