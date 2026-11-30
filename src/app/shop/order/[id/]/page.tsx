import { prisma } from '@/lib/db'
import { getSessionUser } from '@/lib/session'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

export default async function OrderPage({ params }: { params: { id: string } }) {
  const user = await getSessionUser()
  if (!user) return <div className="text-center py-12">请登录</div>

  const order = await prisma.productOrder.findFirst({
    where: { id: params.id, userId: user.id },
    include: { items: { include: { product: true } } },
  })

  if (!order) {
    return (
      <main className="min-h-screen bg-white">
        <div className="mx-auto max-w-2xl px-4 py-8 text-center text-gray-600">
          <p className="mb-4">订单不存在</p>
          <Link href="/shop" className="text-green-600 hover:underline">返回商城</Link>
        </div>
      </main>
    )
  }

  const statusMap: Record<string, string> = {
    PENDING: '待付款',
    PAID: '已付款',
    PROCESSING: '处理中',
    SHIPPED: '已出货',
    DELIVERED: '已送达',
    CANCELLED: '已取消',
  }

  return (
    <main className="min-h-screen bg-white">
      <div className="mx-auto max-w-2xl px-4 py-8">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-gray-900">订单确认</h1>
          <p className="text-gray-600 mt-2">订单号: <span className="font-mono font-semibold">{order.code}</span></p>
        </div>

        <div className="space-y-6">
          <div className="bg-green-50 p-4 rounded-lg border border-green-200">
            <p className="text-sm text-gray-600">订单状态</p>
            <p className="text-lg font-semibold text-green-700">{statusMap[order.status]}</p>
          </div>

          <div className="border rounded-lg p-4">
            <h2 className="font-semibold mb-3">商品清单</h2>
            {order.items.map(item => (
              <div key={item.id} className="flex justify-between py-2 border-b text-sm">
                <span>{item.productName} × {item.quantity}</span>
                <span>NT${(item.unitPrice * item.quantity).toLocaleString()}</span>
              </div>
            ))}
            <div className="flex justify-between py-2 font-bold">
              <span>合计</span>
              <span>NT${order.total.toLocaleString()}</span>
            </div>
          </div>

          <div className="border rounded-lg p-4">
            <h2 className="font-semibold mb-3">收货信息</h2>
            <p><span className="text-gray-600">收件人:</span> {order.recipientName}</p>
            <p><span className="text-gray-600">电话:</span> {order.recipientPhone}</p>
            <p><span className="text-gray-600">地址:</span> {order.recipientAddress}</p>
          </div>

          <Link href="/shop" className="block bg-green-600 text-white py-3 rounded-lg text-center font-semibold hover:bg-green-700">
            继续购物
          </Link>
        </div>
      </div>
    </main>
  )
}
