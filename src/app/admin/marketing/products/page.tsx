import type { Metadata } from 'next'
import { pagePermission } from '@/lib/admin-auth'
import { can } from '@/lib/admin-permissions'
import { prisma } from '@/lib/db'
import { Forbidden, PageTitle } from '@/components/admin/page-bits'
import { ProductsClient } from './products-client'

export const metadata: Metadata = { title: '商品與庫存' }
export const dynamic = 'force-dynamic'

export default async function ProductsPage() {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return <Forbidden />

  const products = await prisma.product.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      inventory: {
        include: {
          transactions: {
            orderBy: { createdAt: 'desc' },
            take: 5,
          },
        },
      },
    },
  })

  return (
    <div>
      <PageTitle
        title="商品與庫存"
        desc="管理商品資料、庫存數量、進出貨記錄。支援批量上下架、庫存調整。"
      />
      <ProductsClient products={products} canEdit={can(ctx.role, 'marketing')} />
    </div>
  )
}
