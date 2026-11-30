import type { Metadata } from 'next'
import { pagePermission } from '@/lib/admin-auth'
import { Forbidden, PageTitle } from '@/components/admin/page-bits'
import { InboundClient } from './inbound-client'

export const metadata: Metadata = { title: '進貨管理' }
export const dynamic = 'force-dynamic'

export default async function InboundPage() {
  const ctx = await pagePermission('settings')
  if (ctx === 'forbidden') return <Forbidden />

  return (
    <div>
      <PageTitle title="進貨管理" desc="管理商品進貨單、供應商、庫存補充" />
      <InboundClient />
    </div>
  )
}
