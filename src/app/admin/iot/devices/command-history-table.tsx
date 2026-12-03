/**
 * 命令歷史表格組件
 *
 * 顯示最近的命令執行記錄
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
import { CheckCircle, XCircle, Clock, AlertCircle } from 'lucide-react'

interface CommandRecord {
  commandId: string
  equipmentCode: string
  channel: string
  status: 'SUCCEEDED' | 'FAILED' | 'TIMEOUT' | 'QUEUED' | 'SENT'
  duration?: number
  createdAt: string
}

interface CommandHistoryTableProps {
  history: CommandRecord[]
  isLoading: boolean
}

const StatusIcon = ({ status }: { status: string }) => {
  switch (status) {
    case 'SUCCEEDED':
      return <CheckCircle className="h-4 w-4 text-green-600" />
    case 'FAILED':
      return <XCircle className="h-4 w-4 text-red-600" />
    case 'TIMEOUT':
      return <Clock className="h-4 w-4 text-yellow-600" />
    case 'QUEUED':
    case 'SENT':
      return <AlertCircle className="h-4 w-4 text-blue-600" />
    default:
      return null
  }
}

const StatusBadge = ({ status }: { status: string }) => {
  const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
    SUCCEEDED: 'default',
    FAILED: 'destructive',
    TIMEOUT: 'secondary',
    QUEUED: 'outline',
    SENT: 'outline',
  }

  const labels: Record<string, string> = {
    SUCCEEDED: '成功',
    FAILED: '失敗',
    TIMEOUT: '超時',
    QUEUED: '待執行',
    SENT: '已發送',
  }

  return (
    <Badge variant={variants[status] || 'outline'}>
      {labels[status] || status}
    </Badge>
  )
}

export default function CommandHistoryTable({
  history,
  isLoading,
}: CommandHistoryTableProps) {
  if (isLoading) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-center py-12">
            <p className="text-gray-500">載入中...</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>命令執行歷史</CardTitle>
        <CardDescription>
          最近 20 條命令執行記錄
        </CardDescription>
      </CardHeader>
      <CardContent>
        {history.length === 0 ? (
          <p className="text-center text-gray-500 py-8">
            暫無命令記錄
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-3 px-4 font-medium">命令 ID</th>
                  <th className="text-left py-3 px-4 font-medium">設備編碼</th>
                  <th className="text-left py-3 px-4 font-medium">通道</th>
                  <th className="text-left py-3 px-4 font-medium">狀態</th>
                  <th className="text-left py-3 px-4 font-medium">耗時</th>
                  <th className="text-left py-3 px-4 font-medium">時間</th>
                </tr>
              </thead>
              <tbody>
                {history.map(record => (
                  <tr
                    key={record.commandId}
                    className="border-b hover:bg-gray-50"
                  >
                    <td className="py-3 px-4 font-mono text-xs">
                      {record.commandId.slice(0, 8)}...
                    </td>
                    <td className="py-3 px-4">{record.equipmentCode}</td>
                    <td className="py-3 px-4">{record.channel || '-'}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <StatusIcon status={record.status} />
                        <StatusBadge status={record.status} />
                      </div>
                    </td>
                    <td className="py-3 px-4 text-gray-600">
                      {record.duration !== undefined
                        ? `${record.duration}ms`
                        : '-'}
                    </td>
                    <td className="py-3 px-4 text-gray-500 text-xs">
                      {new Date(record.createdAt).toLocaleString('zh-TW')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
