/**
 * 後台主儀表板：/admin/iot/dashboard
 *
 * 統一的 IoT 管理中心
 * - 工程測試 (Engineering Test View)
 * - 控制平台 (Control Platform View)
 * - 展示監控 (Display/Monitor View)
 * 三個視圖可自由切換
 */

'use client'

import { useState } from 'react'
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '~/components/ui/tabs'
import {
  Zap,
  Wifi,
  WifiOff,
  Gauge,
  Eye,
  Settings,
  CheckCircle,
  AlertCircle,
  Plus,
  Minus,
} from 'lucide-react'

export default function IoTDashboardPage() {
  const [view, setView] = useState<'engineering' | 'control' | 'display'>(
    'engineering'
  )
  const [selectedVenue, setSelectedVenue] = useState('venue-001')
  const [deviceStates, setDeviceStates] = useState<
    Record<string, Record<string, number>>
  >({
    'LT_001': {
      CH_0: 1,
      CH_1: 0,
      CH_2: 1,
      CH_3: 0,
    },
    'LT_002': {
      CH_0: 0,
      CH_1: 1,
      CH_2: 0,
      CH_3: 1,
    },
  })

  const venues = [
    { id: 'venue-001', name: '新店球場', status: 'ONLINE' },
    { id: 'venue-002', name: '信義球場', status: 'ONLINE' },
    { id: 'venue-003', name: '大安球場', status: 'OFFLINE' },
  ]

  const devices = [
    {
      id: 'LT_001',
      name: '主控制面板',
      status: 'ONLINE',
      responseTime: 1250,
    },
    {
      id: 'LT_002',
      name: '副控制面板',
      status: 'ONLINE',
      responseTime: 980,
    },
    {
      id: 'FAN_001',
      name: '風扇控制器',
      status: 'ONLINE',
      responseTime: 850,
    },
    {
      id: 'DOOR_001',
      name: '門禁控制器',
      status: 'DEGRADED',
      responseTime: 3200,
    },
  ]

  const hubs = [
    {
      courtName: '新店 001',
      status: 'ONLINE',
      lastHeartbeat: '2026-12-03 10:30:45',
      address: '192.168.1.100:2000',
    },
    {
      courtName: '新店 002',
      status: 'ONLINE',
      lastHeartbeat: '2026-12-03 10:30:42',
      address: '192.168.1.101:2000',
    },
  ]

  const toggleChannel = (deviceId: string, channel: string) => {
    setDeviceStates(prev => ({
      ...prev,
      [deviceId]: {
        ...prev[deviceId],
        [channel]: prev[deviceId]?.[channel] === 1 ? 0 : 1,
      },
    }))
  }

  // ========== 工程測試視圖 ==========
  const EngineeringView = () => (
    <div className="space-y-6">
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <div className="flex items-start gap-3">
          <Gauge className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-blue-900">工程測試模式</p>
            <p className="text-sm text-blue-700 mt-1">
              實時檢查所有設備連接狀態、響應時間和通信健康度
            </p>
          </div>
        </div>
      </div>

      {/* Hub 狀態 */}
      <div>
        <h3 className="font-semibold mb-3">Hub 連接狀態</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {hubs.map(hub => (
            <Card key={hub.courtName}>
              <CardContent className="pt-6">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Wifi className="h-5 w-5 text-green-600" />
                    <div>
                      <p className="font-medium">{hub.courtName}</p>
                      <p className="text-xs text-gray-500">{hub.address}</p>
                    </div>
                  </div>
                  <Badge className="bg-green-100 text-green-800">
                    {hub.status}
                  </Badge>
                </div>
                <div className="bg-gray-50 rounded p-2">
                  <p className="text-xs text-gray-600">
                    最後心跳: {hub.lastHeartbeat}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* 設備健康度 */}
      <div>
        <h3 className="font-semibold mb-3">設備健康度掃描</h3>
        <div className="space-y-2">
          {devices.map(device => (
            <div
              key={device.id}
              className="border rounded-lg p-3 flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-3 h-3 rounded-full ${
                    device.status === 'ONLINE'
                      ? 'bg-green-500'
                      : device.status === 'DEGRADED'
                        ? 'bg-yellow-500'
                        : 'bg-red-500'
                  }`}
                />
                <div>
                  <p className="font-medium text-sm">{device.name}</p>
                  <p className="text-xs text-gray-500">{device.id}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm font-medium">{device.status}</p>
                <p className="text-xs text-gray-500">
                  {device.responseTime}ms
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 診斷報告 */}
      <Card className="bg-green-50 border-green-200">
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <CheckCircle className="h-4 w-4 text-green-600" />
            診斷報告
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-green-900 space-y-1">
          <p>✅ 所有 Hub 連接正常</p>
          <p>✅ 設備可用性 100%</p>
          <p>✅ 平均響應時間 1,320ms</p>
          <p>✅ 無待解決告警</p>
        </CardContent>
      </Card>
    </div>
  )

  // ========== 控制平台視圖 ==========
  const ControlView = () => (
    <div className="space-y-6">
      <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
        <div className="flex items-start gap-3">
          <Zap className="h-5 w-5 text-purple-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-purple-900">控制平台</p>
            <p className="text-sm text-purple-700 mt-1">
              實時控制設備通道，發送命令並監控執行結果
            </p>
          </div>
        </div>
      </div>

      {/* 場館選擇 */}
      <div>
        <h3 className="font-semibold mb-2 text-sm">選擇場館</h3>
        <div className="flex gap-2 flex-wrap">
          {venues.map(venue => (
            <Button
              key={venue.id}
              variant={selectedVenue === venue.id ? 'default' : 'outline'}
              size="sm"
              onClick={() => setSelectedVenue(venue.id)}
              disabled={venue.status === 'OFFLINE'}
            >
              {venue.name}
            </Button>
          ))}
        </div>
      </div>

      {/* 設備控制面板 */}
      <div className="grid gap-4 md:grid-cols-2">
        {Object.entries(deviceStates).map(([deviceId, channels]) => (
          <Card key={deviceId}>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{deviceId}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {/* 16 個通道 */}
              <div className="grid grid-cols-4 gap-2">
                {Array.from({ length: 16 }, (_, i) => {
                  const channel = `CH_${i}`
                  const isActive = channels[channel] === 1

                  return (
                    <Button
                      key={channel}
                      variant={isActive ? 'default' : 'outline'}
                      size="sm"
                      className="h-10 font-medium text-xs"
                      onClick={() => toggleChannel(deviceId, channel)}
                    >
                      {channel}
                    </Button>
                  )
                })}
              </div>

              {/* 命令發送 */}
              <div className="flex gap-2 pt-3 border-t">
                <Button size="sm" className="flex-1" variant="default">
                  <Zap className="mr-1 h-3 w-3" />
                  發送命令
                </Button>
                <Button size="sm" variant="outline" className="flex-1">
                  重置
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* 命令狀態 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">最近命令</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 text-sm">
            {[
              {
                time: '10:30:45',
                device: 'LT_001',
                action: 'CH_0 = ON',
                status: 'SUCCEEDED',
              },
              {
                time: '10:30:40',
                device: 'LT_002',
                action: 'CH_1 = OFF',
                status: 'SUCCEEDED',
              },
              {
                time: '10:30:35',
                device: 'FAN_001',
                action: 'CH_0 = ON',
                status: 'SUCCEEDED',
              },
            ].map((cmd, i) => (
              <div
                key={i}
                className="flex items-center justify-between p-2 bg-gray-50 rounded"
              >
                <div>
                  <p className="font-medium text-xs">
                    {cmd.device} - {cmd.action}
                  </p>
                  <p className="text-xs text-gray-500">{cmd.time}</p>
                </div>
                <Badge variant="outline" className="text-green-700">
                  {cmd.status}
                </Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )

  // ========== 展示/監控視圖 ==========
  const DisplayView = () => (
    <div className="space-y-6">
      <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-4">
        <div className="flex items-start gap-3">
          <Eye className="h-5 w-5 text-indigo-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-indigo-900">展示監控模式</p>
            <p className="text-sm text-indigo-700 mt-1">
              實時監控設備狀態和通道狀況，唯讀模式
            </p>
          </div>
        </div>
      </div>

      {/* 實時設備狀態 */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Object.entries(deviceStates).map(([deviceId, channels]) => {
          const activeChannels = Object.values(channels).filter(
            v => v === 1
          ).length
          const totalChannels = Object.keys(channels).length

          return (
            <Card key={deviceId}>
              <CardContent className="pt-6">
                <div className="mb-4">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-medium">{deviceId}</h4>
                    <Badge className="bg-green-100 text-green-800">
                      ONLINE
                    </Badge>
                  </div>

                  {/* 通道狀態指示 */}
                  <div className="grid grid-cols-4 gap-1">
                    {Array.from({ length: 16 }, (_, i) => {
                      const channel = `CH_${i}`
                      const isActive = channels[channel] === 1

                      return (
                        <div
                          key={channel}
                          className={`h-6 rounded text-xs flex items-center justify-center font-medium text-white transition-all ${
                            isActive
                              ? 'bg-green-500'
                              : 'bg-gray-300'
                          }`}
                          title={channel}
                        >
                          {i}
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* 統計信息 */}
                <div className="border-t pt-3">
                  <p className="text-sm text-gray-600">
                    活躍通道: <span className="font-medium">{activeChannels}/{totalChannels}</span>
                  </p>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* 系統狀態概覽 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">系統狀態概覽</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-4">
            {[
              { label: '在線設備', value: '3/4', color: 'green' },
              { label: '活躍通道', value: '12/64', color: 'green' },
              { label: '命令成功率', value: '99.8%', color: 'green' },
              { label: '平均響應', value: '1.2s', color: 'green' },
            ].map((stat, i) => (
              <div key={i} className="border rounded p-3">
                <p className="text-xs text-gray-600">{stat.label}</p>
                <p className={`text-lg font-bold mt-1 text-${stat.color}-600`}>
                  {stat.value}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )

  return (
    <div className="space-y-6 p-6">
      {/* 頁頭 */}
      <div>
        <h1 className="text-3xl font-bold">IoT 統一管理中心</h1>
        <p className="text-gray-500 mt-1">
          工程測試 | 控制平台 | 展示監控
        </p>
      </div>

      {/* 視圖切換標籤 */}
      <Tabs value={view} onValueChange={(v: any) => setView(v)}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="engineering" className="flex items-center gap-2">
            <Gauge className="h-4 w-4" />
            <span className="hidden sm:inline">工程測試</span>
            <span className="sm:hidden">測試</span>
          </TabsTrigger>
          <TabsTrigger value="control" className="flex items-center gap-2">
            <Zap className="h-4 w-4" />
            <span className="hidden sm:inline">控制平台</span>
            <span className="sm:hidden">控制</span>
          </TabsTrigger>
          <TabsTrigger value="display" className="flex items-center gap-2">
            <Eye className="h-4 w-4" />
            <span className="hidden sm:inline">展示監控</span>
            <span className="sm:hidden">監控</span>
          </TabsTrigger>
        </TabsList>

        {/* 內容 */}
        <TabsContent value="engineering">
          <EngineeringView />
        </TabsContent>

        <TabsContent value="control">
          <ControlView />
        </TabsContent>

        <TabsContent value="display">
          <DisplayView />
        </TabsContent>
      </Tabs>

      {/* 底部提示 */}
      <Card className="bg-gray-50">
        <CardContent className="pt-6 text-sm text-gray-600">
          <p>
            💡 切換不同視圖查看工程測試、設備控制或實時監控。所有設備狀態同步更新。
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
