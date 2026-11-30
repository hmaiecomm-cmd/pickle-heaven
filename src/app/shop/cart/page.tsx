import { CartClient } from "./cart-client"

export const metadata = { title: "購物車" }
export const dynamic = "force-dynamic"

export default function CartPage() {
  return (
    <main className="min-h-screen bg-white">
      <div className="mx-auto max-w-4xl px-4 py-8">
        <h1 className="text-3xl font-bold mb-8">購物車</h1>
        <CartClient />
      </div>
    </main>
  )
}
