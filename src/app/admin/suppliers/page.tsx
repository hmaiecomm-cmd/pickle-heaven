import type { Metadata } from 'next'
import { pagePermission } from '@/lib/admin-auth'
import { Forbidden, PageTitle } from '@/components/admin/page-bits'
import { listSuppliers } from '@/server/supplier-admin'
import { SuppliersClient } from './suppliers-client'
import type { SupplierDTO } from './supplier-form'

export const metadata: Metadata = { title: '供應商管理' }
export const dynamic = 'force-dynamic'

export default async function SuppliersPage() {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return <Forbidden />
  const rows = JSON.parse(JSON.stringify(await listSuppliers())) as Array<SupplierDTO & { productCount: number; pendingImports: number }>

  return (
    <div>
      <PageTitle title="供應商管理" desc="取得供應商授權後，透過 API 把對方商品同步進來，經審核才會成為平台商品。沒有 API 的供應商只能用導流連結或人工處理。" />
      <SuppliersClient initial={rows} />
    </div>
  )
}
