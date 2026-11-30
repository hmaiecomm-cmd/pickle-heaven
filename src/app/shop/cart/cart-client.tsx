"use client"
import Link from "next/link"

export function CartClient() {
  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-gray-200 p-6 text-center text-gray-600">
        <p className="mb-4">購物車功能開發中</p>
        <Link href="/shop" className="text-green-600 hover:underline">
          返回商城 →
        </Link>
      </div>
    </div>
  )
}
