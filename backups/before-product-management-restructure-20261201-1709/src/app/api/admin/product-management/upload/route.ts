import { NextRequest, NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/session'
import { writeFile, mkdir } from 'fs/promises'
import { join } from 'path'
import { existsSync } from 'fs'

/**
 * POST /api/admin/product-management/upload
 * 上傳商品圖片（本地存儲或集成雲服務）
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser()
    if (!user || user.role !== 'ADMIN') {
      return NextResponse.json({ error: '無權限' }, { status: 403 })
    }

    const formData = await request.formData()
    const file = formData.get('file') as File

    if (!file) {
      return NextResponse.json({ error: '沒有上傳文件' }, { status: 400 })
    }

    // 驗證文件類型
    if (!file.type.startsWith('image/')) {
      return NextResponse.json({ error: '只接受圖片文件' }, { status: 400 })
    }

    // 驗證文件大小（限制 5MB）
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: '文件大小超過 5MB 限制' }, { status: 400 })
    }

    // 本地存儲方案（後續可改為 Cloudinary/S3）
    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    // 生成唯一文件名
    const timestamp = Date.now()
    const filename = `${timestamp}-${file.name.replace(/[^a-zA-Z0-9.-]/g, '')}`
    const uploadDir = join(process.cwd(), 'public', 'uploads', 'products')

    // 確保目錄存在
    if (!existsSync(uploadDir)) {
      await mkdir(uploadDir, { recursive: true })
    }

    const filepath = join(uploadDir, filename)
    await writeFile(filepath, buffer)

    // 返回可訪問的 URL
    const imageUrl = `/uploads/products/${filename}`

    return NextResponse.json({
      success: true,
      imageUrl,
      filename,
      size: file.size,
    })
  } catch (error) {
    console.error('[API] POST /admin/product-management/upload error:', error)
    return NextResponse.json({ error: '上傳失敗' }, { status: 500 })
  }
}
