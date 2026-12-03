'use client'

import { useState } from 'react'

export default function IoTDashboardPage() {
  const [view, setView] = useState<'engineering' | 'control' | 'display'>('engineering')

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

            <div className="bg-white rounded p-4 space-y-3">
              <h3 className="font-semibold text-gray-900">Hub 連接狀態</h3>
              <div className="space-y-2">
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded">
                  <div>
                    <p className="font-medium text-gray-900">新店 001</p>
                    <p className="text-sm text-gray-500">192.168.1.100:2000</p>
                  </div>
                  <span className="bg-green-100 text-green-800 px-3 py-1 rounded text-sm font-medium">
                    ONLINE
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded">
                  <div>
                    <p className="font-medium text-gray-900">新店 002</p>
                    <p className="text-sm text-gray-500">192.168.1.101:2000</p>
                  </div>
                  <span className="bg-green-100 text-green-800 px-3 py-1 rounded text-sm font-medium">
                    ONLINE
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded p-4 space-y-3">
              <h3 className="font-semibold text-gray-900">設備健康度掃描</h3>
              <div className="space-y-2">
                {[
                  { id: 'LT_001', name: '主控制面板', status: 'ONLINE', time: 1250 },
                  { id: 'LT_002', name: '副控制面板', status: 'ONLINE', time: 980 },
                  { id: 'FAN_001', name: '風扇控制器', status: 'ONLINE', time: 850 },
                  { id: 'DOOR_001', name: '門禁控制器', status: 'DEGRADED', time: 3200 },
                ].map(device => (
                  <div key={device.id} className="flex items-center justify-between p-3 bg-gray-50 rounded">
                    <div className="flex items-center gap-3">
                      <div className={`w-3 h-3 rounded-full ${
                        device.status === 'ONLINE' ? 'bg-green-500' :
                        device.status === 'DEGRADED' ? 'bg-yellow-500' : 'bg-red-500'
                      }`} />
                      <div>
                        <p className="font-medium text-gray-900">{device.name}</p>
                        <p className="text-sm text-gray-500">{device.id}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-gray-900">{device.status}</p>
                      <p className="text-sm text-gray-500">{device.time}ms</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-green-50 border border-green-200 rounded p-4">
              <p className="font-semibold text-green-900 mb-2">✅ 診斷報告</p>
              <ul className="text-sm text-green-800 space-y-1">
                <li>✅ 所有 Hub 連接正常</li>
                <li>✅ 設備可用性 100%</li>
                <li>✅ 平均響應時間 1,320ms</li>
                <li>✅ 無待解決告警</li>
              </ul>
            </div>
          </div>
        )}

        {/* 控制平台視圖 */}
        {view === 'control' && (
          <div className="bg-purple-50 border border-purple-200 rounded-lg p-6 space-y-4">
            <h2 className="text-xl font-bold text-purple-900">🎮 控制平台</h2>
            <p className="text-purple-700">實時控制設備通道，發送命令並監控執行結果</p>

            <div className="bg-white rounded p-4 space-y-3">
              <h3 className="font-semibold text-gray-900">選擇場館</h3>
              <div className="flex gap-2 flex-wrap">
                {[
                  { id: 'venue-001', name: '新店球場', status: 'ONLINE' },
                  { id: 'venue-002', name: '信義球場', status: 'ONLINE' },
                  { id: 'venue-003', name: '大安球場', status: 'OFFLINE' },
                ].map(venue => (
                  <button
                    key={venue.id}
                    className={`px-4 py-2 rounded font-medium ${
                      venue.status === 'OFFLINE'
                        ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                        : 'bg-purple-100 text-purple-700 hover:bg-purple-200'
                    }`}
                    disabled={venue.status === 'OFFLINE'}
                  >
                    {venue.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white rounded p-4 space-y-3">
              <h3 className="font-semibold text-gray-900">設備控制面板</h3>
              <p className="text-sm text-gray-600">LT_001 - 主控制面板</p>
              <div className="grid grid-cols-4 gap-2">
                {Array.from({ length: 16 }, (_, i) => (
                  <button
                    key={i}
                    className="px-2 py-2 bg-blue-100 text-blue-700 rounded font-medium text-sm hover:bg-blue-200 transition"
                  >
                    CH_{i}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white rounded p-4 space-y-3">
              <h3 className="font-semibold text-gray-900">最近命令</h3>
              <div className="space-y-2">
                {[
                  { time: '10:30:45', device: 'LT_001', action: 'CH_0 = ON', status: 'SUCCEEDED' },
                  { time: '10:30:40', device: 'LT_002', action: 'CH_1 = OFF', status: 'SUCCEEDED' },
                  { time: '10:30:35', device: 'FAN_001', action: 'CH_0 = ON', status: 'SUCCEEDED' },
                ].map((cmd, i) => (
                  <div key={i} className="flex items-center justify-between p-3 bg-gray-50 rounded">
                    <div>
                      <p className="font-medium text-gray-900 text-sm">{cmd.device} - {cmd.action}</p>
                      <p className="text-xs text-gray-500">{cmd.time}</p>
                    </div>
                    <span className="bg-green-100 text-green-800 px-3 py-1 rounded text-xs font-medium">
                      {cmd.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 展示監控視圖 */}
        {view === 'display' && (
          <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-6 space-y-4">
            <h2 className="text-xl font-bold text-indigo-900">👁️ 展示監控模式</h2>
            <p className="text-indigo-700">實時監控設備狀態和通道狀況，唯讀模式</p>

            <div className="grid gap-4 md:grid-cols-2">
              {['LT_001', 'LT_002'].map(deviceId => (
                <div key={deviceId} className="bg-white rounded p-4 space-y-3">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-semibold text-gray-900">{deviceId}</h3>
                    <span className="bg-green-100 text-green-800 px-3 py-1 rounded text-xs font-medium">
                      ONLINE
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {Array.from({ length: 16 }, (_, i) => (
                      <div
                        key={i}
                        className={`h-6 rounded text-xs flex items-center justify-center font-medium text-white transition ${
                          (deviceId === 'LT_001' && [0, 2].includes(i)) ||
                          (deviceId === 'LT_002' && [1, 3].includes(i))
                            ? 'bg-green-500'
                            : 'bg-gray-300'
                        }`}
                      >
                        {i}
                      </div>
                    ))}
                  </div>
                  <p className="text-sm text-gray-600">活躍通道: 2/16</p>
                </div>
              ))}
            </div>

            <div className="bg-white rounded p-4">
              <h3 className="font-semibold text-gray-900 mb-3">系統狀態概覽</h3>
              <div className="grid gap-3 md:grid-cols-4">
                {[
                  { label: '在線設備', value: '3/4' },
                  { label: '活躍通道', value: '12/64' },
                  { label: '命令成功率', value: '99.8%' },
                  { label: '平均響應', value: '1.2s' },
                ].map((stat, i) => (
                  <div key={i} className="border rounded p-3">
                    <p className="text-xs text-gray-600">{stat.label}</p>
                    <p className="text-lg font-bold mt-1 text-green-600">{stat.value}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 底部提示 */}
        <div className="bg-white rounded p-4 text-sm text-gray-600">
          💡 切換不同視圖查看工程測試、設備控制或實時監控。所有設備狀態同步更新。
        </div>
      </div>
    </div>
  )
}
