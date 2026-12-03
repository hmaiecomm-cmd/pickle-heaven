import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

const SECTIONS = new Set(['list', 'inbound', 'outbound', 'inventory'])

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { section } = await searchParams
  redirect(section && SECTIONS.has(section) && section !== 'list' ? `/admin/bookings?tab=products&section=${section}` : '/admin/bookings?tab=products')
}
