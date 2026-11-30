import type { Metadata } from 'next'
import { pagePermission } from '@/lib/admin-auth'
import { Forbidden, PageTitle } from '@/components/admin/page-bits'
import { OutboundClient } from './outbound-client'

export const metadata: Metadata = { title: '出貨管理' }
export const dynamic = 'force-dynamic'

export default async function OutboundPage() {
  const ctx = await pagePermission('settings')
  if (ctx === 'forbidden') return <Forbidden />

  return (
    <div>
      <PageTitle title="出貨管理" desc="管理商品訂單出貨、物流追蹤、退貨" />
      <OutboundClient />
    </div>
  )
}
