import { CheckoutClient } from "./checkout-client"

export const metadata = { title: "結帳" }
export const dynamic = "force-dynamic"

export default function CheckoutPage() {
  return (
    <main className="min-h-screen bg-white">
      <div className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="text-3xl font-bold mb-8">結帳</h1>
        <CheckoutClient />
      </div>
    </main>
  )
}
