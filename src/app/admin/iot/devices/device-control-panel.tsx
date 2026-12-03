/**
 * 設備控制面板組件
 *
 * 提供直觀的設備控制界面
 * - 通道開關
 * - 實時反饋
 * - 命令日誌
 */

'use client'

import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/components/ui/card'
import { Button } from '~/components/ui/button'
import { Badge } from '~/components/ui/badge'
import { AlertCircle, CheckCircle, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

interface Device {
  id: string
  equipmentCode: string
  name?: string
  status: 'ON' | 'OFF'
  courtName: string
}

interface DeviceControlPanelProps {
  venueId: string
  devices: Device[]
  isLoading: boolean
}

export default function DeviceControlPanel({
  venueId,
  devices,
  isLoading,
}: DeviceControlPanelProps) {
  const [selectedDevice, setSelectedDevice] = useState<string | null>(null)
  const [channelStates, setChannelStates] = useState<
    Record<string, Record<string, number>>
  >({})

  // 控制設備命令
  const controlMutation = useMutation({
    mutationFn: async (data: {
      equipmentCode: string
      courtName: string
      channels: Array<{ channel: string; value: number }>
    }) => {
      const res = await fetch('/api/iot/broker/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          venueId,
          courtName: data.courtName,
          equipmentCode: data.equipmentCode,
          channels: data.channels,
          timeout: 10000,
          maxRetries: 3,
        }),
      })
      if (!res.ok) throw new Error('Command failed')
      return res.json()
    },
    onSuccess: (data) => {
      toast.success('設備控制成功', {
        description: `${data.commandId}`,
      })
    },
    onError: (error) => {
      toast.error('設備控制失敗', {
        description:
          error instanceof Error ? error.message : 'Unknown error',
      })
    },
  })

  const handleToggleChannel = (
    equipmentCode: string,
    channel: string,
    value: number
  ) => {
    setChannelStates(prev => ({
      ...prev,
      [equipmentCode]: {
        ...(prev[equipmentCode] || {}),
        [channel]: value,
      },
    }))
  }

  const handleSendCommand = async (device: Device) => {
    const channels = Object.entries(
      channelStates[device.equipmentCode] || {}
    ).map(([channel, value]) => ({
      channel,
      value,
    }))

    if (channels.length === 0) {
      toast.warning('請選擇要控制的通道')
      return
    }

    await controlMutation.mutateAsync({
      equipmentCode: device.equipmentCode,
      courtName: device.courtName,
      channels,
    })
  }

  const handleResetChannels = (equipmentCode: string) => {
    setChannelStates(prev => ({
      ...prev,
      [equipmentCode]: {},
    }))
  }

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

  if (devices.length === 0) {
    return (
      <Card>
        <CardContent className="pt-6">
          <p className="text-center text-gray-500">
            沒有可用的設備
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      {/* 設備列表 */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {devices.map(device => (
          <Card
            key={device.id}
            className={`cursor-pointer transition-all ${
              selectedDevice === device.id
                ? 'ring-2 ring-blue-500'
                : ''
            }`}
            onClick={() => setSelectedDevice(device.id)}
          >
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-medium">
                  {device.name || device.equipmentCode}
                </CardTitle>
                <Badge
                  variant={
                    device.status === 'ON' ? 'default' : 'secondary'
                  }
                >
                  {device.status}
                </Badge>
              </div>
            </CardHeader>
          </Card>
        ))}
      </div>

      {/* 通道控制面板 */}
      {selectedDevice && (
        <Card>
          <CardHeader>
            <CardTitle>通道控制</CardTitle>
            <CardDescription>
              {devices.find(d => d.id === selectedDevice)?.name ||
                '選擇的設備'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* 16 個通道 */}
            <div className="grid gap-3 sm:grid-cols-4">
              {Array.from({ length: 16 }, (_, i) => {
                const device = devices.find(d => d.id === selectedDevice)
                const channel = `CH_${i}`
                const isActive =
                  channelStates[device?.equipmentCode || '']?.[channel] === 1

                return (
                  <Button
                    key={channel}
                    variant={isActive ? 'default' : 'outline'}
                    onClick={() =>
                      handleToggleChannel(
                        device?.equipmentCode || '',
                        channel,
                        isActive ? 0 : 1
                      )
                    }
                    className="h-12 font-medium"
                  >
                    {channel}
                  </Button>
                )
              })}
            </div>

            {/* 操作按鈕 */}
            <div className="flex gap-3">
              <Button
                onClick={() => {
                  const device = devices.find(d => d.id === selectedDevice)
                  if (device) handleSendCommand(device)
                }}
                disabled={
                  controlMutation.isPending ||
                  !Object.values(
                    channelStates[
                      devices.find(d => d.id === selectedDevice)
                        ?.equipmentCode || ''
                    ] || {}
                  ).some(v => v === 1)
                }
                className="flex-1"
              >
                {controlMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {controlMutation.isPending
                  ? '發送中...'
                  : '發送命令'}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  const device = devices.find(d => d.id === selectedDevice)
                  if (device) handleResetChannels(device.equipmentCode)
                }}
              >
                重置
              </Button>
            </div>

            {/* 命令狀態 */}
            {controlMutation.data && (
              <div className="rounded-lg bg-green-50 border border-green-200 p-3 flex items-start gap-3">
                <CheckCircle className="h-5 w-5 text-green-600 flex-shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-medium text-green-900">
                    命令已發送
                  </p>
                  <p className="text-green-700">
                    {controlMutation.data.commandId}
                  </p>
                  <p className="text-green-600 text-xs mt-1">
                    {controlMutation.data.status} •{' '}
                    {controlMutation.data.duration}ms
                  </p>
                </div>
              </div>
            )}

            {controlMutation.error && (
              <div className="rounded-lg bg-red-50 border border-red-200 p-3 flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-medium text-red-900">
                    命令失敗
                  </p>
                  <p className="text-red-700">
                    {controlMutation.error.message}
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
