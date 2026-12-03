'use client'

import { useState, useEffect } from 'react'
import type { SiteSummary } from '@gh/iot-contract'

interface DashboardData {
  error: string | null
  message?: string
  venues: Array<{ id: string; name: string; siteCode: string; target: string }>
  overviews: Array<{
    venue: { id: string; name: string; siteCode: string; target: string }
    configured: boolean
    activeSiteId?: string
    sites?: { LIVE: SiteSummary | null; SIMULATOR: SiteSummary | null }
    active?: SiteSummary | null
  }>
}

export default function IoTDashboardPage() {
  const [view, setView] = useState<'engineering' | 'control' | 'display'>('engineering')
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await fetch('/api/admin/iot/dashboard', { cache: 'no-store' })
        const json = await res.json()
        setData(json ?? { error: 'NO_DATA', venues: [], overviews: [] })
        if (json?.error) setError(json.message || json.error)
      } catch (e) {
        setError((e as Error).message)
        setData({ error: 'FETCH_ERROR', venues: [], overviews: [] })
      } finally {
        setLoading(false)
      }
    }
    fetchData()
    const interval = setInterval(fetchData, 3000)
    return () => clearInterval(interval)
  }, [])

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* 標題 */}
        <div>
          <h1 className="text-3xl font-bold text-gray-900">IoT 統一管理中心</h1>
          <p className="text-gray-600 mt-2">工程測試 | 控制平台 | 展示監控</p>
        </div>

        {/* 視圖切換按鈕 */}
        <div className="flex gap-3 flex-wrap">
          <button
            onClick={() => setView('engineering')}
            className={`px-4 py-2 rounded font-medium transition ${
              view === 'engineering'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 border border-gray-300'
            }`}
          >
            🧪 工程測試
          </button>
          <button
            onClick={() => setView('control')}
            className={`px-4 py-2 rounded font-medium transition ${
              view === 'control'
                ? 'bg-purple-600 text-white'
                : 'bg-white text-gray-700 border border-gray-300'
            }`}
          >
            🎮 控制平台
          </button>
          <button
            onClick={() => setView('display')}
            className={`px-4 py-2 rounded font-medium transition ${
              view === 'display'
                ? 'bg-indigo-600 text-white'
                : 'bg-white text-gray-700 border border-gray-300'
            }`}
          >
            👁️ 展示監控
          </button>
        </div>

        {/* 工程測試視圖 */}
        {view === 'engineering' && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 space-y-4">
            <h2 className="text-xl font-bold text-blue-900">🧪 工程測試模式</h2>
            <p className="text-blue-700">實時檢查所有設備連接狀態、響應時間和通信健康度</p>

            {loading && <div className="text-center py-4 text-gray-600">加載中...</div>}
            {error && <div className="bg-red-50 border border-red-200 rounded p-4 text-red-800">{error}</div>}

            {!loading && data && (
              <>
                <div className="bg-white rounded p-4 space-y-3">
                  <h3 className="font-semibold text-gray-900">Hub 連接狀態</h3>
                  <div className="space-y-2">
                    {data.overviews.map((ov) => {
                      const site = ov.active
                      const target = ov.venue.target
                      const statusColor = !ov.configured
                        ? 'bg-gray-100 text-gray-800'
                        : target === 'SIMULATOR'
                        ? 'bg-blue-100 text-blue-800'
                        : site
                        ? 'bg-green-100 text-green-800'
                        : 'bg-red-100 text-red-800'
                      const statusText = !ov.configured
                        ? 'UNCONFIGURED'
                        : target === 'SIMULATOR'
                        ? 'SIMULATOR'
                        : site
                        ? 'ONLINE'
                        : 'OFFLINE'

                      return (
                        <div key={ov.venue.id} className="flex items-center justify-between p-3 bg-gray-50 rounded">
                          <div>
                            <p className="font-medium text-gray-900">{ov.venue.name}</p>
                            <p className="text-sm text-gray-500">{ov.venue.siteCode}</p>
                          </div>
                          <span className={`${statusColor} px-3 py-1 rounded text-sm font-medium`}>
                            {statusText}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>

                <div className="bg-white rounded p-4 space-y-3">
                  <h3 className="font-semibold text-gray-900">系統配置狀態</h3>
                  <div className="space-y-2 text-sm">
                    {data.overviews.map((ov) => (
                      <div key={ov.venue.id} className="p-3 bg-gray-50 rounded">
                        <p className="font-medium text-gray-900 mb-2">{ov.venue.name}</p>
                        {!ov.configured ? (
                          <p className="text-amber-700">⚠️ 尚未設定 IoT Gateway（IOT_GATEWAY_URL、IOT_PLATFORM_SECRET）</p>
                        ) : (
                          <div className="space-y-1 text-gray-700">
                            <p>✅ Gateway 已配置</p>
                            <p>連線模式：{ov.venue.target === 'SIMULATOR' ? '模擬器' : '實體設備'}</p>
                            {ov.active && (
                              <>
                                <p>Site ID：{ov.activeSiteId}</p>
                                <p>電路：{Object.keys(ov.active.status?.circuits ?? {}).length} 個</p>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* 控制平台視圖 */}
        {view === 'control' && (
          <div className="bg-purple-50 border border-purple-200 rounded-lg p-6 space-y-4">
            <h2 className="text-xl font-bold text-purple-900">🎮 控制平台</h2>
            <p className="text-purple-700">實時控制設備通道，發送命令並監控執行結果</p>

            {loading && <div className="text-center py-4 text-gray-600">加載中...</div>}
            {error && <div className="bg-red-50 border border-red-200 rounded p-4 text-red-800">{error}</div>}

            {!loading && data && (
              <>
                <div className="bg-white rounded p-4 space-y-3">
                  <h3 className="font-semibold text-gray-900">選擇場館</h3>
                  <div className="flex gap-2 flex-wrap">
                    {data.overviews.map((ov) => {
                      const isAvailable = ov.configured && ov.active
                      return (
                        <button
                          key={ov.venue.id}
                          className={`px-4 py-2 rounded font-medium ${
                            isAvailable
                              ? 'bg-purple-100 text-purple-700 hover:bg-purple-200'
                              : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                          }`}
                          disabled={!isAvailable}
                        >
                          {ov.venue.name}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="bg-amber-50 border border-amber-200 rounded p-4">
                  <p className="text-sm text-amber-800">
                    💡 請使用「地端 IoT（工程測試）」頁面進行設備控制、發送命令和測試操作。
                  </p>
                </div>

                <div className="bg-white rounded p-4">
                  <h3 className="font-semibold text-gray-900 mb-3">場館狀態</h3>
                  <div className="space-y-2">
                    {data.overviews.map((ov) => (
                      <div key={ov.venue.id} className="p-3 bg-gray-50 rounded flex justify-between items-center">
                        <div>
                          <p className="font-medium text-gray-900">{ov.venue.name}</p>
                          <p className="text-sm text-gray-500">{ov.venue.siteCode}</p>
                        </div>
                        <span className={`px-3 py-1 rounded text-sm font-medium ${
                          ov.active
                            ? 'bg-green-100 text-green-800'
                            : ov.configured
                            ? 'bg-yellow-100 text-yellow-800'
                            : 'bg-gray-100 text-gray-800'
                        }`}>
                          {!ov.configured ? 'UNCONFIGURED' : ov.active ? 'READY' : 'OFFLINE'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* 展示監控視圖 */}
        {view === 'display' && (
          <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-6 space-y-4">
            <h2 className="text-xl font-bold text-indigo-900">👁️ 展示監控模式</h2>
            <p className="text-indigo-700">實時監控設備狀態和通道狀況，唯讀模式</p>

            {loading && <div className="text-center py-4 text-gray-600">加載中...</div>}
            {error && <div className="bg-red-50 border border-red-200 rounded p-4 text-red-800">{error}</div>}

            {!loading && data && (
              <>
                <div className="grid gap-4 md:grid-cols-2">
                  {data.overviews.map((ov) => (
                    <div key={ov.venue.id} className="bg-white rounded p-4 space-y-3">
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="font-semibold text-gray-900">{ov.venue.name}</h3>
                        <span className={`px-3 py-1 rounded text-xs font-medium ${
                          ov.active
                            ? 'bg-green-100 text-green-800'
                            : ov.configured
                            ? 'bg-yellow-100 text-yellow-800'
                            : 'bg-gray-100 text-gray-800'
                        }`}>
                          {!ov.configured ? 'UNCONFIGURED' : ov.active ? 'ONLINE' : 'OFFLINE'}
                        </span>
                      </div>
                      <div className="text-sm text-gray-600">
                        <p>Site Code: {ov.venue.siteCode}</p>
                        {ov.venue.target === 'SIMULATOR' && <p className="text-blue-600 font-medium">🔷 模擬器模式</p>}
                        {ov.active && (
                          <>
                            <p>電路: {Object.keys(ov.active.status?.circuits ?? {}).length} 個</p>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="bg-white rounded p-4">
                  <h3 className="font-semibold text-gray-900 mb-3">系統整體狀態</h3>
                  <div className="grid gap-3 md:grid-cols-4">
                    {(() => {
                      const overviews = data?.overviews ?? []
                      const totalVenues = overviews.length
                      const onlineVenues = overviews.filter(o => o.active).length
                      const configuredVenues = overviews.filter(o => o.configured).length
                      const totalCircuits = overviews.reduce((sum, o) => sum + Object.keys(o.active?.status?.circuits ?? {}).length, 0)

                      return [
                        { label: '在線場館', value: `${onlineVenues}/${totalVenues}` },
                        { label: '已配置', value: `${configuredVenues}/${totalVenues}` },
                        { label: '總電路數', value: totalCircuits.toString() },
                        { label: '模式', value: overviews.some(o => o.venue.target === 'SIMULATOR') ? 'MIXED' : 'LIVE' },
                      ].map((stat, i) => (
                        <div key={i} className="border rounded p-3">
                          <p className="text-xs text-gray-600">{stat.label}</p>
                          <p className="text-lg font-bold mt-1 text-indigo-600">{stat.value}</p>
                        </div>
                      ))
                    })()}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* 底部提示 */}
        <div className="bg-white rounded p-4 text-sm text-gray-600 space-y-2">
          <p>💡 本儀表板顯示真實的 IoT Hub 連接狀態。</p>
          <ul className="space-y-1 ml-4">
            <li>🟢 ONLINE - Hub 已連接且正常工作</li>
            <li>🔴 OFFLINE - Hub 配置但未連接</li>
            <li>🔷 SIMULATOR - 連接到模擬器模式</li>
            <li>⚠️ UNCONFIGURED - 尚未配置 IoT Gateway</li>
          </ul>
          <p>詳細的設備控制和命令發送請到「地端 IoT（工程測試）」頁面操作。</p>
        </div>
      </div>
    </div>
  )
}
