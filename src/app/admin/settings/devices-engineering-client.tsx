'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'

interface Venue {
  id: string
  name: string
  siteCode: string
  iotTarget: string
}

interface Heartbeat {
  id: string
  siteId: string
  connectionStatus: string
  latency?: number
  clockDrift?: number
  timeSinceLastHeartbeat?: number
}

interface ApiLog {
  id: string
  method: string
  path: string
  statusCode: number
  latency: number
  errorCode?: string
  requestAt: string
}

interface ApiStats {
  totalRequests: number
  successCount: number
  failureCount: number
  averageLatency: number
  byPath: Record<string, number>
}

const statusColors = {
  ONLINE: 'bg-green-100 text-green-800',
  OFFLINE: 'bg-red-100 text-red-800',
  DEGRADED: 'bg-yellow-100 text-yellow-800',
  NOT_CONFIGURED: 'bg-gray-100 text-gray-800',
}

const getStatusColor = (status: string) => statusColors[status as keyof typeof statusColors] || 'bg-gray-100 text-gray-800'

export function DevicesEngineeringClient() {
  const [venues, setVenues] = useState<Venue[]>([])
  const [selectedSiteId, setSelectedSiteId] = useState<string>('')
  const [tab, setTab] = useState<'heartbeat' | 'api-logs' | 'stats'>('heartbeat')
  const [heartbeat, setHeartbeat] = useState<Heartbeat | null>(null)
  const [apiLogs, setApiLogs] = useState<ApiLog[]>([])
  const [apiStats, setApiStats] = useState<ApiStats | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // 獲取場館列表
  useEffect(() => {
    const fetchVenues = async () => {
      try {
        const res = await fetch('/api/admin/iot-engineering?view=venues')
        const data = await res.json()
        setVenues(data.venues || [])
        if (data.venues?.[0]) {
          setSelectedSiteId(data.venues[0].siteCode)
        }
      } catch (e) {
        setError((e as Error).message)
      }
    }
    fetchVenues()
  }, [])

  // 刷新數據
  const refresh = useCallback(async () => {
    if (!selectedSiteId) return

    setLoading(true)
    setError(null)

    try {
      if (tab === 'heartbeat') {
        const res = await fetch(`/api/admin/iot-engineering?view=heartbeat&siteId=${selectedSiteId}`)
        const data = await res.json()
        setHeartbeat(data.heartbeat)
      } else if (tab === 'api-logs') {
        const res = await fetch(`/api/admin/iot-engineering?view=api-logs&siteId=${selectedSiteId}&limit=50`)
        const data = await res.json()
        setApiLogs(data.logs || [])
        setApiStats(data.stats)
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [selectedSiteId, tab])

  // 自動刷新
  useEffect(() => {
    refresh()
    const interval = setInterval(refresh, 5000)
    return () => clearInterval(interval)
  }, [refresh])

  const getStatusLabel = (status: string | null | undefined, timeSince?: number) => {
    if (!status) return 'UNKNOWN'
    if (timeSince && timeSince > 90000) return 'OFFLINE'
    if (timeSince && timeSince > 60000) return 'DEGRADED'
    return status
  }

  const statusLabel = heartbeat ? getStatusLabel(heartbeat.connectionStatus, heartbeat.timeSinceLastHeartbeat) : 'UNKNOWN'

  return (
    <div className="space-y-4 mt-6">
      {/* 場館選擇 */}
      <div className="flex gap-3 items-center">
        <label className="text-sm font-semibold">場館：</label>
        <select
          value={selectedSiteId}
          onChange={(e) => setSelectedSiteId(e.target.value)}
          className="rounded border bg-background px-2 py-1.5 text-sm"
        >
          {venues.map((v) => (
            <option key={v.siteCode} value={v.siteCode}>
              {v.name}
            </option>
          ))}
        </select>
      </div>

      {/* 標籤頁 */}
      <div className="flex gap-1 border-b">
        {(['heartbeat', 'api-logs', 'stats'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-2 text-sm border-b-2 ${
              tab === t
                ? 'border-primary font-semibold'
                : 'border-transparent text-muted-foreground'
            }`}
          >
            {t === 'heartbeat' ? '💓 心跳監控' : t === 'api-logs' ? '📋 API 日誌' : '📊 統計'}
          </button>
        ))}
      </div>

      {error && <div className="rounded bg-red-50 border border-red-200 p-3 text-sm text-red-800">{error}</div>}

      {/* Heartbeat 監控 */}
      {tab === 'heartbeat' && (
        <div className="space-y-3">
          {loading && <div className="text-center text-muted text-sm">加載中...</div>}
          {heartbeat && (
            <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-semibold">連接狀態</span>
                <span className={`px-3 py-1 rounded text-xs font-semibold ${getStatusColor(statusLabel)}`}>
                  {statusLabel}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-muted">延遲：</span>
                  <span className="font-mono">{heartbeat.latency ?? '—'} ms</span>
                </div>
                <div>
                  <span className="text-muted">時間差：</span>
                  <span className="font-mono">{heartbeat.clockDrift ?? '—'} ms</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* API 日誌 */}
      {tab === 'api-logs' && (
        <div className="space-y-3">
          {apiStats && (
            <div className="grid grid-cols-4 gap-2 text-sm">
              <div className="rounded bg-blue-50 p-2">
                <div className="text-xs text-muted">總請求</div>
                <div className="font-semibold">{apiStats.totalRequests}</div>
              </div>
              <div className="rounded bg-green-50 p-2">
                <div className="text-xs text-muted">成功</div>
                <div className="font-semibold">{apiStats.successCount}</div>
              </div>
              <div className="rounded bg-red-50 p-2">
                <div className="text-xs text-muted">失敗</div>
                <div className="font-semibold">{apiStats.failureCount}</div>
              </div>
              <div className="rounded bg-purple-50 p-2">
                <div className="text-xs text-muted">平均延遲</div>
                <div className="font-semibold">{apiStats.averageLatency} ms</div>
              </div>
            </div>
          )}

          {apiLogs.length > 0 && (
            <div className="rounded border border-zinc-200 overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="p-2 text-left">方法</th>
                    <th className="p-2 text-left">路由</th>
                    <th className="p-2 text-right">狀態</th>
                    <th className="p-2 text-right">延遲</th>
                    <th className="p-2 text-left">時間</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {apiLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-gray-50">
                      <td className="p-2 font-mono">{log.method}</td>
                      <td className="p-2 font-mono">{log.path}</td>
                      <td className={`p-2 text-right font-semibold ${
                        log.statusCode >= 200 && log.statusCode < 300
                          ? 'text-green-600'
                          : log.statusCode >= 400
                          ? 'text-red-600'
                          : 'text-gray-600'
                      }`}>
                        {log.statusCode}
                      </td>
                      <td className="p-2 text-right">{log.latency} ms</td>
                      <td className="p-2 text-muted text-xs">
                        {new Date(log.requestAt).toLocaleTimeString('zh-TW', { hour12: false })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 統計 */}
      {tab === 'stats' && (
        <div className="text-center text-muted text-sm py-8">
          統計信息在開發中...
        </div>
      )}
    </div>
  )
}
