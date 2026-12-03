import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default function Page() {
  redirect('/admin/bookings?tab=products&section=inventory')
}
