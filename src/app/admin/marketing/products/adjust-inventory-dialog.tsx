'use client'

import * as React from 'react'
import { X } from 'lucide-react'
import { adjustInventoryAction } from './adjust-inventory-action'

interface AdjustInventoryDialogProps {
  open: boolean
  product: {
    id: string
    name: string
    inventory?: {
      currentQuantity: number
      availableQuantity: number
      reservedQuantity: number
    } | null
  }
  onClose: () => void
  onSuccess: () => void
}

export function AdjustInventoryDialog({
  open,
  product,
  onClose,
  onSuccess,
}: AdjustInventoryDialogProps) {
  const [quantity, setQuantity] = React.useState('')
  const [type, setType] = React.useState<'INBOUND' | 'OUTBOUND' | 'ADJUSTMENT'>('ADJUSTMENT')
  const [note, setNote] = React.useState('')
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState('')

  const currentQuantity = product.inventory?.currentQuantity ?? 0

  const handleAdjust = async () => {
    setError('')

    if (!quantity || isNaN(Number(quantity))) {
      setError('請輸入有效的數量')
      return
    }

    const qty = Number(quantity)
    if (qty === 0) {
      setError('調整數量不能為 0')
      return
    }

    if (qty > 0 && type === 'OUTBOUND') {
      setError('出貨應輸入負數')
      return
    }

    if (qty < 0 && type === 'INBOUND') {
      setError('進貨應輸入正數')
      return
    }

    setLoading(true)
    try {
      const result = await adjustInventoryAction(product.id, qty, type, note)
      if (result.ok) {
        setQuantity('')
        setNote('')
        setType('ADJUSTMENT')
        onSuccess()
        onClose()
      } else {
        setError(result.error || '調整失敗')
      }
    } catch (err) {
      setError('調整失敗，請稍後重試')
    } finally {
      setLoading(false)
    }
  }

  if (!open) return null

  return (
    <>
      {/* 背景遮罩 */}
      <div
        className="fixed inset-0 z-40 bg-black/50 transition-opacity"
        onClick={onClose}
      />

      {/* 對話框 */}
      <div className="fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-6 shadow-lg">
        {/* 標題 */}
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-zinc-900">調整庫存</h2>
          <button
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-lg hover:bg-zinc-100"
            aria-label="關閉"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 商品信息 */}
        <div className="mb-6 rounded-lg bg-zinc-50 p-3">
          <p className="text-sm font-medium text-zinc-900">{product.name}</p>
          <p className="text-xs text-muted mt-1">
            目前庫存：<strong className="text-zinc-900">{currentQuantity}</strong> 件
          </p>
        </div>

        {/* 表單 */}
        <div className="space-y-4">
          {/* 調整類型 */}
          <div>
            <label className="block text-sm font-medium text-zinc-900 mb-2">
              調整類型
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { value: 'INBOUND', label: '進貨' },
                { value: 'OUTBOUND', label: '出貨' },
                { value: 'ADJUSTMENT', label: '調整' },
              ].map((option) => (
                <button
                  key={option.value}
                  onClick={() => setType(option.value as typeof type)}
                  className={`rounded-lg py-2 text-sm font-medium transition-colors ${
                    type === option.value
                      ? 'bg-blue-600 text-white'
                      : 'border border-zinc-300 text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {/* 調整數量 */}
          <div>
            <label htmlFor="quantity" className="block text-sm font-medium text-zinc-900 mb-2">
              調整數量
              <span className="text-xs text-muted ml-2">
                (
                {type === 'INBOUND'
                  ? '輸入正數'
                  : type === 'OUTBOUND'
                    ? '輸入負數'
                    : '輸入正或負數'}
                )
              </span>
            </label>
            <input
              id="quantity"
              type="number"
              value={quantity}
              onChange={(e) => {
                setQuantity(e.target.value)
                setError('')
              }}
              placeholder="0"
              className="h-10 w-full rounded-lg border border-zinc-300 px-3 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          {/* 新庫存預覽 */}
          {quantity && !isNaN(Number(quantity)) && (
            <div className="rounded-lg bg-blue-50 p-3">
              <p className="text-xs text-muted">調整後庫存</p>
              <p className="text-lg font-semibold text-blue-600">
                {currentQuantity + Number(quantity)} 件
              </p>
            </div>
          )}

          {/* 備註 */}
          <div>
            <label htmlFor="note" className="block text-sm font-medium text-zinc-900 mb-2">
              備註 (選填)
            </label>
            <textarea
              id="note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例：供應商 ABC 進貨、破損需退貨"
              className="h-24 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none resize-none"
            />
          </div>

          {/* 錯誤提示 */}
          {error && (
            <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
              {error}
            </div>
          )}
        </div>

        {/* 按鈕 */}
        <div className="mt-6 flex gap-2">
          <button
            onClick={onClose}
            disabled={loading}
            className="flex-1 rounded-lg border border-zinc-300 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
          >
            取消
          </button>
          <button
            onClick={handleAdjust}
            disabled={loading || !quantity}
            className="flex-1 rounded-lg bg-blue-600 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? '處理中...' : '確認調整'}
          </button>
        </div>
      </div>
    </>
  )
}
