'use client'

import { useEffect, useRef, useState } from 'react'
import type { CircuitDef, EdgeCommand } from '@gh/iot-contract'
import { IOT_SOURCE_LABEL, IOT_STATUS_STALE_MS, expectedState } from '@/lib/iot-expected-state'
import type { Overview } from './bench'

type Target = 'LIVE' | 'SIMULATOR'
type Q = (view: string, extra?: string) => Promise<any>
type Post = (body: Record<string, unknown>) => Promise<any>

interface TodayRes {
  id: string
  courtId: string
  start: string
  end: string
  kind: 'BOOKED' | 'EVENT' | 'BLOCKED'
  bookingCode: string | null
  bookingStatus: string | null
  paid: boolean
  contact: string | null
}
interface Today {
  serverTime: string
  date: string
  courts: { id: string; name: string; letter: string; status: string }[]
  reservations: TodayRes[]
}

const STALE_MS = IOT_STATUS_STALE_MS
const SOURCE = IOT_SOURCE_LABEL

const tpeTime = (ms: number, sec = false) =>
  new Date(ms).toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false, hour: '2-digit', minute: '2-digit', ...(sec ? { second: '2-digit' } : {}) })
const hm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
const dur = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60_000))
  return m >= 60 ? `${Math.floor(m / 60)} 小時 ${m % 60} 分` : `${m} 分鐘`
}
const ago = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)} 秒前` : ms < 3_600_000 ? `${Math.round(ms / 60_000)} 分前` : `${Math.round(ms / 3_600_000)} 小時前`)

export function IotDashboardClient({ ov, target, q, post }: { ov: Overview | null; target: Target; q: Q; post: Post }) {
  const [t, setT] = useState(() => Date.now())
  const [today, setToday] = useState<Today | null>(null)
  const [todayErr, setTodayErr] = useState<string | null>(null)
  const [skewMs, setSkewMs] = useState<number | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const qRef = useRef(q)
  qRef.current = q

  useEffect(() => {
    const i = setInterval(() => setT(Date.now()), 1000)
    return () => clearInterval(i)
  }, [])

  useEffect(() => {
    let alive = true
    const load = () => {
      qRef.current('today').then((r) => alive && (setToday(r), setTodayErr(null))).catch((e) => alive && setTodayErr((e as Error).message))
      qRef.current('connection').then((r) => alive && setSkewMs(r.heartbeats?.[0]?.skewMs ?? null)).catch(() => alive && setSkewMs(null))
    }
    load()
    const i = setInterval(load, 15_000)
    return () => {
      alive = false
      clearInterval(i)
    }
  }, [ov?.venue.id])

  if (!ov) return <div className="rounded-lg bg-slate-900 p-6 text-slate-300">讀取場館資料中…</div>

  const plan = ov.plan
  const active = ov.active as { online: boolean; lastSeenAt: string | null; planRev: number; status: { at: string; planRev: number | null; circuits: Record<string, 'ON' | 'OFF'>; hardware?: { modbus: string } } | null } | null
  const st = active?.status ?? null
  const stale = !st || t - Date.parse(st.at) > STALE_MS
  const hub = !active
    ? { label: '尚未連線', cls: 'bg-slate-600 text-slate-100' }
    : !active.online
      ? { label: 'OFFLINE', cls: 'bg-red-600 text-white' }
      : stale || st?.hardware?.modbus === 'ERROR'
        ? { label: 'DEGRADED', cls: 'bg-amber-500 text-slate-900' }
        : { label: 'ONLINE', cls: 'bg-emerald-500 text-slate-900' }
  const isSim = target === 'SIMULATOR'

  const circuits = plan?.circuits ?? []
  const devices = circuits.map((c) => {
    const exp = plan ? expectedState(c, plan, t) : { state: 'OFF' as const, source: 'SCHEDULE_OFF' }
    const actual = !stale && st ? (st.circuits[c.no] ?? null) : null
    return { c, exp, actual, mismatch: actual !== null && actual !== exp.state }
  })
  const publicDevs = devices.filter((d) => d.c.kind === 'BUSINESS' || d.c.kind === 'NIGHT' || d.c.kind === 'ALWAYS_ON')
  const reservedDevs = devices.filter((d) => d.c.kind === 'RESERVED')

  // ── 今日預約統計 ──
  const res = today?.reservations ?? []
  const byBooking = new Map<string, { start: number; end: number; court: string; code: string }>()
  for (const r of res) {
    if (r.kind !== 'BOOKED' || !r.bookingCode) continue
    const cur = byBooking.get(r.bookingCode)
    const s = Date.parse(r.start)
    const e = Date.parse(r.end)
    byBooking.set(r.bookingCode, cur ? { ...cur, start: Math.min(cur.start, s), end: Math.max(cur.end, e) } : { start: s, end: e, court: r.courtId, code: r.bookingCode })
  }
  const bookings = [...byBooking.values()]
  const ended = bookings.filter((b) => b.end <= t).length
  const running = bookings.filter((b) => b.start <= t && t < b.end).length
  const upcoming = bookings.filter((b) => b.start > t).sort((a, b) => a.start - b.start)
  const courtName = (id: string) => today?.courts.find((c) => c.id === id)
  const dayStart = today ? Date.parse(`${today.date}T00:00:00+08:00`) : 0
  const minOf = (iso: string) => Math.round((Date.parse(iso) - dayStart) / 60_000)

  const biz = plan?.business as { openMinute: number; closeMinute: number } | undefined
  const bizOpen = biz?.openMinute ?? 480
  const bizClose = Math.min(1440, biz?.closeMinute ?? 1380)
  const bizMin = Math.max(0, bizClose - bizOpen) * (today?.courts.length ?? 0)
  const usedMin = res
    .filter((r) => r.kind !== 'BLOCKED')
    .reduce((s, r) => s + Math.max(0, Math.min(bizClose, minOf(r.end)) - Math.max(bizOpen, minOf(r.start))), 0)
  const occ = bizMin > 0 ? Math.round((usedMin / bizMin) * 100) : null

  const axisFrom = Math.min(480, bizOpen)
  const axisTo = Math.max(1380, bizClose)
  const pct = (min: number) => Math.max(0, Math.min(100, ((min - axisFrom) / (axisTo - axisFrom)) * 100))
  const nowMin = today ? (t - dayStart) / 60_000 : -1

  const pubOn = publicDevs.filter((d) => d.actual === 'ON').length
  const lastSeenMs = active?.lastSeenAt ? t - Date.parse(active.lastSeenAt) : null

  async function act(c: CircuitDef, mode: 'AUTO' | 'ON' | 'OFF' | 'READ') {
    const command: EdgeCommand =
      mode === 'READ'
        ? { type: 'status.report' }
        : mode === 'AUTO'
          ? { type: 'circuit.release', circuit: c.no }
          : { type: 'circuit.set', circuit: c.no, state: mode, hold: { mode: 'NEXT_CHANGE' }, reason: '控制中心手動操作' }
    const label = mode === 'READ' ? '讀取狀態' : mode === 'AUTO' ? '交回自動' : mode === 'ON' ? '開啟' : '關閉'
    const live = target === 'LIVE' && mode !== 'READ'
    if (live && !confirm(`目前連的是實體場館電腦。確定要對「${c.name}」執行「${label}」？`)) return
    setNotes((n) => ({ ...n, [c.no]: `${label}：送出中…` }))
    try {
      const r = await post({ action: 'command', command, confirmLive: live })
      setNotes((n) => ({ ...n, [c.no]: `${label}：已排入（${String(r.id).slice(0, 12)}…），等場館回報` }))
    } catch (e) {
      setNotes((n) => ({ ...n, [c.no]: `${label}失敗：${(e as Error).message}` }))
    }
  }

  const stat = (title: string, value: string, sub: string | undefined, tone: string) => (
    <div className="rounded-lg border border-slate-700 bg-gradient-to-br from-slate-800 to-slate-900 p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</div>
      <div className={`mt-2 text-3xl font-bold ${tone}`}>{value}</div>
      {sub && <div className="mt-1 truncate text-xs text-slate-400">{sub}</div>}
    </div>
  )

  const deviceCard = (d: (typeof devices)[number]) => {
    const { c, exp, actual, mismatch } = d
    const on = actual === 'ON'
    const border = mismatch ? 'border-amber-400 bg-amber-950/20' : actual === null ? 'border-slate-600' : on ? 'border-emerald-500/50' : 'border-slate-600'
    const canCtl = c.remote
    return (
      <div key={c.no} className={`rounded-lg border-l-4 border-slate-600 bg-slate-800/60 p-3 ${border}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold text-slate-100" title={c.name}>
              {c.name}
            </div>
            <div className="text-xs text-slate-500">
              迴路 {c.no}・<span className="font-mono">CH_{c.channel - 1}</span>
            </div>
          </div>
          <div className="text-right">
            <div className={`text-lg font-bold ${actual === null ? 'text-slate-500' : on ? 'text-emerald-400' : 'text-slate-400'}`}>{actual ?? '—'}</div>
            <div className={`text-xs font-medium ${exp.source === 'MANUAL' ? 'text-amber-400' : 'text-blue-400'}`}>{exp.source === 'MANUAL' ? '手動' : '自動'}</div>
          </div>
        </div>
        {mismatch && <div className="mt-2 text-xs font-semibold text-amber-300 bg-amber-950/40 px-2 py-1 rounded">⚠️ 狀態不一致：現場 {actual}，應為 {exp.state}</div>}
        {!mismatch && <div className="mt-1 text-xs text-slate-400">排程應為 {exp.state}</div>}
        {c.kind !== 'ALWAYS_ON' && (
          <div className="mt-2 grid grid-cols-4 gap-1 text-xs">
            {(['AUTO', 'ON', 'OFF', 'READ'] as const).map((m) => (
              <button
                key={m}
                type="button"
                disabled={m !== 'READ' && !canCtl}
                title={m !== 'READ' && !canCtl ? '此迴路未開放遠端控制' : undefined}
                onClick={() => void act(c, m)}
                className={`rounded py-1.5 font-medium transition-colors ${
                  m === 'READ'
                    ? 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                    : m === 'ON'
                      ? 'bg-emerald-700/40 text-emerald-300 hover:bg-emerald-700/60'
                      : m === 'OFF'
                        ? 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                        : m === 'AUTO' && exp.source !== 'MANUAL'
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                {m === 'AUTO' ? '自動' : m === 'ON' ? '開' : m === 'OFF' ? '關' : '讀'}
              </button>
            ))}
          </div>
        )}
        {notes[c.no] && <div className="mt-2 text-xs text-blue-300 bg-blue-950/30 px-2 py-1 rounded">{notes[c.no]}</div>}
      </div>
    )
  }

  return (
    <div className="space-y-3 rounded-xl bg-slate-950 p-3 text-slate-100">
      {/* 頂部 */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-slate-900 px-4 py-3">
        <div className="font-semibold">
          SCMS・{ov.venue.name} <span className="ml-1 font-mono text-xs text-slate-400">{ov.venue.siteCode}</span>
        </div>
        <span className={`rounded px-2 py-0.5 text-xs font-bold ${isSim ? 'bg-blue-600 text-white' : 'bg-red-600 text-white'}`}>{isSim ? 'SIMULATOR' : 'REAL HUB'}</span>
        <span className={`rounded px-2 py-0.5 text-xs font-bold ${hub.cls}`}>Hub {hub.label}</span>
        <div className="ml-auto font-mono text-sm">
          {today?.date ?? ''} {tpeTime(t, true)}
        </div>
      </div>
      {isSim && <div className="rounded-lg border border-blue-500 bg-blue-950 px-4 py-2 text-sm text-blue-200">模擬模式：設備狀態來自網頁模擬器，不是現場實際設備。預約與排程是真實資料。</div>}
      {!stale || !active ? null : (
        <div className="rounded-lg border border-amber-500 bg-amber-950 px-4 py-2 text-sm text-amber-200">
          場館超過 10 分鐘沒有回報設備狀態（最後回報 {st ? ago(t - Date.parse(st.at)) : '無'}），以下 ON／OFF 不代表現場現況。
        </div>
      )}
      {todayErr && <div className="rounded-lg bg-red-950 px-4 py-2 text-sm text-red-200">今日預約讀取失敗：{todayErr}</div>}

      {/* 統計 */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {stat('今日訂單', today ? String(bookings.length) : '—', today ? `已結束 ${ended} / 進行中 ${running}` : '讀取中…', 'text-cyan-400')}
        {stat('預約占用率', occ === null ? '—' : `${occ}%`, bizMin ? `用時 ${dur(usedMin * 60_000)} / 營業 ${dur(bizMin * 60_000)}` : '尚無營業時間', 'text-emerald-400')}
        {stat('今日待開始', today ? String(upcoming.length) : '—', upcoming[0] ? tpeTime(upcoming[0].start) : '沒有待開始', 'text-blue-400')}
        {stat('公共設備', stale ? `— / ${publicDevs.length}` : `${pubOn} / ${publicDevs.length}`, stale ? '無最新回報' : '現場回報為 ON', pubOn > 0 ? 'text-emerald-400' : 'text-slate-400')}
        {stat(
          '下一筆預約',
          upcoming[0] ? dur(upcoming[0].start - t) : '—',
          upcoming[0] ? `球場${courtName(upcoming[0].court)?.letter ?? '?'} 於 ${tpeTime(upcoming[0].start)}` : '無',
          'text-amber-400',
        )}
        {stat(
          'Hub 狀態',
          hub.label,
          lastSeenMs === null ? '無心跳' : `${ago(lastSeenMs)}${skewMs === null ? '' : ` (±${Math.abs(skewMs)}ms)`}`,
          hub.label === 'ONLINE' ? 'text-emerald-400' : hub.label === 'DEGRADED' ? 'text-amber-400' : 'text-red-400',
        )}
      </div>

      <div className="grid gap-3 xl:grid-cols-5">
        {/* 時間軸 */}
        <div className="rounded-lg bg-slate-900 p-4 xl:col-span-3">
          <div className="mb-3 flex items-baseline justify-between">
            <h3 className="text-lg font-bold">今日預約時間軸</h3>
            <span className="text-sm text-slate-400">{today?.date}</span>
          </div>
          {!today ? (
            <p className="text-sm text-slate-400">讀取中…</p>
          ) : today.courts.length === 0 ? (
            <p className="text-sm text-slate-400">這個場館沒有營運中的球場。</p>
          ) : (
            <>
              <div className="relative ml-14 h-5 text-[10px] text-slate-400">
                {Array.from({ length: Math.floor((axisTo - axisFrom) / 60) + 1 }, (_, i) => axisFrom + i * 60).map((m) => (
                  <span key={m} className="absolute -translate-x-1/2" style={{ left: `${pct(m)}%` }}>
                    {hm(m)}
                  </span>
                ))}
              </div>
              {today.courts.map((ct) => {
                const lights = devices.filter((d) => d.c.kind === 'COURT' && d.c.court === ct.letter)
                return (
                  <div key={ct.id} className="mb-2 flex items-center gap-2">
                    <div className="w-12 shrink-0 text-sm">球場{ct.letter}</div>
                    <div className="relative h-10 flex-1 overflow-hidden rounded bg-slate-700/60">
                      {res
                        .filter((r) => r.courtId === ct.id)
                        .map((r) => {
                          const s = Date.parse(r.start)
                          const e = Date.parse(r.end)
                          const live = s <= t && t < e
                          const lightOff = live && r.kind !== 'BLOCKED' && lights.some((d) => d.actual === 'OFF')
                          const cls = r.kind === 'BLOCKED' ? 'bg-amber-500' : lightOff ? 'bg-red-600' : e <= t ? 'bg-slate-500' : live ? 'bg-emerald-600' : 'bg-blue-600'
                          return (
                            <div
                              key={r.id}
                              className={`absolute inset-y-1 rounded-sm ${cls}`}
                              style={{ left: `${pct(minOf(r.start))}%`, width: `${Math.max(0.5, pct(minOf(r.end)) - pct(minOf(r.start)))}%` }}
                              title={`${tpeTime(s)}–${tpeTime(e)}・${r.kind === 'BLOCKED' ? '維護封場' : r.kind === 'EVENT' ? '活動場次' : `${r.bookingCode ?? ''} ${r.contact ?? ''} ${r.paid ? '已付款' : '未付款'}`}${lightOff ? '・進行中但球場燈回報 OFF' : ''}`}
                            />
                          )
                        })}
                      {nowMin >= axisFrom && nowMin <= axisTo && <div className="absolute inset-y-0 w-0.5 bg-yellow-400" style={{ left: `${pct(nowMin)}%` }} />}
                    </div>
                  </div>
                )
              })}
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-300">
                {[
                  ['bg-slate-700', '空閒'],
                  ['bg-slate-500', '已結束'],
                  ['bg-emerald-600', '進行中'],
                  ['bg-blue-600', '已預約'],
                  ['bg-amber-500', '維護封場'],
                  ['bg-red-600', '異常（進行中但燈未開）'],
                ].map(([c, l]) => (
                  <span key={l} className="flex items-center gap-1">
                    <i className={`inline-block h-3 w-3 rounded-sm ${c}`} />
                    {l}
                  </span>
                ))}
              </div>
              <div className="mt-3 text-sm font-semibold">即將開始</div>
              <div className="mt-1 grid gap-2 sm:grid-cols-3">
                {upcoming.slice(0, 3).map((b) => (
                  <div key={b.code} className="rounded bg-slate-800 p-2 text-sm">
                    <div className="flex justify-between text-xs text-slate-400">
                      <span>球場{courtName(b.court)?.letter}</span>
                      <span className="text-blue-300">{dur(b.start - t)}後</span>
                    </div>
                    <div className="font-semibold">
                      {tpeTime(b.start)} – {tpeTime(b.end)}
                    </div>
                  </div>
                ))}
                {upcoming.length === 0 && <div className="text-sm text-slate-400">沒有</div>}
              </div>
            </>
          )}
        </div>

        {/* 球場即時狀態 */}
        <div className="grid gap-3 sm:grid-cols-2 xl:col-span-2 xl:grid-cols-1 2xl:grid-cols-2">
          {(today?.courts ?? []).map((ct) => {
            const mine = res.filter((r) => r.courtId === ct.id)
            const cur = mine.find((r) => Date.parse(r.start) <= t && t < Date.parse(r.end))
            const next = mine.find((r) => Date.parse(r.start) > t)
            const state = cur ? (cur.kind === 'BLOCKED' ? ['維護封場', 'bg-amber-500 text-slate-900'] : ['預約進行中', 'bg-emerald-500 text-slate-900']) : next ? ['已預約', 'bg-blue-500 text-slate-900'] : ['空閒', 'bg-slate-600 text-slate-200']
            return (
              <div key={ct.id} className="rounded-lg border border-slate-700 bg-slate-900 p-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div>
                    <div className="text-xl font-bold text-slate-100">球場{ct.letter}</div>
                    <div className="text-xs text-slate-500">{ct.name}</div>
                  </div>
                  <span className={`rounded px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${state[1]}`}>{state[0]}</span>
                </div>
                <div className="rounded border border-slate-700 bg-slate-800/50 p-3 mb-3">
                  {cur ? (
                    <>
                      <div className="text-xs text-slate-500 mb-1">
                        進行中 {tpeTime(Date.parse(cur.start))}–{tpeTime(Date.parse(cur.end))}
                      </div>
                      <div className="text-2xl font-bold text-emerald-400">剩 {dur(Date.parse(cur.end) - t)}</div>
                    </>
                  ) : next ? (
                    <>
                      <div className="text-xs text-slate-500 mb-1">
                        下一場 {tpeTime(Date.parse(next.start))}–{tpeTime(Date.parse(next.end))}
                      </div>
                      <div className="text-2xl font-bold text-blue-400">{dur(Date.parse(next.start) - t)} 後</div>
                    </>
                  ) : (
                    <div className="text-sm text-slate-400">今天沒有後續預約</div>
                  )}
                </div>
                <div className="space-y-2">
                  {devices
                    .filter((d) => d.c.kind === 'COURT' && d.c.court === ct.letter)
                    .map((d) => (
                      deviceCard(d)
                    ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* 公共設備 */}
      <div className="rounded-lg border border-slate-700 bg-slate-900 p-4">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
          <h3 className="text-lg font-bold text-slate-100">公共設備監控</h3>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-slate-400">
              <span className="font-semibold text-slate-200">{publicDevs.length}</span> 設備
            </span>
            <span className={`font-semibold ${stale ? 'text-slate-500' : pubOn > 0 ? 'text-emerald-400' : 'text-slate-400'}`}>
              {stale ? '— / ' : `${pubOn} / `}{publicDevs.length} 運作中
            </span>
            <span className={`font-semibold ${publicDevs.filter((d) => d.mismatch).length > 0 ? 'text-amber-400' : 'text-slate-500'}`}>
              {publicDevs.filter((d) => d.mismatch).length} 異常
            </span>
          </div>
        </div>
        {!plan ? (
          <p className="text-sm text-slate-400">組不出場館計畫：請確認場館代碼與迴路設定。</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {publicDevs.map((d) => (
              deviceCard(d)
            ))}
          </div>
        )}
        {reservedDevs.length > 0 && (
          <div className="mt-4 p-2 rounded bg-slate-800/50 border border-slate-700/50 text-xs text-slate-400">
            <span className="font-semibold text-slate-500">預留迴路：</span> {reservedDevs.map((d) => `${d.c.no} ${d.c.name}`).join(' / ')}
          </div>
        )}
      </div>
    </div>
  )
}
