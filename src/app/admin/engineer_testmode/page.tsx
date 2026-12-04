/**
 * 地端 IoT 控制與監控中心 — /admin/engineer_testmode
 *
 * 1. 控制與監控中心：今日預約時間軸、球場與公共設備的排程狀態對照場館回報的實際狀態、經 Gateway 下指令
 * 2. 一鍵切換連線對象：實體 IoT PC ↔ 網頁模擬器（場館 siteCode / siteCode-sim）
 * 3. 鏡像、下行參數、上行／下行流量、錯誤 log、攝影機
 * 4. 測試台：從雲端對場館電腦跑 20 多個情境（含邊界與故障）
 *
 * 所有資料與指令都經 /api/admin/engineer → IoT Gateway，瀏覽器不直接連場館電腦。
 */

import type { Metadata } from 'next'
import { pagePermission } from '@/lib/admin-auth'
import { Forbidden, PageTitle } from '@/components/admin/page-bits'
import { iotGatewayConfig } from '@/server/iot/gateway-client'
import { engineerVenues } from '@/server/iot/engineer'
import { EngineerClient } from './engineer-client'

export const metadata: Metadata = { title: '智慧球場 IoT 控制與監控中心' }
export const dynamic = 'force-dynamic'

export default async function EngineerTestModePage() {
  const ctx = await pagePermission('device.control')
  if (ctx === 'forbidden') return <Forbidden />
  const venues = await engineerVenues(ctx)
  return (
    <div>
      <PageTitle
        title="智慧球場 IoT 控制與監控中心"
        desc="今日預約、球場與公共設備的即時狀態與控制；切換網頁模擬器／實體場館電腦、檢視場館回報、跑測試情境。"
      />
      <EngineerClient venues={venues} configured={iotGatewayConfig() !== null} gatewayUrl={iotGatewayConfig()?.url ?? null} />
    </div>
  )
}
