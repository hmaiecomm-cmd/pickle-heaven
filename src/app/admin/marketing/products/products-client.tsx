'use client'

import * as React from 'react'
import { Search, ChevronDown, Edit, Plus, Trash2, TrendingUp, TrendingDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Product, ProductInventory, InventoryTransaction } from '@prisma/client'
import { AdjustInventoryDialog } from './adjust-inventory-dialog'

type ProductWithInventory = Product & {
  inventory?: (ProductInventory & {
    transactions: InventoryTransaction[]
  }) | null
}

export function ProductsClient({
  products: initialProducts,
  canEdit,
}: {
  products: ProductWithInventory[]
  canEdit: boolean
}) {
  const [search, setSearch] = React.useState('')
  const [selectedProducts, setSelectedProducts] = React.useState<Set<string>>(new Set())
  const [view, setView] = React.useState<'list' | 'grid'>('list')
  const [expandedProduct, setExpandedProduct] = React.useState<string | null>(null)
  const [products, setProducts] = React.useState(initialProducts)
  const [adjustmentDialogOpen, setAdjustmentDialogOpen] = React.useState(false)
  const [selectedProductForAdjustment, setSelectedProductForAdjustment] = React.useState<ProductWithInventory | null>(null)

  const filtered = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase()) ||
      (p.description?.toLowerCase().includes(search.toLowerCase()) ?? false),
  )

  const toggleProduct = (id: string) => {
    const next = new Set(selectedProducts)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelectedProducts(next)
  }

  const toggleAllProducts = () => {
    if (selectedProducts.size === filtered.length) {
      setSelectedProducts(new Set())
    } else {
      setSelectedProducts(new Set(filtered.map((p) => p.id)))
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'ACTIVE':
        return 'bg-green-50 text-green-700 border-green-200'
      case 'INACTIVE':
        return 'bg-gray-50 text-gray-700 border-gray-200'
      case 'LOW_STOCK':
        return 'bg-amber-50 text-amber-700 border-amber-200'
      case 'SOLD_OUT':
        return 'bg-red-50 text-red-700 border-red-200'
      default:
        return 'bg-gray-50 text-gray-700 border-gray-200'
    }
  }

  return (
    <div className="space-y-4">
      {/* 搜索和操作栏 */}
      <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-3">
        <div className="flex gap-2">
          <div className="relative min-w-[18rem] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜尋商品名稱、SKU..."
              className="h-10 w-full rounded-lg border border-zinc-300 pl-9 pr-3 text-sm"
            />
          </div>
          {canEdit && (
            <button className="h-10 rounded-lg bg-green-600 px-4 text-sm font-semibold text-white hover:bg-green-700">
              <Plus className="inline h-4 w-4 mr-1" />
              新增商品
            </button>
          )}
        </div>

        {/* 信息栏 */}
        <div className="flex items-center justify-between text-xs text-muted">
          <span>
            共 <strong>{filtered.length}</strong> 件商品
            {selectedProducts.size > 0 && ` · 已選 ${selectedProducts.size} 件`}
          </span>
          <div className="flex gap-1">
            <button
              onClick={() => setView('list')}
              className={cn(
                'rounded px-2 py-1',
                view === 'list' ? 'bg-zinc-100 text-zinc-900' : 'hover:bg-zinc-50',
              )}
            >
              列表
            </button>
            <button
              onClick={() => setView('grid')}
              className={cn(
                'rounded px-2 py-1',
                view === 'grid' ? 'bg-zinc-100 text-zinc-900' : 'hover:bg-zinc-50',
              )}
            >
              網格
            </button>
          </div>
        </div>
      </div>

      {/* 商品列表 */}
      {view === 'list' ? (
        <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 border-b border-zinc-200">
              <tr>
                <th className="px-3 py-2 w-10">
                  <input
                    type="checkbox"
                    checked={selectedProducts.size === filtered.length && filtered.length > 0}
                    onChange={toggleAllProducts}
                    className="rounded"
                  />
                </th>
                <th className="px-3 py-2 text-left font-medium text-zinc-900">商品名稱</th>
                <th className="px-3 py-2 text-left font-medium text-zinc-900">SKU</th>
                <th className="px-3 py-2 text-right font-medium text-zinc-900">售價</th>
                <th className="px-3 py-2 text-center font-medium text-zinc-900">庫存</th>
                <th className="px-3 py-2 text-center font-medium text-zinc-900">狀態</th>
                <th className="px-3 py-2 text-center font-medium text-zinc-900">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-10 text-center text-muted">
                    沒有商品
                  </td>
                </tr>
              ) : (
                filtered.map((product) => (
                  <React.Fragment key={product.id}>
                    <tr className={cn(selectedProducts.has(product.id) && 'bg-blue-50')}>
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={selectedProducts.has(product.id)}
                          onChange={() => toggleProduct(product.id)}
                          className="rounded"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <div>
                          <p className="font-medium text-zinc-900">{product.name}</p>
                          {product.description && (
                            <p className="text-xs text-muted mt-1 line-clamp-1">
                              {product.description}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-muted">{product.sku}</td>
                      <td className="px-3 py-3 text-right font-medium">
                        NT${(product.price / 100).toFixed(2)}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <div>
                          <p className="font-medium">
                            {product.inventory?.availableQuantity ?? 0}
                          </p>
                          <p className="text-xs text-muted">
                            可用 / {product.inventory?.currentQuantity ?? 0}
                          </p>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={cn(
                            'inline-block rounded-full px-2 py-1 text-xs font-medium border',
                            getStatusColor(product.status),
                          )}
                        >
                          {product.status === 'ACTIVE'
                            ? '上架中'
                            : product.status === 'INACTIVE'
                              ? '下架'
                              : product.status === 'LOW_STOCK'
                                ? '庫存不足'
                                : '已售完'}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center space-x-1">
                        <button
                          onClick={() =>
                            setExpandedProduct(
                              expandedProduct === product.id ? null : product.id,
                            )
                          }
                          className="inline-flex h-8 w-8 items-center justify-center rounded border border-zinc-300 hover:bg-zinc-50"
                        >
                          <ChevronDown
                            className={cn(
                              'h-4 w-4 transition-transform',
                              expandedProduct === product.id && 'rotate-180',
                            )}
                          />
                        </button>
                        {canEdit && (
                          <>
                            <button className="inline-flex h-8 w-8 items-center justify-center rounded border border-zinc-300 hover:bg-blue-50 text-blue-600">
                              <Edit className="h-4 w-4" />
                            </button>
                            <button className="inline-flex h-8 w-8 items-center justify-center rounded border border-zinc-300 hover:bg-red-50 text-red-600">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>

                    {/* 展開的詳細信息 */}
                    {expandedProduct === product.id && (
                      <tr className="bg-zinc-50 border-b border-zinc-200">
                        <td colSpan={7} className="px-3 py-4">
                          <div className="grid grid-cols-2 gap-6">
                            {/* 庫存信息 */}
                            <div>
                              <h4 className="font-semibold text-zinc-900 mb-3">庫存概況</h4>
                              <div className="space-y-2 text-sm">
                                <div className="flex justify-between">
                                  <span className="text-muted">目前庫存</span>
                                  <span className="font-medium">
                                    {product.inventory?.currentQuantity ?? 0}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-muted">保留庫存</span>
                                  <span className="font-medium">
                                    {product.inventory?.reservedQuantity ?? 0}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-muted">可用庫存</span>
                                  <span className="font-medium text-green-600">
                                    {product.inventory?.availableQuantity ?? 0}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-muted">低庫存閾值</span>
                                  <span className="font-medium">{product.lowStockThreshold}</span>
                                </div>
                              </div>

                              {canEdit && (
                                <button
                                  onClick={() => {
                                    setSelectedProductForAdjustment(product)
                                    setAdjustmentDialogOpen(true)
                                  }}
                                  className="mt-4 w-full h-9 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
                                >
                                  調整庫存
                                </button>
                              )}
                            </div>

                            {/* 最近變動 */}
                            <div>
                              <h4 className="font-semibold text-zinc-900 mb-3">最近變動</h4>
                              <div className="space-y-2 text-sm max-h-48 overflow-y-auto">
                                {product.inventory?.transactions && product.inventory.transactions.length > 0 ? (
                                  product.inventory.transactions.map((tx) => (
                                    <div
                                      key={tx.id}
                                      className="flex items-center justify-between p-2 rounded bg-white"
                                    >
                                      <div className="flex items-center gap-2">
                                        {tx.quantity > 0 ? (
                                          <TrendingUp className="h-4 w-4 text-green-600" />
                                        ) : (
                                          <TrendingDown className="h-4 w-4 text-red-600" />
                                        )}
                                        <div>
                                          <p className="text-xs text-muted">{tx.type}</p>
                                          <p className="text-xs">
                                            {new Date(tx.createdAt).toLocaleDateString('zh-TW')}
                                          </p>
                                        </div>
                                      </div>
                                      <span
                                        className={cn(
                                          'font-medium',
                                          tx.quantity > 0 ? 'text-green-600' : 'text-red-600',
                                        )}
                                      >
                                        {tx.quantity > 0 ? '+' : ''}{tx.quantity}
                                      </span>
                                    </div>
                                  ))
                                ) : (
                                  <p className="text-xs text-muted py-4 text-center">無異動紀錄</p>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        /* 網格視圖 */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((product) => (
            <div
              key={product.id}
              className="rounded-lg border border-zinc-200 bg-white p-4 hover:shadow-sm transition-shadow"
            >
              {/* 圖片佔位符 */}
              <div className="aspect-square bg-zinc-100 rounded-lg mb-3 flex items-center justify-center text-muted text-sm">
                {product.imageUrl ? (
                  <img
                    src={product.imageUrl}
                    alt={product.name}
                    className="w-full h-full object-cover rounded-lg"
                  />
                ) : (
                  '無圖片'
                )}
              </div>

              <h3 className="font-semibold text-zinc-900 mb-1 line-clamp-2">{product.name}</h3>
              <p className="text-xs text-muted mb-2">{product.sku}</p>

              <div className="mb-3 space-y-1">
                <p className="text-sm font-medium">NT${(product.price / 100).toFixed(2)}</p>
                <p className="text-xs text-muted">
                  庫存：{product.inventory?.availableQuantity ?? 0}
                </p>
              </div>

              <div className="flex gap-1">
                <span
                  className={cn(
                    'flex-1 rounded text-center py-1 text-xs font-medium border',
                    getStatusColor(product.status),
                  )}
                >
                  {product.status === 'ACTIVE'
                    ? '上架'
                    : product.status === 'INACTIVE'
                      ? '下架'
                      : product.status === 'LOW_STOCK'
                        ? '不足'
                        : '售完'}
                </span>
                {canEdit && (
                  <button className="rounded border border-zinc-300 p-1 hover:bg-zinc-50">
                    <Edit className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 庫存調整對話框 */}
      {selectedProductForAdjustment && (
        <AdjustInventoryDialog
          open={adjustmentDialogOpen}
          product={selectedProductForAdjustment}
          onClose={() => {
            setAdjustmentDialogOpen(false)
            setSelectedProductForAdjustment(null)
          }}
          onSuccess={() => {
            // 刷新數據
            if (selectedProductForAdjustment.id) {
              const updatedProducts = products.map((p) =>
                p.id === selectedProductForAdjustment.id
                  ? {
                      ...p,
                      inventory: p.inventory
                        ? {
                            ...p.inventory,
                            currentQuantity:
                              (p.inventory.currentQuantity ?? 0) + 1,
                          }
                        : null,
                    }
                  : p,
              )
              setProducts(updatedProducts)
            }
          }}
        />
      )}
    </div>
  )
}
