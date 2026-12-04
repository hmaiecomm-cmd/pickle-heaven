'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { CircuitDef, CommandRecord, EdgeCommand, SiteConnection, TrafficEntry } from '@gh/iot-contract'
import { Pill } from '@/components/admin/page-bits'
import { IOT_STATUS_STALE_MS, expectedState } from '@/lib/iot-expected-state'
import type { Overview } from '../../engineer_testmode/bench'

type Target = 'LIVE' | 'SIMULATOR'
type Tone = 'green' | 'red' | 'amber' | 'gray' | 'blue' | 'violet'
interface Venue {
  id: string
  name: string
  siteCode: string
  target: Target
}
type Active = {
  online: boolean
  lastSeenAt: string | null
  agentVersion: string | null
  planRev: number
  status: {
    at: string
    planRev: number | null
    circuits: Record<string, 'ON' | 'OFF'>
    door?: { locked: boolean; contactOpen?: boolean }
    hardware?: { modbus: 'OK' | 'ERROR'; doorController: 'OK' | 'ERROR'; speaker?: 'OK' | 'ERROR' }
  } | null
}

const TERMINAL = ['ACKED', 'FAILED', 'EXPIRED', 'REJECTED']
const tpe = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'
const ago = (iso?: string | null) => {
  if (!iso) return '—'
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000)
  return s < 60 ? `${s} 秒前` : s < 3600 ? `${Math.round(s / 60)} 分前` : `${Math.round(s / 3600)} 小時前`
}
const ch = (c: CircuitDef) => `CH_${c.channel - 1}`
/** 顯示前再遮一次：任何 code／secret／token／password 欄位只留末兩碼 */
const scrub = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(scrub)
    : v && typeof v === 'object'
      ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, /code|secret|token|password/i.test(k) && typeof x === 'string' ? `****${x.slice(-2)}` : scrub(x)]))
      : v
const json = (v: unknown) => JSON.stringify(scrub(v), null, 2)

async function api<T = any>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, { cache: 'no-store', ...init })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`)
  return j
}

function Card({ title, desc, right, children }: { title: string; desc?: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-700 bg-gradient-to-br from-slate-900 to-slate-950 p-4 text-slate-100">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-100">{title}</h2>
          {desc && <p className="mt-0.5 text-xs text-slate-400">{desc}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  )
}

function Field({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-b border-slate-700 py-2 text-sm last:border-0">
      <span className="shrink-0 text-slate-400">{k}</span>
      <span className="text-right text-slate-200">{children}</span>
    </div>
  )
}

export function IntegrationClient({ venues, configured, gatewayUrl }: { venues: Venue[]; configured: boolean; gatewayUrl: string | null }) {
  const [venueId, setVenueId] = useState(venues[0]?.id ?? '')
  const [ov, setOv] = useState<Overview | null>(null)
  const [conn, setConn] = useState<SiteConnection | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const q = useCallback((view: string, extra = '') => api(`/api/admin/engineer?venue=${encodeURIComponent(venueId)}&view=${view}${extra}`), [venueId])
  const post = useCallback(
    (body: Record<string, unknown>) => api('/api/admin/engineer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ venue: venueId, ...body }) }),
    [venueId],
  )
  const load = useCallback(async () => {
    if (!configured || !venueId) return
    try {
      const o = await q('overview')
      setOv(o)
      setConn(await q('connection').catch(() => null))
      setErr(null)
    } catch (e) {
      setErr((e as Error).message)
    }
  }, [configured, venueId, q])

  useEffect(() => {
    void load()
    const i = setInterval(() => void load(), 5_000)
    const c = setInterval(() => setNow(Date.now()), 1_000)
    return () => {
      clearInterval(i)
      clearInterval(c)
    }
  }, [load])

  /** 送指令並等場館回覆（場館在浮動 IP 後面，指令排進 Gateway 等場館連出來取走） */
  const sendAndWait = useCallback(
    async (command: EdgeCommand, confirmLive: boolean, timeoutMs = 20_000): Promise<CommandRecord> => {
      const r = await post({ action: 'command', command, confirmLive })
      const until = Date.now() + timeoutMs
      for (;;) {
        const x: CommandRecord = await q('command', `&id=${encodeURIComponent(r.id)}`)
        if (TERMINAL.includes(x.status) || Date.now() > until) return x
        await new Promise((res) => setTimeout(res, 700))
      }
    },
    [post, q],
  )

  if (!configured)
    return (
      <Card title="連線狀態">
        <Pill tone="gray">尚未串接</Pill>
        <p className="mt-2 text-sm text-muted">尚未設定 IoT Gateway（環境變數 IOT_GATEWAY_URL、IOT_PLATFORM_SECRET），雲端無法與任何場館電腦連線。</p>
      </Card>
    )
  if (venues.length === 0)
    return (
      <Card title="連線狀態">
        <Pill tone="red">設定錯誤</Pill>
        <p className="mt-2 text-sm text-muted">沒有任何場館設定了場館代碼（Venue.siteCode），Gateway 無法對應場館電腦。</p>
      </Card>
    )

  const target: Target = ov?.venue.target ?? venues.find((v) => v.id === venueId)?.target ?? 'LIVE'
  const isSim = target === 'SIMULATOR'
  const active = (ov?.active ?? null) as Active | null
  const st = active?.status ?? null
  const stale = !st || now - Date.parse(st.at) > IOT_STATUS_STALE_MS
  const lastBeat = conn?.heartbeats?.[0]
  const conState: [string, Tone] = !ov
    ? ['連線中', 'blue']
    : !active
      ? ['尚未串接', 'gray']
      : !active.online
        ? ['已離線', 'red']
        : stale || st?.hardware?.modbus === 'ERROR' || st?.hardware?.doorController === 'ERROR'
          ? ['回應異常', 'amber']
          : ['已連線', 'green']

  return (
    <div className="space-y-4">
      {/* 一、頂部狀態 */}
      <section className="rounded-xl border border-slate-700 bg-gradient-to-br from-slate-900 to-slate-950 p-4 text-slate-100">
        <div className="flex flex-wrap items-center gap-3 mb-4">
          {venues.length > 1 ? (
            <select className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-sm text-slate-100" value={venueId} onChange={(e) => (setVenueId(e.target.value), setOv(null), setConn(null))}>
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="font-semibold text-lg">{venues[0]?.name}</span>
          )}
          <Pill tone={conState[1]}>{conState[0]}</Pill>
          <Pill tone={isSim ? 'violet' : 'blue'}>{isSim ? 'Simulator 模式' : 'Real Hub 模式'}</Pill>
          <span className="ml-auto font-mono text-xs text-slate-500">{new Date(now).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false })}</span>
        </div>
        {err && <p className="rounded-lg bg-red-900/20 border border-red-700/50 px-3 py-2 text-sm text-red-300">⚠️ 讀取失敗：{err}</p>}
        <div className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          <Field k="CourtName（場館）">{ov?.venue.name ?? '—'}</Field>
          <Field k="場館代碼">
            <span className="font-mono">{ov?.venue.siteCode ?? '—'}</span>
          </Field>
          <Field k="Edge／Hub ID">
            <span className="font-mono">{ov?.activeSiteId ?? '—'}</span>
          </Field>
          <Field k="Linux PC">{!active ? '尚未連線' : active.online ? `在線（程式 ${active.agentVersion ?? '—'}）` : '離線'}</Field>
          <Field k="Gateway">{conn ? '可連線' : ov ? '無法讀取連線資料' : '—'}</Field>
          <Field k="最後 Heartbeat">{active?.lastSeenAt ? `${ago(active.lastSeenAt)}（${tpe(active.lastSeenAt)}）` : '從未收到'}</Field>
          <Field k="最後狀態回報">{st ? `${ago(st.at)}${stale ? '（已過期）' : ''}` : '從未收到'}</Field>
          <Field k="時間差（場館－雲端）">{lastBeat ? `${lastBeat.skewMs} ms` : '—'}</Field>
          <Field k="計畫版本">{active ? `雲端 ${active.planRev}・場館 ${st?.planRev ?? '—'}${st && st.planRev !== active.planRev ? '（尚未套用）' : ''}` : '—'}</Field>
        </div>
      </section>

      <GatewayCard gatewayUrl={gatewayUrl} conn={conn} />
      <ModeCard target={target} q={q} post={post} reload={load} sites={ov?.sites} siteCode={ov?.venue.siteCode} />

      {/* 四、五個 API */}
      <Card
        title="五個 API 測試"
        desc="規格書的五支 API（/heartbeat、/bookinfo、/doask、/dostatus、/lockcode）是場館 Linux PC 本機 127.0.0.1:2000 的介面，由場館電腦上的程式呼叫；雲端與瀏覽器都不直接連它。這裡每個按鈕都經雲端後端 → Gateway 跟目前連線對象往返。"
      >
        {!ov ? (
          <p className="text-sm text-muted">讀取中…</p>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            <HeartbeatTest q={q} sendAndWait={sendAndWait} />
            <BookinfoTest ov={ov} active={active} post={post} reload={load} />
            <DoaskTest ov={ov} target={target} sendAndWait={sendAndWait} />
            <DostatusTest ov={ov} sendAndWait={sendAndWait} reload={load} />
            <LockcodeTest ov={ov} conn={conn} post={post} reload={load} />
          </div>
        )}
      </Card>

      {ov && <ApiStatusCard q={q} />}
      {ov && <DeviceStatusCard ov={ov} active={active} stale={stale} isSim={isSim} now={now} />}
      {ov && <DiagnosticsCard ov={ov} conn={conn} active={active} target={target} q={q} sendAndWait={sendAndWait} />}
      {ov && <ApiLogCard q={q} />}
    </div>
  )
}

// ─────────────────────────── 二、Gateway 連線 ───────────────────────────

function GatewayCard({ gatewayUrl, conn }: { gatewayUrl: string | null; conn: SiteConnection | null }) {
  return (
    <Card title="Edge Gateway 連線" desc="場館電腦在浮動 IP 後面，不開對外 port；由場館主動連出到雲端 Gateway 送心跳、取計畫與指令。">
      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <Field k="雲端 Gateway">
            <span className="break-all font-mono text-xs">{gatewayUrl ?? '—'}</span>
          </Field>
          <Field k="地端本機 API">
            <span className="font-mono text-xs">http://127.0.0.1:2000</span>
          </Field>
          <Field k="場館來源 IP（浮動）">
            <span className="font-mono">{conn?.ip ?? '—'}</span> {conn?.simulated && <Pill tone="violet">模擬浮動 IP</Pill>}
          </Field>
          <Field k="使用此 IP 起">{tpe(conn?.ipSince)}</Field>
          <Field k="IP 變更次數">{conn ? Math.max(0, conn.ipHistory.length - 1) : '—'}</Field>
          <Field k="Heartbeat 離線門檻">{conn ? `${conn.offlineAfterSec} 秒` : '—'}</Field>
          <Field k="指令逾時">預設 120 秒內場館沒取走即過期</Field>
        </div>
        <div className="rounded-lg bg-slate-800/50 border border-slate-700 p-3 text-xs leading-6 text-slate-300">
          <p className="font-semibold text-slate-200">資料流</p>
          <p className="font-mono text-slate-400 mt-1">瀏覽器 → 雲端後台 API → IoT Gateway ← 場館電腦（主動連出）→ 127.0.0.1:2000 → 實際設備</p>
          <ul className="mt-2 list-disc pl-4 text-slate-400">
            <li>127.0.0.1:2000 是場館 Linux PC 本機 API，只有場館電腦上的程式能呼叫。</li>
            <li>瀏覽器與雲端後端都不直接連 127.0.0.1:2000 或場館 IP；浮動 IP 只顯示、不寫死。</li>
            <li>網頁模擬器與實體場館電腦走同一個 Gateway、同一份協定，只是場館 ID 不同（xxx-sim）。</li>
          </ul>
        </div>
      </div>
    </Card>
  )
}

// ─────────────────────────── 三、模式切換 ───────────────────────────

function ModeCard({ target, q, post, reload, sites, siteCode }: { target: Target; q: (v: string, e?: string) => Promise<any>; post: (b: Record<string, unknown>) => Promise<any>; reload: () => Promise<void>; sites?: Record<Target, any>; siteCode?: string }) {
  const [hist, setHist] = useState<{ at: string; actor: string; from?: string; to?: string }[]>([])
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const qRef = useRef(q)
  qRef.current = q
  const loadHist = useCallback(() => qRef.current('targetHistory').then((r) => setHist(r.history)).catch(() => {}), [])
  useEffect(() => void loadHist(), [loadHist, target])

  async function switchTo(t: Target) {
    if (t === target) return
    if (t === 'LIVE' && !confirm('切到「實體場館電腦（Real Hub）」？之後計畫與指令都會送到現場的真實設備。')) return
    setBusy(true)
    setMsg('切換中…')
    try {
      const r = await post({ action: 'target', target: t })
      setMsg(`已切換為 ${t === 'LIVE' ? 'Real Hub' : 'Simulator'}；計畫推送：${r.pushed?.error ? `失敗（${r.pushed.error}）` : r.pushed ? `rev ${r.pushed.rev}` : '略過'}`)
      await reload()
      await loadHist()
    } catch (e) {
      setMsg(`切換失敗：${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  const opt = (t: Target | 'AUTO' | 'DISABLED', label: string, sub: string) => {
    const supported = t === 'LIVE' || t === 'SIMULATOR'
    const on = t === target
    const site = supported ? sites?.[t as Target] : null
    return (
      <button
        key={t}
        type="button"
        disabled={!supported || busy}
        onClick={() => supported && void switchTo(t as Target)}
        className={`rounded-lg border p-4 text-left text-sm transition-all ${
          on
            ? 'border-emerald-600/50 bg-emerald-900/30 ring-1 ring-emerald-600/50'
            : 'border-slate-700 hover:border-slate-600 hover:bg-slate-800/50'
        } disabled:cursor-not-allowed disabled:opacity-50`}
      >
        <div className="flex items-center justify-between font-semibold text-slate-100">
          {label} {on && <Pill tone="green">使用中</Pill>}
        </div>
        <div className="mt-2 text-xs text-slate-400">{sub}</div>
        {supported && (
          <div className="mt-2 text-xs">
            <span className={site?.online ? 'text-emerald-400' : 'text-slate-500'}>
              {site ? (site.online ? '🟢 在線' : '⚪ 離線') : '⊘ 尚未開通'}
            </span>
            <span className="ml-2 font-mono text-slate-500">{t === 'SIMULATOR' ? `${siteCode ?? ''}-sim` : siteCode}</span>
          </div>
        )}
      </button>
    )
  }

  return (
    <Card title="連線模式" desc="切換由後端儲存（Venue.iotTarget）、需要 device.control 權限，並寫入稽核紀錄；切換後立即把計畫推給新的連線對象。">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {opt('SIMULATOR', 'Simulator', '網頁模擬器，狀態一律標示「模擬」')}
        {opt('LIVE', 'Real Hub', '實體場館電腦，現場真實設備')}
        {opt('AUTO', 'Auto fallback', '目前系統未支援：不會自動把模擬當成現場')}
        {opt('DISABLED', 'Disabled', '目前系統未支援停用；可在場館設定移除場館代碼')}
      </div>
      {msg && <p className="mt-2 text-sm">{msg}</p>}
      <div className="mt-3 text-xs">
        <p className="mb-1 font-semibold text-muted">切換紀錄</p>
        {hist.length === 0 ? (
          <p className="text-muted">沒有紀錄</p>
        ) : (
          <table className="w-full text-xs">
            <tbody>
              {hist.map((h, i) => (
                <tr key={i} className="border-t border-slate-700">
                  <td className="py-2 pr-3 whitespace-nowrap text-slate-400">{tpe(h.at)}</td>
                  <td className="pr-3 text-slate-300">{h.actor.replace(/^admin:/, '')}</td>
                  <td className="text-slate-300">
                    <span className="text-slate-500">{h.from ?? '—'}</span> → <b className="text-slate-100">{h.to ?? '—'}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Card>
  )
}

// ─────────────────────────── 四、API 測試 ───────────────────────────

function ApiBox({ name, spec, maps, children, result }: { name: string; spec: string; maps: string; children: React.ReactNode; result: unknown }) {
  return (
    <div className="rounded-lg border border-slate-700 bg-slate-800/40 p-4">
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <h3 className="font-semibold text-slate-100">{name}</h3>
        <span className="font-mono text-[11px] text-slate-500">{spec}</span>
      </div>
      <p className="text-xs text-slate-400 mb-3">{maps}</p>
      <div className="space-y-2 text-sm text-slate-200">{children}</div>
      {result !== null && result !== undefined && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs text-slate-400 hover:text-slate-300">Response JSON</summary>
          <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-slate-900 border border-slate-700 p-3 text-[11px] text-slate-300">{json(result)}</pre>
        </details>
      )}
    </div>
  )
}

const btn = 'rounded-lg bg-emerald-700 hover:bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed'
const btn2 = 'rounded-lg border border-slate-600 hover:border-slate-500 hover:bg-slate-800 px-3 py-1.5 text-sm text-slate-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed'
const verdict = (ok: boolean | null, text: string) => <Pill tone={ok === null ? 'gray' : ok ? 'green' : 'red'}>{text}</Pill>

function HeartbeatTest({ q, sendAndWait }: { q: (v: string, e?: string) => Promise<any>; sendAndWait: (c: EdgeCommand, live: boolean) => Promise<CommandRecord> }) {
  const [res, setRes] = useState<any>(null)
  const [line, setLine] = useState<React.ReactNode>(null)
  const [busy, setBusy] = useState(false)
  async function run() {
    setBusy(true)
    setLine('讀取心跳與量測往返…')
    try {
      const c: SiteConnection = await q('connection')
      const hb = c.heartbeats[0]
      const t0 = Date.now()
      const rt = c.online ? await sendAndWait({ type: 'status.report' }, false) : null
      setRes({ online: c.online, lastSeenAt: c.lastSeenAt, offlineAfterSec: c.offlineAfterSec, ip: c.ip, lastHeartbeat: hb ?? null, roundTrip: rt && { status: rt.status, createdAt: rt.createdAt, deliveredAt: rt.deliveredAt, ackedAt: rt.ackedAt } })
      setLine(
        <span className="flex flex-wrap gap-2">
          {verdict(c.online, c.online ? 'Success：在線' : `Fail：超過 ${c.offlineAfterSec} 秒沒心跳`)}
          {hb && <span>時間差 {hb.skewMs} ms・間隔 {hb.gapMs === null ? '—' : `${(hb.gapMs / 1000).toFixed(1)} 秒`}・場館計畫 rev {hb.planRev ?? '—'}</span>}
          {rt && <span>往返 {rt.status === 'ACKED' ? `${((Date.now() - t0) / 1000).toFixed(1)} 秒` : rt.status}</span>}
        </span>,
      )
    } catch (e) {
      setLine(verdict(false, `錯誤：${(e as Error).message}`))
    } finally {
      setBusy(false)
    }
  }
  return (
    <ApiBox name="Heartbeat" spec="POST /heartbeat" maps="對應：場館電腦連出到 Gateway 的心跳（Last Seen、來源 IP、時間差），並從雲端送一次「要求回報」量測往返延遲。" result={res}>
      <button type="button" className={btn} disabled={busy} onClick={() => void run()}>
        測試 Heartbeat
      </button>
      {line}
    </ApiBox>
  )
}

function BookinfoTest({ ov, active, post, reload }: { ov: Overview; active: Active | null; post: (b: Record<string, unknown>) => Promise<any>; reload: () => Promise<void> }) {
  const [res, setRes] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  const items = (ov.plan?.timeline ?? []).filter((i: any) => ['BOOKING', 'EVENT', 'BLOCKED'].includes(i.reason))
  async function run() {
    setBusy(true)
    try {
      const r = await post({ action: 'push' })
      await reload()
      setRes(r)
    } catch (e) {
      setRes({ error: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }
  const applied = active?.status && active.status.planRev === active.planRev
  return (
    <ApiBox name="Bookinfo" spec="POST /bookinfo" maps="對應：場館計畫裡的預約時段（球場燈、風扇依此開關）。按鈕會重新組計畫並推給 Gateway，再看場館是否已套用同一版。" result={res}>
      <div className="text-xs">
        計畫內預約／活動／封場時段 <b>{items.length}</b> 筆（{ov.plan ? `${tpe(ov.plan.window.from)} – ${tpe(ov.plan.window.to)}` : '無計畫'}）
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btn} disabled={busy} onClick={() => void run()}>
          推送並測試 Bookinfo
        </button>
        {active && verdict(!!applied, applied ? `場館已套用 rev ${active.planRev}` : `場館尚未套用（雲端 ${active.planRev}／場館 ${active.status?.planRev ?? '—'}）`)}
      </div>
      {items.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs text-muted">預約時段明細</summary>
          <table className="mt-1 w-full text-xs">
            <tbody>
              {items.slice(0, 40).map((i: any, k: number) => (
                <tr key={k} className="border-t border-zinc-100">
                  <td className="py-0.5 pr-2 font-mono">迴路 {i.circuit}</td>
                  <td className="pr-2">
                    {tpe(i.start)} – {tpe(i.end).slice(-8)}
                  </td>
                  <td className="pr-2">{i.reason}</td>
                  <td className="font-mono text-muted">{i.ref ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </ApiBox>
  )
}

function DoaskTest({ ov, target, sendAndWait }: { ov: Overview; target: Target; sendAndWait: (c: EdgeCommand, live: boolean) => Promise<CommandRecord> }) {
  const ctl = (ov.plan?.circuits ?? []).filter((c) => c.remote)
  const [no, setNo] = useState(ctl[0]?.no ?? '')
  const [val, setVal] = useState<'ON' | 'OFF'>('ON')
  const [res, setRes] = useState<CommandRecord | null>(null)
  const [line, setLine] = useState<React.ReactNode>(null)
  const [busy, setBusy] = useState(false)
  const c = ctl.find((x) => x.no === no)
  async function run(release = false) {
    if (!c) return
    const live = target === 'LIVE'
    if (live && !confirm(`目前連的是實體場館電腦。確定要對「${c.name}」${release ? '交回自動' : `設為 ${val}（2 分鐘後自動交回排程）`}？`)) return
    setBusy(true)
    setLine('已送出，等待場館取走並回覆…')
    try {
      const r = await sendAndWait(
        release ? { type: 'circuit.release', circuit: c.no } : { type: 'circuit.set', circuit: c.no, state: val, hold: { mode: 'MINUTES', until: new Date(Date.now() + 2 * 60_000).toISOString() }, reason: '設備串接 API 測試' },
        live,
      )
      setRes(r)
      const after = r.ack?.circuits?.[c.no]
      setLine(
        <span className="flex flex-wrap gap-2">
          {verdict(r.status === 'ACKED', r.status === 'ACKED' ? 'Success' : `Fail：${r.status}`)}
          {r.ack?.error && <span className="text-red-700">ErrorCode：{r.ack.error}</span>}
          {after && (
            <span>
              {ch(c)} {c.name} 回報 {after}（Value {after === 'ON' ? 1 : 0}）・{tpe(r.ack?.at)}
            </span>
          )}
        </span>,
      )
    } catch (e) {
      setLine(verdict(false, `錯誤：${(e as Error).message}`))
    } finally {
      setBusy(false)
    }
  }
  return (
    <ApiBox name="Doask" spec="POST /doask" maps="對應：circuit.set／circuit.release 指令（指令 ID 冪等，同一 ID 重送不會執行兩次）。測試用的手動開關 2 分鐘後自動交回排程。" result={res}>
      {ctl.length === 0 ? (
        <p className="text-xs text-muted">沒有開放遠端控制的迴路。</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <select className="rounded-lg border border-zinc-200 px-2 py-1 text-sm" value={no} onChange={(e) => setNo(e.target.value)}>
              {ctl.map((x) => (
                <option key={x.no} value={x.no}>
                  {ch(x)}・{x.name}
                </option>
              ))}
            </select>
            <select className="rounded-lg border border-zinc-200 px-2 py-1 text-sm" value={val} onChange={(e) => setVal(e.target.value as 'ON' | 'OFF')}>
              <option value="ON">Value 1（開啟）</option>
              <option value="OFF">Value 0（關閉）</option>
            </select>
          </div>
          <div className="flex gap-2">
            <button type="button" className={btn} disabled={busy} onClick={() => void run()}>
              測試 Doask
            </button>
            <button type="button" className={btn2} disabled={busy} onClick={() => void run(true)}>
              交回自動
            </button>
          </div>
        </>
      )}
      {line}
    </ApiBox>
  )
}

function DostatusTest({ ov, sendAndWait, reload }: { ov: Overview; sendAndWait: (c: EdgeCommand, live: boolean) => Promise<CommandRecord>; reload: () => Promise<void> }) {
  const [res, setRes] = useState<CommandRecord | null>(null)
  const [busy, setBusy] = useState(false)
  async function run() {
    setBusy(true)
    try {
      setRes(await sendAndWait({ type: 'status.report' }, false))
      await reload()
    } catch (e) {
      setRes({ error: (e as Error).message } as any)
    } finally {
      setBusy(false)
    }
  }
  const st = (ov.active as Active | null)?.status
  const t = Date.now()
  return (
    <ApiBox name="Dostatus" spec="POST /dostatus" maps="對應：要求場館回報 16 路實際狀態，並與「依計畫此刻應有的狀態」比對；不一致即標示。" result={res}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btn} disabled={busy} onClick={() => void run()}>
          測試 Dostatus
        </button>
        {res && 'status' in res && verdict(res.status === 'ACKED', res.status === 'ACKED' ? 'Success' : `Fail：${res.status}`)}
        <span className="text-xs text-muted">最後同步 {st ? `${tpe(st.at)}（${ago(st.at)}）` : '從未'}</span>
      </div>
      {ov.plan && (
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="py-1">通道</th>
              <th>名稱</th>
              <th>現場</th>
              <th>應為</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {ov.plan.circuits.map((c) => {
              const actual = st?.circuits?.[c.no] ?? null
              const exp = expectedState(c, ov.plan!, t)
              const expired = !st || t - Date.parse(st.at) > IOT_STATUS_STALE_MS
              return (
                <tr key={c.no} className="border-t border-zinc-100">
                  <td className="py-0.5 font-mono">{ch(c)}</td>
                  <td>{c.name}</td>
                  <td>{actual ? `${actual}（${actual === 'ON' ? 1 : 0}）` : '—'}</td>
                  <td>{exp.state}</td>
                  <td>{expired ? <Pill tone="gray">過期</Pill> : actual && actual !== exp.state ? <Pill tone="amber">狀態不一致</Pill> : null}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </ApiBox>
  )
}

function LockcodeTest({ ov, conn, post, reload }: { ov: Overview; conn: SiteConnection | null; post: (b: Record<string, unknown>) => Promise<any>; reload: () => Promise<void> }) {
  const [res, setRes] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  const lock = ov.lock && !('error' in ov.lock) ? ov.lock : null
  const lockErr = ov.lock && 'error' in ov.lock ? ov.lock.error : null
  const hubSeq = conn?.heartbeats?.[0]?.lockSeq ?? null
  const synced = !!lock && hubSeq === lock.seq
  async function run() {
    setBusy(true)
    try {
      const r = await post({ action: 'push' })
      await reload()
      setRes({ lock: r.lock ?? null, planRev: r.rev ?? null })
    } catch (e) {
      setRes({ error: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }
  return (
    <ApiBox
      name="Lockcode"
      spec="GET /edge/v1/lockcodes?since="
      maps="平台每次推送今天起 30 天的完整密碼，Gateway 比對上一版產生 DELETE／ADD 批次並遞增 SequenceNumber（內容相同不遞增）。場館以本機 seq 取增量，首次或落後太多取 FULL_SYNC；本機保存，斷網仍可驗證。這裡只顯示筆數，不顯示密碼。"
      result={res}
    >
      {lockErr ? (
        <p className="text-xs text-red-400">讀取同步狀態失敗：{lockErr}</p>
      ) : !lock ? (
        <p className="text-xs text-slate-400">尚未同步：平台還沒推送過 30 天門鎖密碼，或 Gateway 尚未升級支援 Lock Code API。</p>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 text-xs">
          <Field k="雲端 SequenceNumber">{lock.seq}</Field>
          <Field k="場館已套用 seq">{hubSeq === null ? '尚未回報' : hubSeq}</Field>
          <Field k="密碼筆數">{lock.count}</Field>
          <Field k="最後更新">{tpe(lock.updatedAt)}</Field>
          <Field k="Window Start">{tpe(lock.window.from)}</Field>
          <Field k="Window End">{tpe(lock.window.to)}</Field>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btn} disabled={busy} onClick={() => void run()}>
          推送並測試 Lockcode
        </button>
        {lock && verdict(synced, synced ? `場館已同步 seq ${lock.seq}` : `場館尚未同步（雲端 ${lock.seq}／場館 ${hubSeq ?? '—'}）`)}
      </div>
      {lock && lock.batches.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs text-slate-400">最近增量批次（{lock.batches.length}）</summary>
          <table className="mt-1 w-full text-xs">
            <tbody>
              {lock.batches.map((b) => (
                <tr key={b.seq} className="border-t border-slate-700">
                  <td className="py-0.5 pr-2 font-mono">seq {b.seq}</td>
                  <td className="pr-2">
                    <Pill tone={b.op === 'ADD' ? 'green' : 'amber'}>{b.op}</Pill>
                  </td>
                  <td className="pr-2">{b.count} 組</td>
                  <td className="text-slate-500">{tpe(b.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </ApiBox>
  )
}

// ─────────────────────────── API 狀態總覽 ───────────────────────────

const API_DEFS: { name: string; spec: string; match: (t: TrafficEntry) => boolean }[] = [
  { name: 'Heartbeat', spec: 'POST /heartbeat', match: (t) => t.method === 'POST' && t.path === '/heartbeat' },
  { name: 'Booking Info', spec: 'GET /plan', match: (t) => t.method === 'GET' && t.path.startsWith('/plan') },
  {
    name: 'Do Ask',
    spec: 'GET /commands・POST /commands/:id/ack',
    match: (t) => (t.method === 'GET' && t.path.startsWith('/commands') && t.note !== '無指令') || (t.method === 'POST' && /^\/commands\/[^/]+\/ack$/.test(t.path)),
  },
  { name: 'Do Status', spec: 'PUT /status', match: (t) => t.method === 'PUT' && t.path === '/status' },
  { name: 'Lock Code', spec: 'GET /lockcodes', match: (t) => t.method === 'GET' && t.path.startsWith('/lockcodes') },
]

/** 依 Gateway 流量紀錄（場館實際發出的請求）統計五支 API；沒有紀錄就顯示未呼叫，不推測 */
function ApiStatusCard({ q }: { q: (v: string, e?: string) => Promise<any> }) {
  const [traffic, setTraffic] = useState<TrafficEntry[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const qRef = useRef(q)
  qRef.current = q
  useEffect(() => {
    let alive = true
    const f = () =>
      qRef
        .current('traffic', '&limit=500')
        .then((r) => alive && (setTraffic(r.traffic), setErr(null)))
        .catch((e) => alive && setErr((e as Error).message))
    void f()
    const i = setInterval(f, 10_000)
    return () => {
      alive = false
      clearInterval(i)
    }
  }, [])
  return (
    <Card title="API 狀態總覽" desc="來源：Gateway 記錄的場館請求（最近 500 筆，含 HTTP 狀態與耗時）。摘要由 Gateway 產生，不含密碼、CardCode 與金鑰。">
      {err && <p className="mb-2 text-xs text-red-400">讀取失敗：{err}</p>}
      {!traffic ? (
        <p className="text-sm text-slate-400">讀取中…</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-xs">
            <thead>
              <tr className="border-b border-slate-700 text-left text-slate-400">
                <th className="py-2">API</th>
                <th>最近呼叫</th>
                <th>HTTP</th>
                <th>耗時</th>
                <th>結果</th>
                <th>近 500 筆內</th>
                <th>最近摘要</th>
              </tr>
            </thead>
            <tbody>
              {API_DEFS.map((d) => {
                const rows = traffic.filter(d.match)
                const last = rows[0]
                const fails = rows.filter((r) => r.status >= 400 && r.status !== 404)
                const lastFail = fails[0]
                return (
                  <tr key={d.name} className="border-t border-slate-700 align-top text-slate-300">
                    <td className="py-2 pr-2">
                      <div className="font-semibold text-slate-100">{d.name}</div>
                      <div className="font-mono text-[10px] text-slate-500">{d.spec}</div>
                    </td>
                    <td className="pr-2">{last ? `${tpe(last.at)}（${ago(last.at)}）` : '尚無紀錄'}</td>
                    <td className="pr-2 font-mono">{last?.status ?? '—'}</td>
                    <td className="pr-2">{last ? `${last.ms} ms` : '—'}</td>
                    <td className="pr-2">
                      {!last ? <Pill tone="gray">未呼叫</Pill> : last.status < 400 ? <Pill tone="green">成功</Pill> : last.status === 404 ? <Pill tone="amber">尚無資料</Pill> : <Pill tone="red">失敗</Pill>}
                    </td>
                    <td className="pr-2">
                      {rows.length} 次{fails.length ? <span className="text-red-400">・失敗 {fails.length}</span> : ''}
                      {lastFail && (
                        <div className="text-[10px] text-red-400">
                          最近失敗 {tpe(lastFail.at)}：{lastFail.note ?? `HTTP ${lastFail.status}`}
                        </div>
                      )}
                    </td>
                    <td className="max-w-[280px] break-words text-slate-500">{last?.note ?? '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

// ─────────────────────────── 五、設備連線狀態 ───────────────────────────

function DeviceStatusCard({ ov, active, stale, isSim, now }: { ov: Overview; active: Active | null; stale: boolean; isSim: boolean; now: number }) {
  const st = active?.status ?? null
  const base: [string, Tone] = !active ? ['NOT_CONNECTED', 'gray'] : !active.online ? ['OFFLINE', 'red'] : stale ? ['DEGRADED', 'amber'] : ['ONLINE', 'green']
  const hw = (v?: 'OK' | 'ERROR'): [string, Tone] => (!active ? ['NOT_CONNECTED', 'gray'] : !active.online ? ['OFFLINE', 'red'] : !v ? ['UNKNOWN', 'gray'] : v === 'OK' ? ['ONLINE', 'green'] : ['DEGRADED', 'amber'])
  const circuits = ov.plan?.circuits ?? []
  const group = (title: string, list: CircuitDef[]) => ({ title, list })
  const groups = [
    group('球場 A 設備', circuits.filter((c) => c.kind === 'COURT' && c.court === 'A')),
    group('球場 B 設備', circuits.filter((c) => c.kind === 'COURT' && c.court === 'B')),
    group('公共區域設備', circuits.filter((c) => c.kind !== 'COURT' && c.kind !== 'RESERVED')),
  ]
  const row = (name: string, id: string, chan: string, s: [string, Tone], latest: string, at?: string | null) => (
    <tr key={id + name} className="border-t border-slate-700 text-slate-300">
      <td className="py-2 pr-2 text-slate-100">{name}</td>
      <td className="pr-2 font-mono text-xs text-slate-400">{id}</td>
      <td className="pr-2 font-mono text-xs text-slate-400">{chan}</td>
      <td className="pr-2">
        <span className="flex gap-1">
          <Pill tone={s[1]}>{s[0]}</Pill>
          {isSim && <Pill tone="violet">SIMULATOR</Pill>}
        </span>
      </td>
      <td className="pr-2 text-slate-200">{latest}</td>
      <td className="text-xs text-slate-500">{at ? tpe(at) : '—'}</td>
    </tr>
  )
  return (
    <Card title="設備連線狀態" desc={`來源：${isSim ? 'Simulator（網頁模擬器）' : 'Real Hub（實體場館電腦）'}；狀態回報超過 10 分鐘視為過期（DEGRADED）。`}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-400 border-b border-slate-700">
              <th className="py-2 font-semibold">設備</th>
              <th className="font-semibold">ID</th>
              <th className="font-semibold">Channel</th>
              <th className="font-semibold">連線</th>
              <th className="font-semibold">最新狀態</th>
              <th className="font-semibold">最後回報</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colSpan={6} className="pt-3 pb-1 text-xs font-semibold text-slate-400">
                Edge 與硬體
              </td>
            </tr>
            {row('Edge Hub（場館電腦）', ov.activeSiteId ?? '—', '—', base, active?.agentVersion ?? '—', active?.lastSeenAt)}
            {row('配電盤／Relay（M-7045）', 'modbus', 'CH_0–15', hw(st?.hardware?.modbus), st?.hardware?.modbus ?? '—', st?.at)}
            {row('門鎖控制器', 'door:main', '—', hw(st?.hardware?.doorController), st?.door ? (st.door.locked ? '上鎖' : '開啟中') : '—', st?.at)}
            {row('語音設備', 'speaker', '—', hw(st?.hardware?.speaker), st?.hardware?.speaker ?? '未回報', st?.at)}
            {row('安防攝影機', 'nvr', `${ov.plan?.cameras?.length ?? 0} 支`, ['UNKNOWN', 'gray'], '狀態不在心跳回報內，請看攝影機分頁', null)}
            {groups.map((g) => [
              <tr key={g.title}>
                <td colSpan={6} className="pt-3 pb-1 text-xs font-semibold text-slate-400">
                  {g.title}（{g.list.length}）
                </td>
              </tr>,
              ...g.list.map((c) => {
                const actual = !stale ? (st?.circuits?.[c.no] ?? null) : null
                const exp = ov.plan ? expectedState(c, ov.plan, now) : null
                const mis = actual && exp && actual !== exp.state
                return row(c.name, `迴路 ${c.no}`, ch(c), base, actual ? `${actual}${mis ? `（應為 ${exp!.state}）` : ''}` : '—', st?.at)
              }),
            ])}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

// ─────────────────────────── 七、連線診斷 ───────────────────────────

type DiagResult = '通過' | '失敗' | '尚未設定' | '不適用' | '需要重新測試'
const DIAG_TONE: Record<DiagResult, Tone> = { 通過: 'green', 失敗: 'red', 尚未設定: 'gray', 不適用: 'gray', 需要重新測試: 'amber' }

function DiagnosticsCard({ ov, conn, active, target, q, sendAndWait }: { ov: Overview; conn: SiteConnection | null; active: Active | null; target: Target; q: (v: string, e?: string) => Promise<any>; sendAndWait: (c: EdgeCommand, live: boolean) => Promise<CommandRecord> }) {
  const [rows, setRows] = useState<{ name: string; r: DiagResult; note: string }[]>([])
  const [busy, setBusy] = useState(false)
  async function run() {
    setBusy(true)
    const out: { name: string; r: DiagResult; note: string }[] = []
    const push = (name: string, r: DiagResult, note: string) => (out.push({ name, r, note }), setRows([...out]))
    try {
      let o: Overview | null = null
      try {
        o = await q('overview')
        push('1. 雲端後端', '通過', '後台 API 正常回應')
      } catch (e) {
        push('1. 雲端後端', '失敗', (e as Error).message)
      }
      let c: SiteConnection | null = null
      try {
        const got: SiteConnection = await q('connection')
        c = got
        push('2. IoT Gateway', '通過', `場館 ${got.siteId} 連線資料可讀`)
      } catch (e) {
        push('2. IoT Gateway', o ? '失敗' : '需要重新測試', (e as Error).message)
      }
      const sim = o?.sites?.SIMULATOR
      push('3. Simulator', !sim ? '尚未設定' : sim.online ? '通過' : '失敗', !sim ? '模擬器尚未在 Gateway 開通（npm run iot:stack）' : sim.online ? '模擬器在線' : '模擬器已開通但離線')
      const live = o?.sites?.LIVE
      push('4. Real Hub 設定', live ? '通過' : '尚未設定', live ? `實體場館 ${live.siteId} 已開通（金鑰 v${live.keyVersion}）` : '實體場館電腦尚未在 Gateway 開通金鑰')
      const a = (o?.active ?? null) as Active | null
      const online = !!a?.online
      push('5. Heartbeat', !a ? '尚未設定' : online ? '通過' : '失敗', !a ? '目前連線對象尚未連過 Gateway' : online ? `最後心跳 ${ago(a.lastSeenAt)}` : `超過 ${c?.offlineAfterSec ?? '—'} 秒沒心跳`)
      const applied = !!a?.status && a.status.planRev === a.planRev
      push('6. Bookinfo（計畫同步）', !online ? '需要重新測試' : applied ? '通過' : '失敗', applied ? `場館已套用 rev ${a!.planRev}` : `雲端 rev ${a?.planRev ?? '—'}／場館 ${a?.status?.planRev ?? '—'}`)
      let rt: CommandRecord | null = null
      if (online) rt = await sendAndWait({ type: 'status.report' }, false)
      push('7. Doask（指令往返）', !online ? '需要重新測試' : rt?.status === 'ACKED' ? '通過' : '失敗', !online ? '場館離線，無法測試' : `要求回報 → ${rt?.status}${rt?.ack?.error ? `：${rt.ack.error}` : ''}`)
      const o2: Overview | null = online ? await q('overview').catch(() => null) : o
      const st2 = (o2?.active as Active | null)?.status
      const fresh = !!st2 && Date.now() - Date.parse(st2.at) < IOT_STATUS_STALE_MS
      push('8. Dostatus（狀態回報）', !online ? '需要重新測試' : fresh ? '通過' : '失敗', st2 ? `最後回報 ${ago(st2.at)}` : '從未回報')
      const codes = o2?.plan?.doorCodes?.length ?? 0
      push('9. Lockcode（門禁密碼）', codes === 0 ? '不適用' : !online ? '需要重新測試' : applied ? '通過' : '失敗', codes === 0 ? '計畫視窗內沒有密碼' : `${codes} 組，${applied ? '場館已套用' : '場館尚未套用'}`)
      const skew = c?.heartbeats?.[0]?.skewMs
      push('10. 時間同步', skew === undefined ? '需要重新測試' : Math.abs(skew) <= 2000 ? '通過' : '失敗', skew === undefined ? '沒有心跳資料' : `時差 ${skew} ms（門檻 ±2000 ms）`)
      const circuits = o2?.plan?.circuits ?? []
      const missing = circuits.filter((x) => !st2?.circuits?.[x.no])
      push('11. 16 通道回應', !fresh ? '需要重新測試' : missing.length === 0 ? '通過' : '失敗', !fresh ? '沒有最新狀態回報' : missing.length === 0 ? `${circuits.length} 路都有回報` : `缺少：${missing.map(ch).join('、')}`)
      const door = st2?.hardware?.doorController
      push('12. 門鎖', !fresh ? '需要重新測試' : door === 'OK' ? '通過' : door ? '失敗' : '尚未設定', !fresh ? '沒有最新狀態回報' : door ? `門禁控制器 ${door}・${st2?.door?.locked === false ? '開啟中' : '上鎖'}` : '場館沒有回報門禁控制器')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card
      title="連線診斷"
      desc={`依序檢查雲端到場館的每個環節（目前對象：${target === 'LIVE' ? 'Real Hub' : 'Simulator'}）。診斷只送「要求回報」，不會開關現場設備。`}
      right={
        <button type="button" className={btn} disabled={busy} onClick={() => void run()}>
          {busy ? '診斷中…' : '開始診斷'}
        </button>
      }
    >
      {rows.length === 0 ? (
        <p className="text-sm text-muted">
          目前：{conn ? (conn.online ? '場館在線' : '場館離線') : '尚未讀到連線資料'}・{active?.status ? `最後回報 ${ago(active.status.at)}` : '尚無狀態回報'}
        </p>
      ) : (
        <table className="w-full text-sm">
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className="border-t border-slate-700 text-slate-300">
                <td className="py-2 pr-2 font-medium text-slate-100">{r.name}</td>
                <td className="pr-2">
                  <Pill tone={DIAG_TONE[r.r]}>{r.r}</Pill>
                </td>
                <td className="text-xs text-slate-400">{r.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!ov.plan && <p className="mt-2 text-xs text-amber-700">組不出場館計畫：請確認場館代碼與迴路設定。</p>}
    </Card>
  )
}

// ─────────────────────────── 六、API 日誌 ───────────────────────────

function ApiLogCard({ q }: { q: (v: string, e?: string) => Promise<any> }) {
  const [tab, setTab] = useState<'traffic' | 'commands'>('traffic')
  const [traffic, setTraffic] = useState<TrafficEntry[]>([])
  const [cmds, setCmds] = useState<CommandRecord[]>([])
  const [quiet, setQuiet] = useState(true)
  const [onlyErr, setOnlyErr] = useState(false)
  const qRef = useRef(q)
  qRef.current = q
  useEffect(() => {
    let alive = true
    const f = () => {
      qRef.current('traffic', '&limit=200').then((r) => alive && setTraffic(r.traffic)).catch(() => {})
      qRef.current('commands').then((r) => alive && setCmds(r.commands)).catch(() => {})
    }
    f()
    const i = setInterval(f, 5_000)
    return () => {
      alive = false
      clearInterval(i)
    }
  }, [])
  const shown = traffic.filter((r) => (!onlyErr || r.status >= 400) && !(quiet && r.status < 400 && (r.path === '/heartbeat' || (r.path.startsWith('/commands?') && r.note === '無指令'))))
  return (
    <Card title="API 日誌" desc="Gateway 記錄的場館請求與雲端送出的指令（即時更新）。內容中的密碼、token、secret 一律遮罩。">
      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
        {(['traffic', 'commands'] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={`rounded-lg px-3 py-1 ${tab === t ? 'bg-emerald-700 text-white' : 'border border-zinc-300'}`}>
            {t === 'traffic' ? `請求紀錄（${traffic.length}）` : `指令紀錄（${cmds.length}）`}
          </button>
        ))}
        {tab === 'traffic' && (
          <>
            <label className="flex items-center gap-1 text-xs">
              <input type="checkbox" checked={quiet} onChange={(e) => setQuiet(e.target.checked)} /> 隱藏心跳與空輪詢
            </label>
            <label className="flex items-center gap-1 text-xs">
              <input type="checkbox" checked={onlyErr} onChange={(e) => setOnlyErr(e.target.checked)} /> 只看失敗
            </label>
          </>
        )}
      </div>
      <div className="max-h-[480px] overflow-auto">
        {tab === 'traffic' ? (
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-400 border-b border-slate-700">
                <th className="py-2 font-semibold">時間</th>
                <th className="font-semibold" />
                <th className="font-semibold">API</th>
                <th className="font-semibold">HTTP</th>
                <th className="font-semibold">Duration</th>
                <th className="font-semibold">結果</th>
                <th className="font-semibold">摘要</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={i} className="border-t border-slate-700 text-slate-300">
                  <td className="whitespace-nowrap py-2 pr-2 text-slate-500">{tpe(r.at)}</td>
                  <td className="pr-1 font-bold text-slate-400">{r.dir === 'up' ? '↑' : '↓'}</td>
                  <td className="pr-2 font-mono text-slate-400">
                    {r.method} {r.path}
                  </td>
                  <td className="pr-2 text-slate-400">{r.status}</td>
                  <td className="pr-2 text-slate-500">{r.ms} ms</td>
                  <td className="pr-2">{r.status < 400 ? <Pill tone="green">成功</Pill> : <Pill tone="red">失敗</Pill>}</td>
                  <td className="text-slate-500">{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-400 border-b border-slate-700">
                <th className="py-2 font-semibold">時間</th>
                <th className="font-semibold">指令</th>
                <th className="font-semibold">Request ID</th>
                <th className="font-semibold">狀態</th>
                <th className="font-semibold">耗時</th>
                <th className="font-semibold">錯誤</th>
              </tr>
            </thead>
            <tbody>
              {cmds.map((c) => (
                <tr key={c.id} className="border-t border-slate-700 align-top text-slate-300">
                  <td className="whitespace-nowrap py-2 pr-2 text-slate-500">{tpe(c.createdAt)}</td>
                  <td className="pr-2">
                    <details>
                      <summary className="cursor-pointer font-mono text-slate-400">{c.command.type}</summary>
                      <pre className="mt-1 max-w-md overflow-auto rounded bg-slate-800 border border-slate-700 p-2 text-[10px] text-slate-300">{json({ command: c.command, ack: c.ack, requestedBy: c.requestedBy })}</pre>
                    </details>
                  </td>
                  <td className="pr-2 font-mono text-slate-500">{c.id.slice(0, 18)}</td>
                  <td className="pr-2">
                    <Pill tone={c.status === 'ACKED' ? 'green' : c.status === 'EXPIRED' ? 'amber' : ['QUEUED', 'DELIVERED'].includes(c.status) ? 'blue' : 'red'}>{c.status}</Pill>
                  </td>
                  <td className="pr-2 text-slate-500">{c.ackedAt ? `${((Date.parse(c.ackedAt) - Date.parse(c.createdAt)) / 1000).toFixed(1)} 秒` : '—'}</td>
                  <td className="text-red-400">{c.ack?.error ?? (c.status === 'EXPIRED' ? '場館在期限內沒有取走' : '')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Card>
  )
}
