import 'server-only'
import { isDemoTenant, prisma } from '@/lib/db'
import { now } from '@/lib/time'
import { gateway, GatewayError, iotGatewayConfig } from './gateway-client'
import { buildLockCodes, buildSitePlan } from './site-plan'

/**
 * 把場館計畫推到 IoT Gateway。內容沒變 Gateway 不會遞增版本，所以可以放心多推。
 * 觸發時機：
 *   - 訂單付款／取消／退款後（syncSlotPasswordsForBookingSafe）
 *   - 手動開關迴路、恢復排程後
 *   - 每 15 分鐘排程（/api/cron/slot-passwords），讓 48 小時視窗往前滾動並涵蓋活動、封場、排程修改
 * 展示環境與未設定 Gateway／場館代碼時不做任何事。
 */

export function iotEnabled() {
  return iotGatewayConfig() !== null
}

export type LockPushResult = { seq: number; changed: boolean; added: number; deleted: number; count: number } | { error: string } | null

export async function pushSitePlan(venueId: string): Promise<{ siteId: string; rev: number; changed: boolean; lock: LockPushResult } | null> {
  if (!iotEnabled() || (await isDemoTenant())) return null
  const at = now()
  const plan = await buildSitePlan(venueId, at)
  if (!plan) return null
  let r
  try {
    r = await gateway.putPlan(plan)
  } catch (err) {
    // 第一次推送時 Gateway 尚未建立場館 → 建立後重試
    if (!(err instanceof GatewayError && err.status === 404)) throw err
    const venue = await prisma.venue.findUnique({ where: { id: venueId }, select: { name: true } })
    const name = venue?.name ?? plan.siteId
    await gateway.upsertSite(plan.siteId, plan.siteId.endsWith('-sim') ? `${name}（模擬器）` : name, venueId)
    r = await gateway.putPlan(plan)
  }
  return { siteId: plan.siteId, ...r, lock: await pushLockCodes(venueId, at) }
}

/** 30 天門鎖密碼；失敗（例如 Gateway 尚未升級）不影響計畫推送，48 小時內的密碼仍在計畫裡 */
async function pushLockCodes(venueId: string, at: Date): Promise<LockPushResult> {
  try {
    const body = await buildLockCodes(venueId, at)
    return body ? await gateway.putLockCodes(body) : null
  } catch (err) {
    return { error: err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300) }
  }
}

/** 不讓 IoT 失敗影響訂單、後台操作本身；新版本與失敗都寫入稽核紀錄，後台據此區分「已產生密碼」與「已同步到場館」 */
export async function pushSitePlanSafe(venueId: string) {
  try {
    const r = await pushSitePlan(venueId)
    if (r?.changed) await recordSync(venueId, 'IOT_PLAN_PUSHED', { siteId: r.siteId, rev: r.rev })
    const lock = r?.lock
    if (r && lock) {
      if ('error' in lock) await recordSync(venueId, 'IOT_LOCKCODES_PUSH_FAILED', { siteId: r.siteId, error: lock.error })
      else if (lock.changed) await recordSync(venueId, 'IOT_LOCKCODES_PUSHED', { siteId: r.siteId, seq: lock.seq, added: lock.added, deleted: lock.deleted, count: lock.count })
    }
    return r
  } catch (err) {
    console.error('[iot] 推送場館計畫失敗', venueId, err)
    await recordSync(venueId, 'IOT_PLAN_PUSH_FAILED', { error: err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300) })
    return null
  }
}

async function recordSync(venueId: string, action: 'IOT_PLAN_PUSHED' | 'IOT_PLAN_PUSH_FAILED' | 'IOT_LOCKCODES_PUSHED' | 'IOT_LOCKCODES_PUSH_FAILED', detail: Record<string, unknown>) {
  try {
    await prisma.auditLog.create({ data: { actor: 'system:iot-sync', action, target: `venue:${venueId}`, detail: { venueId, ...detail } } })
  } catch (err) {
    console.error('[iot] 寫入同步紀錄失敗', venueId, err)
  }
}

/** 最近一次成功與失敗的推送，供後台顯示門鎖同步狀態 */
export async function siteSyncStatus(venueId: string) {
  const [ok, failed] = await Promise.all(
    (['IOT_PLAN_PUSHED', 'IOT_PLAN_PUSH_FAILED'] as const).map((action) =>
      prisma.auditLog.findFirst({ where: { action, target: `venue:${venueId}` }, orderBy: { createdAt: 'desc' }, select: { createdAt: true, detail: true } }),
    ),
  )
  return { enabled: iotEnabled(), lastSuccess: ok, lastFailure: failed, failing: !!failed && (!ok || failed.createdAt > ok.createdAt) }
}

export async function pushAllSitePlans() {
  if (!iotEnabled() || (await isDemoTenant())) return []
  const venues = await prisma.venue.findMany({ where: { active: true, siteCode: { not: null } }, select: { id: true } })
  const out = []
  for (const v of venues) out.push({ venueId: v.id, result: await pushSitePlanSafe(v.id) })
  return out
}

export async function pushSitePlanForBookingSafe(bookingId: string) {
  if (!iotEnabled()) return
  try {
    const b = await prisma.booking.findUnique({ where: { id: bookingId }, select: { venueId: true } })
    if (b) await pushSitePlanSafe(b.venueId)
  } catch (err) {
    console.error('[iot] 依訂單推送場館計畫失敗', bookingId, err)
  }
}
