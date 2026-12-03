/**
 * 後台頁面：/admin/iot/analytics
 *
 * IoT 設備狀態分析與報告
 * - 設備可用性分析
 * - 狀態趨勢圖表
 * - 命令成功率統計
 * - 數據匯出
 */

'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '~/components/ui/tabs'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/components/ui/card'
import { Button } from '~/components/ui/button'
import { Badge } from '~/components/ui/badge'
import { Input } from '~/components/ui/input'
import {
  TrendingUp,
  BarChart3,
  Clock,
  CheckCircle,
  Download,
} from 'lucide-react'
import DeviceAvailabilityChart from './device-availability-chart'
import CommandSuccessRateChart from './command-success-rate-chart'
import AnalyticsStatsCards from './analytics-stats-cards'

export default function IoTAnalyticsPage() {
  const [selectedVenue, setSelectedVenue] = useState<string>('')
  const [dateRange, setDateRange] = useState({
    startDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    endDate: new Date(),
  })
  const [venues, setVenues] = useState<any[]>([])

  // 取得場館列表
  const { data: venuesData, isLoading: venuesLoading } = useQuery({
    queryKey: ['venues'],
    queryFn: async () => {
      const res = await fetch('/api/admin/venues')
      if (!res.ok) throw new Error('Failed to fetch venues')
      return res.json()
    },
  })

  // 取得分析數據
  const { data: analyticsData, isLoading: analyticsLoading } = useQuery({
    queryKey: ['analytics', selectedVenue, dateRange],
    queryFn: async () => {
      if (!selectedVenue) return null
      const res = await fetch(
        `/api/admin/iot/analytics?venueId=${selectedVenue}&startDate=${dateRange.startDate.toISOString()}&endDate=${dateRange.endDate.toISOString()}`
      )
      if (!res.ok) throw new Error('Failed to fetch analytics')
      return res.json()
    },
    enabled: !!selectedVenue,
  })

  // 初始化場館
  if (venuesData?.venues && venues.length === 0) {
    setVenues(venuesData.venues)
    if (venuesData.venues.length > 0 && !selectedVenue) {
      setSelectedVenue(venuesData.venues[0].id)
    }
  }

  const handleExport = async (format: 'csv' | 'json') => {
    if (!selectedVenue || !analyticsData) return

    try {
      const res = await fetch(
        `/api/admin/iot/analytics/export?venueId=${selectedVenue}&format=${format}&startDate=${dateRange.startDate.toISOString()}&endDate=${dateRange.endDate.toISOString()}`
      )

      if (!res.ok) throw new Error('Export failed')

      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `iot-analytics-${selectedVenue}-${Date.now()}.${format}`
      a.click()
    } catch (error) {
      console.error('Export error:', error)
    }
  }

  return (
    <div className="space-y-6 p-6">
      {/* 頁頭 */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">IoT 狀態分析</h1>
          <p className="text-gray-500">
            設備可用性、趨勢與性能分析
          </p>
        </div>
        {selectedVenue && analyticsData && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport('csv')}
            >
              <Download className="mr-2 h-4 w-4" />
              匯出 CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport('json')}
            >
              <Download className="mr-2 h-4 w-4" />
              匯出 JSON
            </Button>
          </div>
        )}
      </div>

      {/* 場館選擇 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">選擇場館與日期</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="text-sm font-medium">場館</label>
              <div className="flex gap-2 mt-2 flex-wrap">
                {venues.map(venue => (
                  <Badge
                    key={venue.id}
                    variant={
                      selectedVenue === venue.id ? 'default' : 'outline'
                    }
                    className="cursor-pointer"
                    onClick={() => setSelectedVenue(venue.id)}
                  >
                    {venue.name}
                  </Badge>
                ))}
              </div>
            </div>

            <div>
              <label className="text-sm font-medium">開始日期</label>
              <Input
                type="date"
                value={dateRange.startDate.toISOString().split('T')[0]}
                onChange={e =>
                  setDateRange({
                    ...dateRange,
                    startDate: new Date(e.target.value),
                  })
                }
                className="mt-2"
              />
            </div>

            <div>
              <label className="text-sm font-medium">結束日期</label>
              <Input
                type="date"
                value={dateRange.endDate.toISOString().split('T')[0]}
                onChange={e =>
                  setDateRange({
                    ...dateRange,
                    endDate: new Date(e.target.value),
                  })
                }
                className="mt-2"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 統計卡片 */}
      {selectedVenue && (
        <AnalyticsStatsCards
          data={analyticsData}
          isLoading={analyticsLoading}
        />
      )}

      {/* 圖表標籤 */}
      {selectedVenue && (
        <Tabs defaultValue="availability" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="availability">
              <TrendingUp className="mr-2 h-4 w-4" />
              可用性
            </TabsTrigger>
            <TabsTrigger value="success-rate">
              <BarChart3 className="mr-2 h-4 w-4" />
              成功率
            </TabsTrigger>
            <TabsTrigger value="performance">
              <Clock className="mr-2 h-4 w-4" />
              性能
            </TabsTrigger>
          </TabsList>

          {/* 可用性圖表 */}
          <TabsContent value="availability" className="space-y-4">
            <DeviceAvailabilityChart
              data={analyticsData?.availability || []}
              isLoading={analyticsLoading}
            />
          </TabsContent>

          {/* 成功率圖表 */}
          <TabsContent value="success-rate" className="space-y-4">
            <CommandSuccessRateChart
              data={analyticsData?.commandStats || {}}
              isLoading={analyticsLoading}
            />
          </TabsContent>

          {/* 性能數據 */}
          <TabsContent value="performance" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>命令執行性能</CardTitle>
                <CardDescription>
                  平均執行時間與分佈
                </CardDescription>
              </CardHeader>
              <CardContent>
                {analyticsData?.performanceMetrics ? (
                  <div className="grid gap-4 md:grid-cols-4">
                    {[
                      {
                        label: '平均耗時',
                        value: `${analyticsData.performanceMetrics.avgDuration}ms`,
                      },
                      {
                        label: '最小耗時',
                        value: `${analyticsData.performanceMetrics.minDuration}ms`,
                      },
                      {
                        label: '最大耗時',
                        value: `${analyticsData.performanceMetrics.maxDuration}ms`,
                      },
                      {
                        label: 'P95 耗時',
                        value: `${analyticsData.performanceMetrics.p95Duration}ms`,
                      },
                    ].map((metric, i) => (
                      <Card key={i}>
                        <CardContent className="pt-6">
                          <p className="text-2xl font-bold">
                            {metric.value}
                          </p>
                          <p className="text-xs text-gray-500 mt-2">
                            {metric.label}
                          </p>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500">暫無數據</p>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      {/* 空狀態 */}
      {!selectedVenue && (
        <Card className="text-center py-12">
          <CardContent>
            <p className="text-gray-500">
              請選擇一個場館查看分析數據
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
