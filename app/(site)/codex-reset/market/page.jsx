import JsonLd from '../../components/JsonLd'
import Market from './Market'

const title = '帮我用重置 · Beta'
const description = '有开发、文档或测试需求，可以通过微信联系有空的 Codex 用户，约好交付时间和验收方式。'
const url = 'https://2aran.com/codex-reset/market'

export const metadata = {
  title,
  description,
  alternates: { canonical: '/codex-reset/market' },
  openGraph: { title, description, url, type: 'website' },
}

export default function MarketPage() {
  return (
    <>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'WebPage', name: title, description, url }} />
      <Market />
    </>
  )
}
