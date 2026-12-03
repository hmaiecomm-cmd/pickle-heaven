'use client'

import * as React from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Plus, Edit, Eye, EyeOff, Trash2 } from 'lucide-react'
import { ntd } from '@/lib/utils'
import styles from './product-management.module.css'

type Product = {
  id: string
  name: string
  sku: string
  category: string
  price: number
  published: boolean
  stock: number
  createdAt: string
  description?: string
  imageUrl?: string
}

const emptyForm = { id: '', name: '', sku: '', category: 'RACKET', description: '', imageUrl: '', price: '', published: false }

const CATEGORY_LABEL: Record<string, string> = {
  RACKET: '球拍',
  APPAREL: '服飾',
  BALLS: '球類',
  ACCESSORIES: '配件',
}

export function ProductManagementClient() {
  const [products, setProducts] = React.useState<Product[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [form, setForm] = React.useState<typeof emptyForm | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [revision, refresh] = React.useReducer((value: number) => value + 1, 0)

  // 載入商品清單
  React.useEffect(() => {
    const loadProducts = async () => {
      try {
        const response = await fetch('/api/admin/product-management')
        if (!response.ok) {
          throw new Error('載入商品清單失敗')
        }
        const data = await response.json()
        setProducts(data.data)
      } catch (err) {
        setError(err instanceof Error ? err.message : '未知錯誤')
        setProducts([])
      } finally {
        setLoading(false)
      }
    }
    loadProducts()
  }, [revision])

  async function save(method: 'POST' | 'PATCH' | 'DELETE', id: string, body?: object, closeForm = false) {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/admin/product-management' + (id ? '?id=' + encodeURIComponent(id) : ''), {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || '商品操作失敗')
      if (closeForm) setForm(null)
      refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '商品操作失敗')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className={styles.container}>
        <div className={styles.header}>
          <div>
            <h1 className={styles.title}>商品與商城管理</h1>
            <p className={styles.subtitle}>管理商品資料、價格、圖片與上架狀態</p>
          </div>
        </div>
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-muted">載入中...</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className={styles.container}>
      {/* Header */}
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>商品與商城管理</h1>
          <p className={styles.subtitle}>管理商品資料、價格、圖片與上架狀態</p>
        </div>
        <Button className={styles.addButton} disabled={busy} onClick={() => { setError(null); setForm(emptyForm) }}>
          <Plus className="h-4 w-4 mr-2" aria-hidden />
          新增商品
        </Button>
      </div>

      {error && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="py-4">
            <p className="text-red-700">❌ {error}</p>
          </CardContent>
        </Card>
      )}

      {form && (
        <Card>
          <CardHeader><CardTitle>{form.id ? '編輯商品' : '新增商品'}</CardTitle></CardHeader>
          <CardContent>
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => {
              event.preventDefault()
              void save(form.id ? 'PATCH' : 'POST', form.id, {
                ...form, name: form.name.trim(), sku: form.sku.trim(), price: Number(form.price),
                imageUrl: form.imageUrl.trim() || null,
              }, true)
            }}>
              <label className="grid gap-1">商品名稱<input required className="rounded border p-2" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
              <label className="grid gap-1">SKU<input required disabled={!!form.id} className="rounded border p-2" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} /></label>
              <label className="grid gap-1">分類<select className="rounded border p-2" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {Object.entries(CATEGORY_LABEL).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select></label>
              <label className="grid gap-1">售價（新台幣）<input required type="number" min="1" max="2147483647" step="1" className="rounded border p-2" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label>
              <label className="grid gap-1 sm:col-span-2">商品圖片公開網址<input type="url" pattern="https://.+" placeholder="https://" className="rounded border p-2" value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} /></label>
              <label className="grid gap-1 sm:col-span-2">商品描述<textarea className="rounded border p-2" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} /> 上架到商城</label>
              <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>儲存商品</Button><Button type="button" variant="secondary" disabled={busy} onClick={() => setForm(null)}>取消</Button></div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Products Table */}
      <Card>
        <CardHeader>
          <CardTitle className={styles.tableTitle}>商品清單（{products.length} 件）</CardTitle>
        </CardHeader>
        <CardContent>
          {products.length === 0 ? (
            <div className={styles.emptyState}>
              <p className="text-muted text-center py-8">尚無商品，點選「新增商品」建立商品</p>
            </div>
          ) : (
            <div className={styles.tableWrapper}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>商品名稱</th>
                    <th>SKU</th>
                    <th>分類</th>
                    <th>售價</th>
                    <th>庫存</th>
                    <th>上架狀態</th>
                    <th>建立日期</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((product) => (
                    <tr key={product.id}>
                      <td className={styles.productName}>{product.name}</td>
                      <td className={styles.sku}>{product.sku}</td>
                      <td>{CATEGORY_LABEL[product.category] || product.category}</td>
                      <td className={styles.price}>{ntd(product.price)}</td>
                      <td className={styles.stock}>{product.stock}</td>
                      <td>
                        <span
                          className={`${styles.badge} ${
                            product.published
                              ? styles.badgePublished
                              : styles.badgeUnpublished
                          }`}
                        >
                          {product.published ? '已上架' : '已下架'}
                        </span>
                      </td>
                      <td className={styles.date}>{product.createdAt}</td>
                      <td className={styles.actions}>
                        <Button
                          variant="ghost"
                          size="sm"
                          title={product.published ? '下架' : '上架'}
                          disabled={busy}
                          onClick={() => void save('PATCH', product.id, { published: !product.published })}
                        >
                          {product.published ? (
                            <EyeOff className="h-4 w-4" aria-hidden />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden />
                          )}
                        </Button>
                        <Button variant="ghost" size="sm" title="編輯" disabled={busy} onClick={() => {
                          setError(null)
                          setForm({ ...product, price: String(product.price), description: product.description ?? '', imageUrl: product.imageUrl ?? '' })
                          window.scrollTo({ top: 0, behavior: 'smooth' })
                        }}>
                          <Edit className="h-4 w-4" aria-hidden />
                        </Button>
                        <Button variant="ghost" size="sm" title="刪除" disabled={busy} onClick={() => {
                          if (window.confirm(`確定刪除「${product.name}」？`)) void save('DELETE', product.id)
                        }}>
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Info */}
      <div className={styles.info}>
        <p className={styles.infoText}>
          💡 提示：修改商品價格、名稱、描述、分類或圖片時，變更會立即反映到前台商城。
        </p>
      </div>
    </div>
  )
}
