import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { pagePermission } from '@/lib/admin-auth'
import { Forbidden, PageTitle } from '@/components/admin/page-bits'
import { listCategories } from '@/server/product-admin'
import { getSupplier, SupplierInputError } from '@/server/supplier-admin'
import { SupplierDetail, type ApiLogDTO, type WebhookLogDTO } from './supplier-detail'
import type { SupplierDTO } from '../supplier-form'

export const metadata: Metadata = { title: '供應商詳情' }
export const dynamic = 'force-dynamic'

export default async function SupplierDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await pagePermission('marketing')
  if (ctx === 'forbidden') return <Forbidden />
  let data: Awaited<ReturnType<typeof getSupplier>>
  try {
    data = await getSupplier((await params).id)
  } catch (e) {
    if (e instanceof SupplierInputError) notFound()
    throw e
  }
  const categories = (await listCategories(ctx.venueId)).map((c) => ({ id: c.id, name: c.name }))
  const plain = JSON.parse(JSON.stringify(data)) as { supplier: SupplierDTO; apiLogs: ApiLogDTO[]; webhookLogs: WebhookLogDTO[] }

  return (
    <div>
      <PageTitle
        title={plain.supplier.name}
        desc={`${plain.supplier.code}${plain.supplier.companyName ? `・${plain.supplier.companyName}` : ''}`}
        right={<Link href="/admin/suppliers" className="text-sm text-brand-700 hover:underline">← 供應商列表</Link>}
      />
      <SupplierDetail {...plain} categories={categories} />
    </div>
  )
}
