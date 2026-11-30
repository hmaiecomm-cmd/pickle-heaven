"use client"
import Link from "next/link"

export function CheckoutClient() {
  return (
    <div className="rounded-lg border border-gray-200 p-6 text-center text-gray-600">
      <p className="mb-4">結帳功能開發中</p>
      <Link href="/shop" className="text-green-600 hover:underline">
        返回商城 →
      </Link>
    </div>
  )
}
