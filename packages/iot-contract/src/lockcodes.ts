import type { DoorCode } from './types'

/**
 * 門鎖密碼同步（Lock Code API）
 *
 * - 平台每次把「今天起 30 天」的完整密碼交給 Gateway（PUT /internal/v1/sites/{siteId}/lockcodes）。
 * - Gateway 與上一版比對，有變動才產生 DELETE／ADD 批次並遞增 seq；內容相同重送不遞增（冪等）。
 * - 地端以自己的 seq 呼叫 GET /edge/v1/lockcodes?since={seq}：
 *     已是最新 → 304；落後且 Gateway 還留著中間批次 → INCREMENTAL；其他（首次、落後太多、seq 比雲端新）→ FULL_SYNC。
 * - 地端把結果存在本機，斷網照樣驗證；心跳回傳雲端 lockSeq，不同就補同步。
 * - 每日視窗往前滾一天，自然產生「新增最後一天、刪除已過期」的增量（sliding window）。
 */

export const LOCK_CODE_WINDOW_DAYS = 30
/** Gateway 保留的增量批次數；地端落後超過就改給 FULL_SYNC */
export const LOCK_CODE_BATCH_KEEP = 120

export type LockCodeOp = 'FULL_SYNC' | 'ADD' | 'DELETE'

export interface LockCodeWindow {
  from: string
  to: string
}

export interface LockCodeBatch {
  seq: number
  op: 'ADD' | 'DELETE'
  at: string
  /** ADD：新增（或內容變更後重新加入）的密碼 */
  codes?: DoorCode[]
  /** DELETE：要移除的密碼 id */
  deleteIds?: string[]
}

export interface PutLockCodesRequest {
  siteId: string
  window: LockCodeWindow
  codes: DoorCode[]
}

export interface PutLockCodesResponse {
  seq: number
  changed: boolean
  added: number
  deleted: number
  count: number
}

export type LockCodeSyncResponse =
  | { mode: 'FULL_SYNC'; seq: number; window: LockCodeWindow; codes: DoorCode[] }
  | { mode: 'INCREMENTAL'; seq: number; window: LockCodeWindow; batches: LockCodeBatch[] }

/** 平台查詢用摘要：不含任何密碼 */
export interface LockCodeState {
  siteId: string
  seq: number
  count: number
  window: LockCodeWindow
  updatedAt: string
  batches: { seq: number; op: 'ADD' | 'DELETE'; at: string; count: number }[]
}

export interface LocalLockCodes {
  seq: number
  window: LockCodeWindow | null
  codes: DoorCode[]
}

export const EMPTY_LOCAL_LOCK_CODES: LocalLockCodes = { seq: 0, window: null, codes: [] }

export class LockCodeGapError extends Error {
  constructor(readonly localSeq: number, readonly firstSeq: number) {
    super(`門鎖密碼批次不連續：本機 seq ${localSeq}，收到從 ${firstSeq} 開始的批次，需要 FULL_SYNC`)
  }
}

const sig = (c: DoorCode) => JSON.stringify([c.code, c.validFrom, c.validTo, c.slotType, [...c.doors].sort()])

/** 兩份完整清單的差異；同 id 內容變動 → 先刪後加 */
export function diffLockCodes(prev: DoorCode[], next: DoorCode[]): { add: DoorCode[]; del: string[] } {
  const before = new Map(prev.map((c) => [c.id, c]))
  const after = new Map(next.map((c) => [c.id, c]))
  const del: string[] = []
  const add: DoorCode[] = []
  for (const [id, c] of before) {
    const n = after.get(id)
    if (!n || sig(n) !== sig(c)) del.push(id)
  }
  for (const [id, c] of after) {
    const p = before.get(id)
    if (!p || sig(p) !== sig(c)) add.push(c)
  }
  return { add, del }
}

/** 地端套用 GET /lockcodes 的回應；批次不連續丟 LockCodeGapError（改要 FULL_SYNC） */
export function applyLockCodeSync(local: LocalLockCodes, res: LockCodeSyncResponse): LocalLockCodes {
  if (res.mode === 'FULL_SYNC') return { seq: res.seq, window: res.window, codes: [...res.codes] }
  const batches = [...res.batches].sort((a, b) => a.seq - b.seq)
  if (batches.length === 0) return { ...local, seq: res.seq, window: res.window }
  if (batches[0].seq !== local.seq + 1) throw new LockCodeGapError(local.seq, batches[0].seq)
  const map = new Map(local.codes.map((c) => [c.id, c]))
  let seq = local.seq
  for (const b of batches) {
    if (b.seq !== seq + 1) throw new LockCodeGapError(seq, b.seq)
    if (b.op === 'DELETE') for (const id of b.deleteIds ?? []) map.delete(id)
    else for (const c of b.codes ?? []) map.set(c.id, c)
    seq = b.seq
  }
  return { seq, window: res.window, codes: [...map.values()] }
}

/** 顯示用：只留末兩碼 */
export const maskLockCode = (code: string) => `****${code.slice(-2)}`
