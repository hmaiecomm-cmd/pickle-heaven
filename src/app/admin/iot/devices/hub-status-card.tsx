/**
 * Hub 狀態卡片組件
 *
 * 顯示 Hub 連接狀態和信息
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
import { Wifi, WifiOff, AlertCircle } from 'lucide-react'

interface HubStatusCardProps {
  hubData: {
    courtName: string
    status: 'ONLINE' | 'OFFLINE' | 'DEGRADED'
    lastSeen?: Date
    address?: string
    port?: number
  }
  venueId: string
}

export default function HubStatusCard({
  hubData,
}: HubStatusCardProps) {
  const statusConfig = {
    ONLINE: {
      icon: Wifi,
      color: 'text-green-600',
      bg: 'bg-green-50',
      border: 'border-green-200',
      label: '在線',
      description: 'Hub 連接正常',
    },
    OFFLINE: {
      icon: WifiOff,
      color: 'text-red-600',
      bg: 'bg-red-50',
      border: 'border-red-200',
      label: '離線',
      description: '未偵測到心跳',
    },
    DEGRADED: {
      icon: AlertCircle,
      color: 'text-yellow-600',
      bg: 'bg-yellow-50',
      border: 'border-yellow-200',
      label: '降級',
      description: '連接不穩定',
    },
  }

  const config = statusConfig[hubData.status]
  const Icon = config.icon

  return (
    <Card className={`border-l-4 ${config.border}`}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-sm font-medium">
              {hubData.courtName}
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              {config.description}
            </CardDescription>
          </div>
          <Badge className={`${config.bg} ${config.color} border-0`}>
            <Icon className="h-3 w-3 mr-1" />
            {config.label}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-2 text-xs">
        {hubData.address && (
          <p>
            <span className="text-gray-600">地址:</span>
            <span className="font-mono ml-2">
              {hubData.address}:{hubData.port || 2000}
            </span>
          </p>
        )}
        {hubData.lastSeen && (
          <p>
            <span className="text-gray-600">最後看到:</span>
            <span className="ml-2">
              {new Date(hubData.lastSeen).toLocaleString('zh-TW')}
            </span>
          </p>
        )}
      </CardContent>
    </Card>
  )
}
