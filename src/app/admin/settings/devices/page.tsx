import type { Metadata } from 'next'
import { pagePermission } from '@/lib/admin-auth'
import { prisma } from '@/lib/db'
import { deviceIntegration, DEVICE_TYPE_LABEL } from '@/server/monitor-service'
import { iotGatewayConfig } from '@/server/iot/gateway-client'
import { engineerVenues } from '@/server/iot/engineer'
import { Forbidden, PageTitle } from '@/components/admin/page-bits'
import { IntegrationClient } from './integration-client'

export const metadata: Metadata = { title: '設備串接' }
export const dynamic = 'force-dynamic'

export default async function DeviceSettingsPage() {
  if ((await pagePermission('settings')) === 'forbidden') return <Forbidden />
  const ctl = await pagePermission('device.control')
  const venues = ctl === 'forbidden' ? [] : await engineerVenues(ctl)
  const integ = await deviceIntegration()
  const devices = await prisma.device.findMany({ include: { court: { select: { name: true, sortOrder: true } } }, orderBy: [{ courtId: 'asc' }, { type: 'asc' }] })
  return (
    <div className="space-y-4">
      <PageTitle title="設備串接" desc="管理雲端平台與地端 Linux Edge PC、設備控制器及 IoT 設備之間的 API 連線與測試。" />

      {ctl === 'forbidden' ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-muted">連線狀態、API 測試與診斷需要「設備控制（device.control）」權限，請聯絡管理員開通。</section>
      ) : (
        <IntegrationClient venues={venues} configured={iotGatewayConfig() !== null} gatewayUrl={iotGatewayConfig()?.url ?? null} />
      )}

      <section className="rounded-2xl border border-zinc-200 bg-white p-4">
        <h2 className="text-sm font-semibold">設備紀錄（{devices.length}）</h2>
        <p className="mt-1 text-xs text-muted">舊版設備清單（Device 表），不經 IoT Gateway 回報；{integ.mode === 'SIMULATED' ? '目前為展示環境的模擬設備。' : '狀態一律視為「尚未串接」，現場實際狀態請看上方設備連線狀態。'}</p>
        <ul className="mt-2 divide-y divide-zinc-100 text-sm">
          {devices.map((d) => (
            <li key={d.id} className="flex justify-between py-1.5">
              <span>
                {d.court.name}・{DEVICE_TYPE_LABEL[d.type] ?? d.type}・{d.name}
              </span>
              <span className="text-xs text-muted">{integ.mode === 'SIMULATED' ? `${d.status}（模擬）` : '尚未串接'}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
