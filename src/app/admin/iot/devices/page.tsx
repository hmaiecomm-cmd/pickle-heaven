/**
 * 後台頁面：/admin/iot/devices
 *
 * IoT 設備管理與控制面板
 * - 設備實時狀態監控
 * - 設備控制面板
 * - 命令執行歷史
 * - 密碼管理
 */

'use client'

import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '~/components/ui/tabs'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { Button } from '~/components/ui/button'
import { Badge } from '~/components/ui/badge'
import { AlertCircle, Zap, Eye, Lock, History } from 'lucide-react'
import DeviceControlPanel from './device-control-panel'
import CommandHistoryTable from './command-history-table'
import LockCodeManager from './lockcode-manager'
import HubStatusCard from './hub-status-card'

export default function IoTDevicesPage() {
  const [selectedVenue, setSelectedVenue] = useState<string>('')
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

  // 取得 Hub 狀態
  const { data: hubStatus, isLoading: hubLoading } = useQuery({
    queryKey: ['hub-status', selectedVenue],
    queryFn: async () => {
      if (!selectedVenue) return null
      const res = await fetch(
        `/api/iot/broker/heartbeat?venueId=${selectedVenue}`
      )
      if (!res.ok) throw new Error('Failed to fetch hub status')
      return res.json()
    },
    enabled: !!selectedVenue,
    refetchInterval: 30000, // 每 30 秒更新一次
  })

  // 取得設備列表
  const { data: devices, isLoading: devicesLoading } = useQuery({
    queryKey: ['devices', selectedVenue],
    queryFn: async () => {
      if (!selectedVenue) return null
      const res = await fetch(
        `/api/admin/iot/devices?venueId=${selectedVenue}`
      )
      if (!res.ok) throw new Error('Failed to fetch devices')
      return res.json()
    },
    enabled: !!selectedVenue,
  })

  // 取得命令歷史
  const { data: commandHistory } = useQuery({
    queryKey: ['command-history', selectedVenue],
    queryFn: async () => {
      if (!selectedVenue) return null
      const res = await fetch(
        `/api/iot/broker/command/status?venueId=${selectedVenue}&limit=20`
      )
      if (!res.ok) throw new Error('Failed to fetch command history')
      return res.json()
    },
    enabled: !!selectedVenue,
    refetchInterval: 10000, // 每 10 秒更新一次
  })

  useEffect(() => {
    if (venuesData?.venues) {
      setVenues(venuesData.venues)
      if (venuesData.venues.length > 0 && !selectedVenue) {
        setSelectedVenue(venuesData.venues[0].id)
      }
    }
  }, [venuesData, selectedVenue])

  const isLoading = venuesLoading || hubLoading || devicesLoading

  return (
    <div className="space-y-6 p-6">
      {/* 頁頭 */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">IoT 設備管理</h1>
          <p className="text-gray-500">
            監控和控制所有場館的 IoT 設備
          </p>
        </div>
      </div>

      {/* 場館選擇 */}
      <Card>
        <CardHeader>
          <CardTitle>選擇場館</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2 flex-wrap">
            {venues.map(venue => (
              <Button
                key={venue.id}
                variant={selectedVenue === venue.id ? 'default' : 'outline'}
                onClick={() => setSelectedVenue(venue.id)}
              >
                {venue.name}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Hub 狀態卡片 */}
      {selectedVenue && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {hubStatus?.hubs?.map((hub: any) => (
            <HubStatusCard
              key={hub.courtName}
              hubData={hub}
              venueId={selectedVenue}
            />
          ))}
        </div>
      )}

      {/* 主要標籤頁 */}
      {selectedVenue && (
        <Tabs defaultValue="control" className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="control">
              <Zap className="mr-2 h-4 w-4" />
              控制
            </TabsTrigger>
            <TabsTrigger value="status">
              <Eye className="mr-2 h-4 w-4" />
              狀態
            </TabsTrigger>
            <TabsTrigger value="history">
              <History className="mr-2 h-4 w-4" />
              歷史
            </TabsTrigger>
            <TabsTrigger value="lockcode">
              <Lock className="mr-2 h-4 w-4" />
              密碼
            </TabsTrigger>
          </TabsList>

          {/* 控制標籤 */}
          <TabsContent value="control" className="space-y-4">
            <DeviceControlPanel
              venueId={selectedVenue}
              devices={devices?.devices || []}
              isLoading={isLoading}
            />
          </TabsContent>

          {/* 狀態標籤 */}
          <TabsContent value="status" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>設備實時狀態</CardTitle>
                <CardDescription>
                  所有連接設備的當前狀態
                </CardDescription>
              </CardHeader>
              <CardContent>
                {devices?.devices && devices.devices.length > 0 ? (
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {devices.devices.map((device: any) => (
                      <Card
                        key={device.id}
                        className="border border-gray-200"
                      >
                        <CardHeader className="pb-3">
                          <div className="flex items-center justify-between">
                            <CardTitle className="text-sm font-medium">
                              {device.name || device.equipmentCode}
                            </CardTitle>
                            <Badge
                              variant={
                                device.status === 'ON'
                                  ? 'default'
                                  : 'secondary'
                              }
                            >
                              {device.status}
                            </Badge>
                          </div>
                        </CardHeader>
                        <CardContent className="pb-3">
                          <div className="text-xs text-gray-500 space-y-1">
                            <p>
                              <span className="font-medium">編碼:</span>{' '}
                              {device.equipmentCode}
                            </p>
                            <p>
                              <span className="font-medium">更新:</span>{' '}
                              {new Date(
                                device.lastDeviceReport
                              ).toLocaleString('zh-TW')}
                            </p>
                            {device.actualState !== device.expectedState && (
                              <p className="flex items-center gap-1 text-red-600">
                                <AlertCircle className="h-3 w-3" />
                                狀態不一致
                              </p>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500">
                    沒有設備信息
                  </p>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* 歷史標籤 */}
          <TabsContent value="history" className="space-y-4">
            <CommandHistoryTable
              history={commandHistory?.commands || []}
              isLoading={isLoading}
            />
          </TabsContent>

          {/* 密碼管理標籤 */}
          <TabsContent value="lockcode" className="space-y-4">
            <LockCodeManager
              venueId={selectedVenue}
            />
          </TabsContent>
        </Tabs>
      )}

      {/* 空狀態 */}
      {!selectedVenue && (
        <Card className="text-center py-12">
          <CardContent>
            <p className="text-gray-500">
              請選擇一個場館開始
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
