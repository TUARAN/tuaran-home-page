import LegacyDocsRedirect from './LegacyDocsRedirect'

export const metadata = {
  title: '大互动理论 · 实践篇',
  alternates: { canonical: 'https://x.2aran.com/theory' },
  robots: { index: false, follow: true },
}

export default function LegacyDocsPage() {
  return <LegacyDocsRedirect />
}
