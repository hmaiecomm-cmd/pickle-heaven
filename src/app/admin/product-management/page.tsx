import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

export const metadata: Metadata = {
  title: '商品與商城管理',
}

export const dynamic = 'force-dynamic'

export default function ProductManagementPage() {
  // 舊網址保留相容性，但商品管理只維護訂單紀錄中的單一版本 A 入口。
  redirect('/admin/bookings?tab=product-management')
}
