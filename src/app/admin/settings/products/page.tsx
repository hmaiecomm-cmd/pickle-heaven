import type { Metadata } from 'next'
import { pagePermission } from '@/lib/admin-auth'
import { Forbidden, PageTitle } from '@/components/admin/page-bits'
import { prisma } from '@/lib/db'
import { listCategories } from '@/server/product-admin'
import { ProductEditor } from './product-editor'

export const metadata: Metadata = { title: '商品上架／商品設定' }
export const dynamic = 'force-dynamic'

export default async function ProductSettingsPage() {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return <Forbidden />
  const [categories, suppliers] = await Promise.all([
    listCategories(ctx.venueId),
    prisma.supplier.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true, code: true, status: true } }),
  ])

  return (
    <div>
      <PageTitle title="商品上架／商品設定" desc="管理商品分類，新增、編輯商品，設定價格與上下架。" />
      <ProductEditor categories={categories} suppliers={suppliers} />
    </div>
  )
}
