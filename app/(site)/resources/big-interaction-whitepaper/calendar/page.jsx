import { redirect } from 'next/navigation'

export const metadata = { alternates: { canonical: 'https://x.2aran.com/roundtable' }, robots: { index: false, follow: true } }
export const runtime = 'edge'
export default async function LegacyCalendar({ searchParams }) {
  const params = await searchParams
  const query = new URLSearchParams()
  for (const key of ['account', 'date', 'period']) if (typeof params?.[key] === 'string') query.set(key, params[key])
  redirect(`/roundtable${query.size ? `?${query}` : ''}`)
}
