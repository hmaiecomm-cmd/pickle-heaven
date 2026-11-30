import { prisma } from '@/lib/db'
import Link from 'next/link'
import { notFound } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const product = await prisma.product.findUnique({
    where: { id },
    include: { inventory: true },
  })

  if (!product || !product.published) {
    notFound()
  }

  const stock = product.inventory?.availableQuantity ?? 0

  return (
    <main className="min-h-screen bg-white">
      <div className="mx-auto max-w-4xl px-4 py-8">
        <Link href="/shop/products" className="text-blue-600 hover:underline mb-6 inline-block">
          ← 返回商品列表
        </Link>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* 圖片 */}
          <div className="aspect-square rounded-lg bg-zinc-100 flex items-center justify-center">
            {product.imageUrl ? (
              <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover rounded-lg" />
            ) : (
              <div className="text-zinc-400 text-4xl">📦</div>
            )}
          </div>

          {/* 商品資訊 */}
          <div className="space-y-6">
            <div>
              <h1 className="text-3xl font-bold mb-2">{product.name}</h1>
              <p className="text-zinc-600">{product.category}</p>
            </div>

            <div>
              <div className="text-4xl font-bold text-green-600 mb-2">NT${product.price.toLocaleString()}</div>
              <div className={`text-sm font-semibold ${stock > 0 ? 'text-green-600' : 'text-red-600'}`}>
                {stock > 0 ? `有貨（${stock} 件）` : '缺貨'}
              </div>
            </div>

            <p className="text-zinc-700 leading-relaxed whitespace-pre-line">
              {product.description}
            </p>

            <button
              disabled={stock === 0}
              className="w-full h-12 rounded-lg bg-green-600 text-white font-semibold hover:bg-green-700 disabled:opacity-50"
            >
              {stock > 0 ? '加入購物車' : '缺貨'}
            </button>

            {/* 商品詳情 */}
            <div className="border-t pt-6 space-y-4">
              <div>
                <div className="text-sm font-semibold text-zinc-600 mb-1">商品編號</div>
                <div className="font-mono text-sm">{product.sku}</div>
              </div>
              <div>
                <div className="text-sm font-semibold text-zinc-600 mb-1">商品狀態</div>
                <div>{product.published ? '已上架' : '草稿'}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
