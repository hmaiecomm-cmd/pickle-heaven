'use client'

import { useState } from 'react'

/**
 * 設備控制面板
 * - 16 通道設備分組控制
 * - 球場 A/B、公共區域分類
 * - 自動/手動控制模式
 * - 預約時間軸
 */

interface Circuit {
  no: string
  channel: number
  name: string
  kind: string
  court?: string
  status?: 'ON' | 'OFF' | 'ERROR'
}

interface DeviceControlPanelProps {
  circuits?: Circuit[]
  overrides?: Array<{ circuit: string; state: string }>
}

const KIND_LABEL: Record<string, string> = {
  COURT: '球場',
  BUSINESS: '營業',
  NIGHT: '夜間',
  ALWAYS_ON: '24h',
  RESERVED: '預留',
}

const COURT_GROUPS = {
  'Court A': 'ball-a',
  'Court B': 'ball-b',
  'Public': 'public-area',
}

export function DeviceControlPanel({ circuits = [], overrides = [] }: DeviceControlPanelProps) {
  const [controlMode, setControlMode] = useState<'AUTO' | 'MANUAL'>('AUTO')
  const [selectedCircuits, setSelectedCircuits] = useState<Set<string>>(new Set())

  // 按場館分組
  const groups = {
    'ball-a': [] as Circuit[],
    'ball-b': [] as Circuit[],
    'public-area': [] as Circuit[],
  }

  for (const circuit of circuits) {
    if (circuit.name.toLowerCase().includes('court a') || circuit.court === 'A') {
      groups['ball-a'].push(circuit)
    } else if (circuit.name.toLowerCase().includes('court b') || circuit.court === 'B') {
      groups['ball-b'].push(circuit)
    } else {
      groups['public-area'].push(circuit)
    }
  }

  const getStatusColor = (status?: string) => {
    switch (status) {
      case 'ON':
        return 'bg-green-100 border-green-300 text-green-900'
      case 'OFF':
        return 'bg-gray-100 border-gray-300 text-gray-700'
      case 'ERROR':
        return 'bg-red-100 border-red-300 text-red-900'
      default:
        return 'bg-yellow-100 border-yellow-300 text-yellow-900'
    }
  }

  const toggleCircuit = (circuitNo: string) => {
    const newSelected = new Set(selectedCircuits)
    if (newSelected.has(circuitNo)) {
      newSelected.delete(circuitNo)
    } else {
      newSelected.add(circuitNo)
    }
    setSelectedCircuits(newSelected)
  }

  const renderCircuitCard = (circuit: Circuit) => {
    const isSelected = selectedCircuits.has(circuit.no)
    const override = overrides.find((o) => o.circuit === circuit.no)

    return (
      <div
        key={circuit.no}
        onClick={() => toggleCircuit(circuit.no)}
        className={`
          p-3 rounded-lg border-2 cursor-pointer transition
          ${isSelected ? 'ring-2 ring-blue-400' : ''}
          ${getStatusColor(circuit.status)}
        `}
      >
        <div className="flex items-center justify-between mb-1">
          <span className="font-semibold text-sm">DO{String(circuit.channel).padStart(2, '0')}</span>
          <span className={`inline-block w-3 h-3 rounded-full ${
            circuit.status === 'ON' ? 'bg-green-500' :
            circuit.status === 'OFF' ? 'bg-gray-400' :
            'bg-red-500'
          }`} />
        </div>
        <div className="text-xs font-medium truncate" title={circuit.name}>
          {circuit.name}
        </div>
        <div className="text-xs text-muted mt-1">
          {KIND_LABEL[circuit.kind] || circuit.kind}
        </div>
        {override && (
          <div className="text-xs mt-1 px-2 py-0.5 bg-orange-100 text-orange-900 rounded">
            手動 {override.state}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* 控制模式切換 */}
      <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
        <span className="text-sm font-semibold">控制模式：</span>
        <div className="flex gap-2">
          <button
            onClick={() => setControlMode('AUTO')}
            className={`px-3 py-1.5 rounded text-sm font-medium transition ${
              controlMode === 'AUTO'
                ? 'bg-blue-600 text-white'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            自動
          </button>
          <button
            onClick={() => setControlMode('MANUAL')}
            className={`px-3 py-1.5 rounded text-sm font-medium transition ${
              controlMode === 'MANUAL'
                ? 'bg-orange-600 text-white'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            手動
          </button>
        </div>
        <span className="text-xs text-muted ml-auto">
          已選 {selectedCircuits.size} 個設備
        </span>
      </div>

      {/* 快速操作 */}
      {selectedCircuits.size > 0 && controlMode === 'MANUAL' && (
        <div className="flex gap-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
          <button className="flex-1 px-3 py-1.5 bg-green-600 text-white rounded text-sm font-medium hover:bg-green-700 transition">
            打開 ({selectedCircuits.size})
          </button>
          <button className="flex-1 px-3 py-1.5 bg-gray-600 text-white rounded text-sm font-medium hover:bg-gray-700 transition">
            關閉 ({selectedCircuits.size})
          </button>
          <button className="px-3 py-1.5 bg-gray-200 text-gray-700 rounded text-sm font-medium hover:bg-gray-300 transition">
            清除選擇
          </button>
        </div>
      )}

      {/* 球場 A */}
      {groups['ball-a'].length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
            🎾 球場 A
            <span className="text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
              {groups['ball-a'].length} 設備
            </span>
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-2">
            {groups['ball-a'].map((circuit) => renderCircuitCard(circuit))}
          </div>
        </div>
      )}

      {/* 球場 B */}
      {groups['ball-b'].length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
            🎾 球場 B
            <span className="text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
              {groups['ball-b'].length} 設備
            </span>
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-2">
            {groups['ball-b'].map((circuit) => renderCircuitCard(circuit))}
          </div>
        </div>
      )}

      {/* 公共區域 */}
      {groups['public-area'].length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
            🌐 公共區域
            <span className="text-xs bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full">
              {groups['public-area'].length} 設備
            </span>
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-2">
            {groups['public-area'].map((circuit) => renderCircuitCard(circuit))}
          </div>
        </div>
      )}

      {/* 預約時間軸 */}
      <div className="mt-6 p-4 bg-gradient-to-r from-blue-50 to-purple-50 rounded-lg border border-blue-200">
        <h3 className="text-sm font-semibold text-gray-900 mb-3">📅 預約時間軸</h3>
        <div className="space-y-2">
          <div className="flex items-center gap-3 text-sm">
            <div className="flex-1 h-8 bg-gradient-to-r from-green-400 to-green-500 rounded-lg relative overflow-hidden">
              <div className="absolute right-0 top-0 h-full w-1 bg-blue-600" />
            </div>
            <span className="text-xs text-muted w-20">09:00 - 11:00</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <div className="flex-1 h-8 bg-gradient-to-r from-orange-400 to-orange-500 rounded-lg relative overflow-hidden">
              <div className="absolute right-0 top-0 h-full w-1 bg-blue-600" />
            </div>
            <span className="text-xs text-muted w-20">14:00 - 16:00</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <div className="flex-1 h-8 bg-gray-300 rounded-lg" />
            <span className="text-xs text-muted w-20">無預約</span>
          </div>
        </div>
        <p className="text-xs text-muted mt-3">
          💡 綠色：需要開啟燈/風扇；橍色：其他預約；灰色：場地空閒
        </p>
      </div>

      {/* 設備異常提示 */}
      <div className="p-4 bg-red-50 border border-red-200 rounded-lg hidden">
        <h3 className="text-sm font-semibold text-red-900 mb-2">⚠️ 設備異常檢測</h3>
        <ul className="space-y-1 text-sm text-red-800">
          <li>• DO04 狀態超期（最後更新於 15 分鐘前）</li>
          <li>• DO12 命令執行失敗（3 次重試後放棄）</li>
        </ul>
      </div>
    </div>
  )
}
