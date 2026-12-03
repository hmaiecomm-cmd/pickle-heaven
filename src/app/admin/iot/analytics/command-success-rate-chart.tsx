/**
 * 命令成功率圖表組件
 *
 * 顯示命令執行成功率統計
 */

'use client'

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/components/ui/card'
import { Badge } from '~/components/ui/badge'
import { Loader2 } from 'lucide-react'

interface CommandStats {
  total: number
  succeeded: number
  failed: number
  timeout: number
  successRate: number
  avgRetries: number
}

interface CommandSuccessRateChartProps {
  data: CommandStats
  isLoading: boolean
}

export default function CommandSuccessRateChart({
  data,
  isLoading,
}: CommandSuccessRateChartProps) {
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

  if (!data || data.total === 0) {
    return (
      <Card>
        <CardContent className="pt-6">
          <p className="text-center text-gray-500 py-8">
            暫無命令執行數據
          </p>
        </CardContent>
      </Card>
    )
  }

  const failureRate = 100 - data.successRate
  const failurePercentage = (data.failed / data.total) * 100
  const timeoutPercentage = (data.timeout / data.total) * 100

  return (
    <Card>
      <CardHeader>
        <CardTitle>命令執行統計</CardTitle>
        <CardDescription>
          命令成功率與失敗分析
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* 主統計 */}
        <div className="grid gap-4 md:grid-cols-4">
          {[
            { label: '總命令數', value: data.total, color: 'bg-blue-50' },
            { label: '成功', value: data.succeeded, color: 'bg-green-50' },
            { label: '失敗', value: data.failed, color: 'bg-red-50' },
            { label: '超時', value: data.timeout, color: 'bg-yellow-50' },
          ].map((stat, i) => (
            <div
              key={i}
              className={`${stat.color} border rounded-lg p-4`}
            >
              <p className="text-sm text-gray-600">{stat.label}</p>
              <p className="text-3xl font-bold">{stat.value}</p>
            </div>
          ))}
        </div>

        {/* 成功率進度條 */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-medium text-sm">成功率</span>
            <Badge variant="default">
              {data.successRate.toFixed(1)}%
            </Badge>
          </div>
          <div className="w-full bg-gray-100 rounded-full h-8 overflow-hidden">
            <div
              className="bg-green-500 h-full flex items-center justify-center transition-all"
              style={{ width: `${data.successRate}%` }}
            >
              {data.successRate > 50 && (
                <span className="text-white text-xs font-medium">
                  {data.successRate.toFixed(0)}%
                </span>
              )}
            </div>
            {data.successRate <= 50 && (
              <div className="absolute right-2 top-1/2 transform -translate-y-1/2">
                <span className="text-gray-600 text-xs font-medium">
                  {data.successRate.toFixed(0)}%
                </span>
              </div>
            )}
          </div>
        </div>

        {/* 失敗分析 */}
        <div className="border-t pt-4 space-y-3">
          <h4 className="font-medium text-sm">失敗分析</h4>
          <div className="space-y-2">
            {/* 失敗 */}
            <div className="flex items-center gap-3">
              <div className="flex-1 bg-gray-100 rounded h-6 overflow-hidden">
                <div
                  className="bg-red-500 h-full"
                  style={{ width: `${failurePercentage}%` }}
                />
              </div>
              <div className="w-24 text-right">
                <p className="text-xs text-gray-600">失敗</p>
                <p className="font-medium text-sm">
                  {data.failed} ({failurePercentage.toFixed(1)}%)
                </p>
              </div>
            </div>

            {/* 超時 */}
            <div className="flex items-center gap-3">
              <div className="flex-1 bg-gray-100 rounded h-6 overflow-hidden">
                <div
                  className="bg-yellow-500 h-full"
                  style={{ width: `${timeoutPercentage}%` }}
                />
              </div>
              <div className="w-24 text-right">
                <p className="text-xs text-gray-600">超時</p>
                <p className="font-medium text-sm">
                  {data.timeout} ({timeoutPercentage.toFixed(1)}%)
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 重試統計 */}
        <div className="border-t pt-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-600">平均重試次數</span>
            <span className="font-medium">
              {data.avgRetries.toFixed(2)} 次
            </span>
          </div>
        </div>

        {/* 建議 */}
        {data.successRate < 95 && (
          <div className="bg-orange-50 border border-orange-200 rounded p-3">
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
  )
}
