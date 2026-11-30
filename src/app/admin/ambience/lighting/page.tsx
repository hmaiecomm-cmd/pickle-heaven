import type { Metadata } from 'next'
import { pagePermission } from '@/lib/admin-auth'
import { Forbidden } from '@/components/admin/page-bits'
import LightingClient from './lighting-client'

export const metadata: Metadata = { title: '場景與燈光模式' }
export const dynamic = 'force-dynamic'

/** 伺服器端先核對「設備」權限，通過才載入前端控制台 */
export default async function LightingPage() {
  if ((await pagePermission('device')) === 'forbidden') return <Forbidden />
  return <LightingClient />
}
