import { prisma } from '@/lib/db'
import { ProductEditor } from './product-editor'

export const dynamic = 'force-dynamic'

export default async function ProductsPage() {
  const categories = await prisma.productCategory.findMany({
    orderBy: { sortOrder: 'asc' },
  })

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6">
          <h1 className="text-3xl font-bold">商品上架</h1>
          <p className="text-muted">管理平台上銷售的商品</p>
        </div>
        <ProductEditor categories={categories} />
      </div>
    </div>
  )
}
