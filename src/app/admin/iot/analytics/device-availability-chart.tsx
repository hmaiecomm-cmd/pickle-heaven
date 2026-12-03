/**
 * 設備可用性圖表組件
 *
 * 顯示設備時間段內的在線/離線狀態趨勢
 */

'use client'

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/components/ui/card'
import { Loader2 } from 'lucide-react'

interface AvailabilityData {
  timestamp: string
  onlineDevices: number
  totalDevices: number
  availabilityRate: number
}

interface DeviceAvailabilityChartProps {
  data: AvailabilityData[]
  isLoading: boolean
}

export default function DeviceAvailabilityChart({
  data,
  isLoading,
}: DeviceAvailabilityChartProps) {
  if (isLoading) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!data || data.length === 0) {
    return (
      <Card>
        <CardContent className="pt-6">
          <p className="text-center text-gray-500 py-8">
            暫無可用性數據
          </p>
        </CardContent>
      </Card>
    )
  }

  // 計算統計數據
  const avgAvailability =
    data.reduce((sum, d) => sum + d.availabilityRate, 0) / data.length
  const minAvailability = Math.min(...data.map(d => d.availabilityRate))
  const maxAvailability = Math.max(...data.map(d => d.availabilityRate))

  // 簡單的 ASCII 圖表
  const maxWidth = 40
  const minRate = Math.min(...data.map(d => d.availabilityRate))
  const maxRate = Math.max(...data.map(d => d.availabilityRate))
  const range = maxRate - minRate || 1

  return (
    <Card>
      <CardHeader>
        <CardTitle>設備可用性趨勢</CardTitle>
        <CardDescription>
          過去 {data.length} 天的設備在線狀態
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* 統計摘要 */}
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { label: '平均可用性', value: `${avgAvailability.toFixed(1)}%` },
            { label: '最小可用性', value: `${minAvailability.toFixed(1)}%` },
            { label: '最大可用性', value: `${maxAvailability.toFixed(1)}%` },
          ].map((stat, i) => (
            <div key={i} className="border rounded p-3">
              <p className="text-sm text-gray-600">{stat.label}</p>
              <p className="text-2xl font-bold">{stat.value}</p>
            </div>
          ))}
        </div>

        {/* 時間序列 */}
        <div className="space-y-2">
          <h4 className="font-medium text-sm">時間序列</h4>
          <div className="font-mono text-xs space-y-1">
            {data.slice(-14).map((d, i) => {
              const barWidth = Math.round(
                ((d.availabilityRate - minRate) / range) * maxWidth
              )
              return (
                <div key={i} className="flex items-center gap-3">
                  <span className="w-12 text-right">
                    {new Date(d.timestamp).toLocaleDateString('zh-TW')}
                  </span>
                  <div className="flex-1 bg-gray-100 rounded h-6 relative overflow-hidden">
                    <div
                      className="bg-green-500 h-full transition-all"
                      style={{ width: `${(d.availabilityRate / 100) * 100}%` }}
                    />
                  </div>
                  <span className="w-12 text-right">
                    {d.availabilityRate.toFixed(1)}%
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        {/* 設備詳情 */}
        <div className="border-t pt-4">
          <h4 className="font-medium text-sm mb-3">最新設備狀態</h4>
          {data.length > 0 && (
            <div className="text-sm space-y-1">
              <p>
                在線設備: <span className="font-medium">{data[data.length - 1].onlineDevices}</span> /{' '}
                {data[data.length - 1].totalDevices}
              </p>
              <p>
                可用率: <span className="font-medium">
                  {data[data.length - 1].availabilityRate.toFixed(1)}%
                </span>
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
