import type { Metadata } from 'next'
import { pagePermission } from '@/lib/admin-auth'
import { prisma } from '@/lib/db'
import { Forbidden, PageTitle } from '@/components/admin/page-bits'
import { ProductEditor } from './product-editor'

export const metadata: Metadata = { title: '商品上架／商品設定' }
export const dynamic = 'force-dynamic'

export default async function ProductSettingsPage() {
  if ((await pagePermission('marketing')) === 'forbidden') return <Forbidden />
  const categories = await prisma.productCategory.findMany({
    orderBy: { sortOrder: 'asc' },
  })

  return (
    <div>
      <PageTitle title="商品上架／商品設定" desc="新增、編輯商品，設定價格與上下架狀態。" />
      <ProductEditor categories={categories} />
    </div>
  )
}
