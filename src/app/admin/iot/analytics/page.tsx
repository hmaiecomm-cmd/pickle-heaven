/**
 * 後台頁面：/admin/iot/analytics
 *
 * IoT 設備狀態分析與報告
 * - 實時設備可用性監控
 * - 命令成功率分析
 * - 性能指標展示
 * - 數據匯出功能
 */

'use client'

import { useState, useEffect } from 'react'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/components/ui/card'
import { Button } from '~/components/ui/button'
import { Badge } from '~/components/ui/badge'
import {
  BarChart3,
  TrendingUp,
  AlertCircle,
  CheckCircle,
  Download,
  Zap,
  Eye,
  Clock,
} from 'lucide-react'

export default function IoTAnalyticsPage() {
  const [selectedVenue, setSelectedVenue] = useState('venue-001')
  const [loading, setLoading] = useState(false)

  // 模擬數據
  const venues = [
    { id: 'venue-001', name: '新店球場' },
    { id: 'venue-002', name: '信義球場' },
    { id: 'venue-003', name: '大安球場' },
  ]

  const stats = {
    onlineDevices: 9,
    totalDevices: 10,
    commandSuccess: 98.5,
    totalCommands: 1250,
    avgLatency: 1245,
    p95Latency: 2850,
  }

  const availabilityData = [
    { date: '11/26', rate: 92 },
    { date: '11/27', rate: 95 },
    { date: '11/28', rate: 98 },
    { date: '11/29', rate: 96 },
    { date: '11/30', rate: 94 },
    { date: '12/01', rate: 99 },
    { date: '12/02', rate: 97 },
    { date: '12/03', rate: 98 },
  ]

  const successRateData = {
    succeeded: 1232,
    failed: 15,
    timeout: 3,
  }

  const handleExport = async (format: 'csv' | 'json') => {
    setLoading(true)
    try {
      // 模擬導出
      const data = {
        venueId: selectedVenue,
        exportedAt: new Date().toISOString(),
        stats,
        availabilityData,
      }

      const content =
        format === 'csv'
          ? convertToCSV(data)
          : JSON.stringify(data, null, 2)

      const blob = new Blob([content], {
        type: format === 'csv' ? 'text/csv' : 'application/json',
      })

      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `analytics-${selectedVenue}-${Date.now()}.${format}`
      a.click()
      window.URL.revokeObjectURL(url)
    } finally {
      setLoading(false)
    }
  }

  const convertToCSV = (data: any) => {
    const rows = [
      ['Date', 'Availability Rate'],
      ...data.availabilityData.map((d: any) => [d.date, d.rate]),
    ]
    return rows.map(r => r.join(',')).join('\n')
  }

  return (
    <div className="space-y-6 p-6">
      {/* 頁頭 */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">IoT 狀態分析</h1>
          <p className="text-gray-500 mt-1">
            設備可用性、趨勢與性能分析
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleExport('csv')}
            disabled={loading}
          >
            <Download className="mr-2 h-4 w-4" />
            匯出 CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleExport('json')}
            disabled={loading}
          >
            <Download className="mr-2 h-4 w-4" />
            匯出 JSON
          </Button>
        </div>
      </div>

      {/* 場館選擇 */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">選擇場館</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2 flex-wrap">
            {venues.map(venue => (
              <Button
                key={venue.id}
                variant={
                  selectedVenue === venue.id ? 'default' : 'outline'
                }
                size="sm"
                onClick={() => setSelectedVenue(venue.id)}
              >
                {venue.name}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 統計卡片 */}
      <div className="grid gap-4 md:grid-cols-4">
        {/* 在線設備 */}
        <Card>
          <CardContent className="pt-6">
            <div className="bg-green-50 rounded-lg p-3 inline-block mb-3">
              <Zap className="h-6 w-6 text-green-600" />
            </div>
            <p className="text-sm text-gray-600">在線設備</p>
            <p className="text-2xl font-bold mt-1">
              {stats.onlineDevices}/{stats.totalDevices}
            </p>
          </CardContent>
        </Card>

        {/* 設備可用率 */}
        <Card>
          <CardContent className="pt-6">
            <div className="bg-blue-50 rounded-lg p-3 inline-block mb-3">
              <TrendingUp className="h-6 w-6 text-blue-600" />
            </div>
            <p className="text-sm text-gray-600">設備可用率</p>
            <p className="text-2xl font-bold mt-1">
              {((stats.onlineDevices / stats.totalDevices) * 100).toFixed(1)}%
            </p>
          </CardContent>
        </Card>

        {/* 命令成功率 */}
        <Card>
          <CardContent className="pt-6">
            <div className="bg-green-50 rounded-lg p-3 inline-block mb-3">
              <CheckCircle className="h-6 w-6 text-green-600" />
            </div>
            <p className="text-sm text-gray-600">命令成功率</p>
            <p className="text-2xl font-bold mt-1">
              {stats.commandSuccess.toFixed(1)}%
            </p>
          </CardContent>
        </Card>

        {/* 總命令數 */}
        <Card>
          <CardContent className="pt-6">
            <div className="bg-purple-50 rounded-lg p-3 inline-block mb-3">
              <BarChart3 className="h-6 w-6 text-purple-600" />
            </div>
            <p className="text-sm text-gray-600">總命令數</p>
            <p className="text-2xl font-bold mt-1">
              {stats.totalCommands.toLocaleString()}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 可用性趨勢 */}
      <Card>
        <CardHeader>
          <CardTitle>設備可用性趨勢</CardTitle>
          <CardDescription>過去 8 天的設備在線狀態</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* 迷你圖表 */}
          <div className="space-y-2">
            {availabilityData.map((data, i) => (
              <div key={i} className="flex items-center gap-3">
                <span className="w-12 text-sm font-medium">{data.date}</span>
                <div className="flex-1 bg-gray-100 rounded h-6 overflow-hidden">
                  <div
                    className="bg-gradient-to-r from-green-400 to-green-500 h-full transition-all"
                    style={{ width: `${data.rate}%` }}
                  />
                </div>
                <span className="w-12 text-right text-sm font-medium">
                  {data.rate}%
                </span>
              </div>
            ))}
          </div>

          {/* 統計摘要 */}
          <div className="grid gap-3 md:grid-cols-3 mt-6 pt-6 border-t">
            {[
              { label: '平均可用性', value: '96.1%' },
              { label: '最小可用性', value: '92.0%' },
              { label: '最大可用性', value: '99.0%' },
            ].map((stat, i) => (
              <div key={i} className="border rounded p-3">
                <p className="text-sm text-gray-600">{stat.label}</p>
                <p className="text-xl font-bold mt-1">{stat.value}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 命令成功率 */}
      <Card>
        <CardHeader>
          <CardTitle>命令執行統計</CardTitle>
          <CardDescription>命令成功率與失敗分析</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* 成功率進度條 */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-medium">成功率</span>
              <Badge variant="default">
                {stats.commandSuccess.toFixed(1)}%
              </Badge>
            </div>
            <div className="w-full bg-gray-100 rounded-full h-8 overflow-hidden">
              <div
                className="bg-gradient-to-r from-green-400 to-green-500 h-full flex items-center justify-center transition-all"
                style={{ width: `${stats.commandSuccess}%` }}
              >
                <span className="text-white text-xs font-medium">
                  {stats.commandSuccess.toFixed(0)}%
                </span>
              </div>
            </div>
          </div>

          {/* 失敗分析 */}
          <div className="border-t pt-4 space-y-3">
            <h4 className="font-medium text-sm">執行統計</h4>
            {[
              {
                label: '成功',
                count: successRateData.succeeded,
                color: 'bg-green-500',
              },
              {
                label: '失敗',
                count: successRateData.failed,
                color: 'bg-red-500',
              },
              {
                label: '超時',
                count: successRateData.timeout,
                color: 'bg-yellow-500',
              },
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="flex-1">
                  <p className="text-xs text-gray-600">{item.label}</p>
                  <div className="flex-1 bg-gray-100 rounded h-5 overflow-hidden mt-1">
                    <div
                      className={`${item.color} h-full`}
                      style={{
                        width: `${
                          (item.count /
                            (successRateData.succeeded +
                              successRateData.failed +
                              successRateData.timeout)) *
                          100
                        }%`,
                      }}
                    />
                  </div>
                </div>
                <div className="w-24 text-right">
                  <p className="text-xs text-gray-600">
                    {(
                      (item.count /
                        (successRateData.succeeded +
                          successRateData.failed +
                          successRateData.timeout)) *
                      100
                    ).toFixed(1)}
                    %
                  </p>
                  <p className="font-medium text-sm">{item.count}</p>
                </div>
              </div>
            ))}
          </div>

          {/* 建議 */}
          {stats.commandSuccess < 95 && (
            <div className="bg-orange-50 border border-orange-200 rounded p-3 mt-4">
              <p className="text-xs text-orange-900 font-medium">
                ⚠ 成功率低於 95%
              </p>
              <p className="text-xs text-orange-700 mt-1">
                建議檢查 Hub 連接狀態或網絡穩定性
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 性能指標 */}
      <Card>
        <CardHeader>
          <CardTitle>命令執行性能</CardTitle>
          <CardDescription>平均執行時間與分佈</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-4">
            {[
              { label: '平均耗時', value: `${stats.avgLatency}ms` },
              { label: '最小耗時', value: '100ms' },
              { label: '最大耗時', value: '5000ms' },
              { label: 'P95 耗時', value: `${stats.p95Latency}ms` },
            ].map((metric, i) => (
              <div key={i} className="border rounded p-4">
                <p className="text-sm text-gray-600">{metric.label}</p>
                <p className="text-2xl font-bold mt-2">{metric.value}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 安全提示 */}
      <Card className="bg-blue-50 border-blue-200">
        <CardContent className="pt-6 flex gap-3">
          <AlertCircle className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-blue-900">
            <p className="font-medium">系統狀態正常</p>
            <ul className="list-disc list-inside text-xs mt-2 space-y-1">
              <li>所有 Hub 連接正常</li>
              <li>設備可用性 > 95%</li>
              <li>命令成功率 > 98%</li>
              <li>無待解決告警</li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
