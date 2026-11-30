import type { Metadata } from 'next'
import { pagePermission } from '@/lib/admin-auth'
import { Forbidden } from '@/components/admin/page-bits'
import LedClient from './led-client'

export const metadata: Metadata = { title: 'LED 智慧訊息看板' }
export const dynamic = 'force-dynamic'

/** 伺服器端先核對「設備」權限，通過才載入前端控制台 */
export default async function LedPage() {
  if ((await pagePermission('device')) === 'forbidden') return <Forbidden />
  return <LedClient />
}
