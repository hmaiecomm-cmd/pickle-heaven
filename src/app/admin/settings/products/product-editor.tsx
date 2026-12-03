'use client'

import * as React from 'react'
import { Plus, Search, Trash2, Upload } from 'lucide-react'
import type { ProductCategory } from '@prisma/client'
import { Pill } from '@/components/admin/page-bits'
import { useToast } from '@/components/ui/toast'

interface Product {
  id: string
  code: string
  name: string
  sku?: string
  price: number
  msrp?: number
  status: string
  visible: boolean
  categoryId: string
  images: Array<{ id: string; url: string; isCover: boolean }>
  inventory?: { currentQuantity: number; availableQuantity: number }
  description?: string
  createdAt: string
}

export function ProductEditor({ categories }: { categories: ProductCategory[] }) {
  const { toast } = useToast()
  const [products, setProducts] = React.useState<Product[]>([])
  const [selectedProductId, setSelectedProductId] = React.useState<string | null>(null)
  const [searchText, setSearchText] = React.useState('')
  const [selectedCategory, setSelectedCategory] = React.useState<string>('')
  const [selectedStatus, setSelectedStatus] = React.useState<string>('')
  const [loading, setLoading] = React.useState(true)
  const [editing, setEditing] = React.useState(false)
  const [formData, setFormData] = React.useState<Partial<Product>>({})

  const statusMap = { INACTIVE: ['草稿', 'gray'], ACTIVE: ['已上架', 'green'], LOW_STOCK: ['庫存不足', 'yellow'], SOLD_OUT: ['已售完', 'gray'] } as const

  React.useEffect(() => {
    const loadProducts = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams({
          q: searchText,
          categoryId: selectedCategory,
          status: selectedStatus,
        })
        const res = await fetch(`/api/admin/products?${params}`)
        const result = await res.json()
        setProducts(result.data || [])
      } catch (err) {
        toast?.('加載商品失敗', 'error')
      } finally {
        setLoading(false)
      }
    }
    loadProducts()
  }, [searchText, selectedCategory, selectedStatus, toast])

  React.useEffect(() => {
    if (selectedProductId) {
      const product = products.find((p) => p.id === selectedProductId)
      if (product) {
        setFormData(product)
        setEditing(false)
      }
    }
  }, [selectedProductId, products])

  const handleSave = async () => {
    if (!selectedProductId) return
    try {
      setLoading(true)
      const res = await fetch(`/api/admin/products?id=${selectedProductId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      })
      if (res.ok) {
        toast?.('商品已保存', 'success')
        setEditing(false)
        const params = new URLSearchParams({ q: searchText, categoryId: selectedCategory, status: selectedStatus })
        const listRes = await fetch(`/api/admin/products?${params}`)
        const result = await listRes.json()
        setProducts(result.data || [])
      }
    } catch (err) {
      toast?.('保存失敗', 'error')
    } finally {
      setLoading(false)
    }
  }

  const handlePublish = async () => {
    if (!selectedProductId) return
    try {
      await fetch(`/api/admin/products?id=${selectedProductId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'ACTIVE', visible: true }),
      })
      toast?.('商品已發布', 'success')
      setFormData({ ...formData, status: 'ACTIVE', visible: true })
    } catch (err) {
      toast?.('發布失敗', 'error')
    }
  }

  const handleDelete = async () => {
    if (!selectedProductId) return
    if (!confirm('確認刪除此商品？')) return
    try {
      await fetch(`/api/admin/products?id=${selectedProductId}`, { method: 'DELETE' })
      toast?.('商品已刪除', 'success')
      setSelectedProductId(null)
      setProducts(products.filter((p) => p.id !== selectedProductId))
    } catch (err) {
      toast?.('刪除失敗', 'error')
    }
  }

  const selectedProduct = products.find((p) => p.id === selectedProductId)
  const coverImage = selectedProduct?.images?.find((img) => img.isCover)

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
      {/* 左側：商品列表 */}
      <div className="space-y-3 lg:col-span-1">
        <div className="rounded-2xl border border-zinc-200 bg-white p-3">
          <div className="mb-3 space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden />
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="搜尋商品名稱或 SKU"
                className="h-10 w-full rounded-lg border border-zinc-300 pl-9 pr-3 text-sm"
              />
            </div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm"
            >
              <option value="">全部分類</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm"
            >
              <option value="">全部狀態</option>
              <option value="INACTIVE">草稿</option>
              <option value="ACTIVE">已上架</option>
              <option value="LOW_STOCK">庫存不足</option>
              <option value="SOLD_OUT">已售完</option>
            </select>
          </div>
          <button className="w-full rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700 flex items-center justify-center gap-2">
            <Plus className="h-4 w-4" />新增商品
          </button>
        </div>

        <div className="space-y-2 rounded-2xl border border-zinc-200 bg-white p-3 max-h-96 overflow-y-auto">
          {loading ? (
            <div className="text-xs text-zinc-500 py-4">加載中...</div>
          ) : products.length === 0 ? (
            <div className="text-xs text-zinc-500 py-4">沒有商品</div>
          ) : (
            products.map((product) => (
              <button
                key={product.id}
                onClick={() => setSelectedProductId(product.id)}
                className={`w-full rounded-lg border p-2 text-left text-xs transition-colors ${
                  selectedProductId === product.id ? 'border-brand-600 bg-brand-50' : 'border-zinc-200 hover:bg-zinc-50'
                }`}
              >
                <div className="font-medium">{product.name}</div>
                <div className="text-zinc-500">{product.sku || product.code}</div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* 中間：編輯表單 */}
      <div className="lg:col-span-2">
        {selectedProduct ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">商品編輯</h3>
              {editing && (
                <div className="flex gap-2">
                  <button
                    onClick={() => setEditing(false)}
                    className="rounded-lg border border-zinc-300 px-3 py-1 text-xs font-medium hover:bg-zinc-50"
                  >
                    取消
                  </button>
                  <button
                    onClick={handleSave}
                    className="rounded-lg bg-brand-600 px-3 py-1 text-xs font-medium text-white hover:bg-brand-700"
                  >
                    保存
                  </button>
                </div>
              )}
            </div>

            {editing ? (
              <div className="space-y-3">
                <input
                  type="text"
                  value={formData.name || ''}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="商品名稱"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
                <textarea
                  value={formData.description || ''}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="商品描述"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                  rows={3}
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    value={formData.price || ''}
                    onChange={(e) => setFormData({ ...formData, price: parseInt(e.target.value) })}
                    placeholder="售價"
                    className="rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    value={formData.msrp || ''}
                    onChange={(e) => setFormData({ ...formData, msrp: parseInt(e.target.value) })}
                    placeholder="原價"
                    className="rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  onClick={handlePublish}
                  className="w-full rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  保存並發布
                </button>
              </div>
            ) : (
              <div className="space-y-3 text-sm">
                <div>
                  <p className="text-xs text-zinc-500">商品名稱</p>
                  <p className="font-medium">{selectedProduct.name}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-xs text-zinc-500">售價</p>
                    <p className="font-medium">NT${selectedProduct.price.toLocaleString()}</p>
                  </div>
                  {selectedProduct.msrp && (
                    <div>
                      <p className="text-xs text-zinc-500">原價</p>
                      <p className="font-medium line-through text-zinc-500">NT${selectedProduct.msrp.toLocaleString()}</p>
                    </div>
                  )}
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => setEditing(true)}
                    className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium hover:bg-zinc-50"
                  >
                    編輯
                  </button>
                  <button
                    onClick={handleDelete}
                    className="rounded-lg border border-red-300 p-2 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-4">
            <h3 className="text-center font-semibold text-zinc-500">尚未選擇商品</h3>
          </div>
        )}
      </div>

      {/* 右側：前台預覽 */}
      <div className="lg:col-span-1">
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-4">
          <h3 className="font-semibold">前台預覽</h3>
          {selectedProduct ? (
            <div className="space-y-3 text-sm">
              <div className="aspect-square rounded-lg bg-zinc-100 flex items-center justify-center">
                {coverImage ? (
                  <img src={coverImage.url} alt={selectedProduct.name} className="w-full h-full object-cover rounded-lg" />
                ) : (
                  <Upload className="h-8 w-8 text-zinc-400" />
                )}
              </div>
              <div>
                <p className="font-medium">{selectedProduct.name}</p>
                <p className="text-xs text-zinc-500">NT${selectedProduct.price.toLocaleString()}</p>
              </div>
              <button className="w-full rounded-lg bg-brand-600 py-2 text-sm font-semibold text-white hover:bg-brand-700">
                加入購物車
              </button>
            </div>
          ) : (
            <p className="text-center text-sm text-zinc-500 py-8">請選擇商品</p>
          )}
        </div>
      </div>
    </div>
  )
}
