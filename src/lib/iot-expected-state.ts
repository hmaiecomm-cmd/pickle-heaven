import type { CircuitDef, CircuitInterval, CircuitOverride } from '@gh/iot-contract'

/** 狀態回報超過這麼久沒更新，就不再當成現場實際狀態 */
export const IOT_STATUS_STALE_MS = 10 * 60_000

export const IOT_SOURCE_LABEL: Record<string, string> = {
  BOOKING: '預約控制',
  EVENT: '活動場次',
  BLOCKED: '維護封場',
  BUSINESS_HOURS: '營業時間',
  NIGHT: '夜間規則',
  CUSTOM: '自訂排程',
  MANUAL: '手動控制',
  ALWAYS_ON: '24 小時供電',
  SCHEDULE_OFF: '排程關閉',
  RESERVED: '預留',
}

/** 依場館計畫算出迴路此刻「應該」的狀態與控制來源（與地端執行計畫的規則相同：手動優先，其次時段） */
export function expectedState(c: CircuitDef, plan: { timeline: CircuitInterval[]; overrides: CircuitOverride[] }, t: number): { state: 'ON' | 'OFF'; source: string } {
  const ovr = plan.overrides.find((o) => o.circuit === c.no)
  if (ovr) return { state: ovr.state, source: 'MANUAL' }
  if (c.kind === 'ALWAYS_ON') return { state: 'ON', source: 'ALWAYS_ON' }
  if (c.kind === 'RESERVED') return { state: 'OFF', source: 'RESERVED' }
  const iv = plan.timeline.find((i) => i.circuit === c.no && Date.parse(i.start) <= t && t < Date.parse(i.end))
  return iv ? { state: 'ON', source: iv.reason } : { state: 'OFF', source: 'SCHEDULE_OFF' }
}
