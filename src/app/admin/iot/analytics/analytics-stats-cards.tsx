/**
 * 分析統計卡片組件
 *
 * 顯示關鍵指標摘要
 */

'use client'

import {
  Card,
  CardContent,
} from '~/components/ui/card'
import {
  TrendingUp,
  Zap,
  AlertCircle,
  Clock,
} from 'lucide-react'
import { Loader2 } from 'lucide-react'

interface AnalyticsData {
  summary?: {
    totalDevices: number
    onlineDevices: number
    totalCommands: number
    commandSuccessRate: number
  }
}

interface AnalyticsStatsCardsProps {
  data: AnalyticsData | null
  isLoading: boolean
}

export default function AnalyticsStatsCards({
  data,
  isLoading,
}: AnalyticsStatsCardsProps) {
  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-4">
        {[1, 2, 3, 4].map(i => (
          <Card key={i}>
            <CardContent className="pt-6 flex items-center justify-center h-24">
              <Loader2 className="h-6 w-6 animate-spin" />
            </CardContent>
          </Card>
        ))}
      </div>
    )
  }

  const summary = data?.summary || {
    totalDevices: 0,
    onlineDevices: 0,
    totalCommands: 0,
    commandSuccessRate: 0,
  }

  const stats = [
    {
      title: '在線設備',
      value: `${summary.onlineDevices}/${summary.totalDevices}`,
      icon: Zap,
      color: 'text-green-600',
      bgColor: 'bg-green-50',
    },
    {
      title: '設備可用率',
      value: `${((summary.onlineDevices / (summary.totalDevices || 1)) * 100).toFixed(1)}%`,
      icon: TrendingUp,
      color: 'text-blue-600',
      bgColor: 'bg-blue-50',
    },
    {
      title: '命令成功率',
      value: `${summary.commandSuccessRate.toFixed(1)}%`,
      icon: Clock,
      color:
        summary.commandSuccessRate > 95
          ? 'text-green-600'
          : 'text-orange-600',
      bgColor:
        summary.commandSuccessRate > 95 ? 'bg-green-50' : 'bg-orange-50',
    },
    {
      title: '總命令數',
      value: summary.totalCommands,
      icon: AlertCircle,
      color: 'text-purple-600',
      bgColor: 'bg-purple-50',
    },
  ]

  return (
    <div className="grid gap-4 md:grid-cols-4">
      {stats.map((stat, i) => {
        const Icon = stat.icon
        return (
          <Card key={i}>
            <CardContent className="pt-6">
              <div className={`${stat.bgColor} rounded-lg p-3 inline-block mb-3`}>
                <Icon className={`h-6 w-6 ${stat.color}`} />
              </div>
              <p className="text-sm text-gray-600">{stat.title}</p>
              <p className="text-2xl font-bold mt-1">{stat.value}</p>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
