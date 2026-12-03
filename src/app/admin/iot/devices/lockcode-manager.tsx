/**
 * 密碼管理組件
 *
 * 核發、查詢和管理臨時門禁密碼
 */

'use client'

import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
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
import { AlertCircle, Copy, Eye, EyeOff, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

interface LockCode {
  id: string
  courtName: string
  guestName?: string
  expiresAt: string
  createdAt: string
}

interface LockCodeManagerProps {
  venueId: string
}

export default function LockCodeManager({
  venueId,
}: LockCodeManagerProps) {
  const [showForm, setShowForm] = useState(false)
  const [guestName, setGuestName] = useState('')
  const [guestPhone, setGuestPhone] = useState('')
  const [courtName, setCourtName] = useState('')
  const [visiblePasswords, setVisiblePasswords] = useState<
    Record<string, boolean>
  >({})

  // 核發密碼
  const issueMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await fetch('/api/iot/broker/lockcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          venueId,
          ...data,
        }),
      })
      if (!res.ok) throw new Error('Failed to issue lock code')
      return res.json()
    },
    onSuccess: (data) => {
      toast.success('密碼已核發', {
        description: `密碼: ${data.password}`,
        action: {
          label: '複製',
          onClick: () => {
            navigator.clipboard.writeText(data.password)
            toast.success('已複製到剪貼板')
          },
        },
      })
      setShowForm(false)
      setGuestName('')
      setGuestPhone('')
      setCourtName('')
      refetch()
    },
    onError: (error) => {
      toast.error('核發失敗', {
        description:
          error instanceof Error ? error.message : 'Unknown error',
      })
    },
  })

  // 查詢活躍密碼
  const { data: lockCodes, refetch, isLoading } = useQuery({
    queryKey: ['lockCodes', venueId],
    queryFn: async () => {
      const res = await fetch(
        `/api/iot/broker/lockcode?venueId=${venueId}`
      )
      if (!res.ok) throw new Error('Failed to fetch lock codes')
      return res.json()
    },
    refetchInterval: 30000, // 每 30 秒更新一次
  })

  const handleIssue = async () => {
    if (!courtName) {
      toast.warning('請選擇球場')
      return
    }

    await issueMutation.mutateAsync({
      courtName,
      guestName: guestName || undefined,
      guestPhone: guestPhone || undefined,
      validityDays: 30,
    })
  }

  const togglePasswordVisibility = (lockCodeId: string) => {
    setVisiblePasswords(prev => ({
      ...prev,
      [lockCodeId]: !prev[lockCodeId],
    }))
  }

  const copyPassword = (password: string) => {
    navigator.clipboard.writeText(password)
    toast.success('已複製到剪貼板')
  }

  const getExpiryStatus = (expiresAt: string) => {
    const now = new Date()
    const expiry = new Date(expiresAt)
    const daysLeft = Math.ceil(
      (expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
    )

    if (daysLeft <= 0) return { label: '已過期', color: 'destructive' }
    if (daysLeft <= 3) return { label: `${daysLeft} 天`, color: 'secondary' }
    return { label: `${daysLeft} 天`, color: 'outline' }
  }

  return (
    <div className="space-y-4">
      {/* 核發表單 */}
      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>核發新密碼</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium">
                球場
              </label>
              <Input
                placeholder="輸入球場名稱"
                value={courtName}
                onChange={e => setCourtName(e.target.value)}
                className="mt-1"
              />
            </div>

            <div>
              <label className="text-sm font-medium">
                訪客名稱（可選）
              </label>
              <Input
                placeholder="e.g. John Doe"
                value={guestName}
                onChange={e => setGuestName(e.target.value)}
                className="mt-1"
              />
            </div>

            <div>
              <label className="text-sm font-medium">
                聯絡電話（可選）
              </label>
              <Input
                placeholder="e.g. 09xxxxxxxx"
                value={guestPhone}
                onChange={e => setGuestPhone(e.target.value)}
                className="mt-1"
              />
            </div>

            <div className="flex gap-3">
              <Button
                onClick={handleIssue}
                disabled={issueMutation.isPending || !courtName}
              >
                {issueMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                核發密碼
              </Button>
              <Button
                variant="outline"
                onClick={() => setShowForm(false)}
              >
                取消
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 核發按鈕 */}
      {!showForm && (
        <Button onClick={() => setShowForm(true)}>
          + 核發新密碼
        </Button>
      )}

      {/* 活躍密碼列表 */}
      <Card>
        <CardHeader>
          <CardTitle>活躍密碼</CardTitle>
          <CardDescription>
            {lockCodes?.count || 0} 組活躍臨時密碼
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : lockCodes?.activeCodes?.length === 0 ? (
            <p className="text-center text-gray-500 py-8">
              目前沒有活躍的密碼
            </p>
          ) : (
            <div className="space-y-3">
              {lockCodes?.activeCodes?.map((code: LockCode) => {
                const expiryStatus = getExpiryStatus(code.expiresAt)
                return (
                  <div
                    key={code.id}
                    className="border rounded-lg p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <p className="font-medium text-sm">
                          {code.courtName}
                        </p>
                        {code.guestName && (
                          <p className="text-xs text-gray-600">
                            訪客: {code.guestName}
                          </p>
                        )}
                      </div>
                      <Badge
                        variant={
                          expiryStatus.color as
                            | 'default'
                            | 'secondary'
                            | 'destructive'
                            | 'outline'
                        }
                      >
                        {expiryStatus.label}
                      </Badge>
                    </div>

                    <p className="text-xs text-gray-500">
                      建立: {new Date(code.createdAt).toLocaleString('zh-TW')}
                    </p>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 安全提示 */}
      <Card className="bg-blue-50 border-blue-200">
        <CardContent className="pt-6 flex gap-3">
          <AlertCircle className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-blue-900">
            <p className="font-medium">安全提示</p>
            <ul className="list-disc list-inside text-xs mt-1 space-y-1">
              <li>密碼有效期為 30 天，到期自動撤銷</li>
              <li>不要與他人分享密碼</li>
              <li>需要提前撤銷時請聯絡管理員</li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
