import type { Metadata } from 'next'
import { pagePermission } from '@/lib/admin-auth'
import { Forbidden } from '@/components/admin/page-bits'
import AmbienceVoiceClient from './voice-client'

export const metadata: Metadata = { title: '語音廣播與音樂暖場' }
export const dynamic = 'force-dynamic'

/** 伺服器端先核對「設備」權限，通過才載入前端控制台 */
export default async function AmbiencePage() {
  if ((await pagePermission('device')) === 'forbidden') return <Forbidden />
  return <AmbienceVoiceClient />
}
