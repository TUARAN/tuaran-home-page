import { redirect } from 'next/navigation'

export const metadata = {
  alternates: { canonical: 'https://x.2aran.com/theory#grokbot' },
  robots: { index: false, follow: true },
}
export const runtime = 'edge'

export default function GrokbotPage() {
  redirect('/theory#grokbot')
}
