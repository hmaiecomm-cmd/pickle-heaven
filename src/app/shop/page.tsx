import { Suspense } from 'react'
import { ShopClient } from './shop-client'

export const metadata = { title: '商城' }
export const dynamic = 'force-dynamic'

export default function ShopPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-green-50 to-white">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">商城</h1>
          <p className="text-gray-600">精選羽毛球裝備、服飾與配件</p>
        </div>

        <Suspense fallback={<div className="text-center py-12">載入中...</div>}>
          <ShopClient />
        </Suspense>
      </div>
    </main>
  )
}
