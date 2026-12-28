import JsonLd from '../../components/JsonLd'
import Market from './Market'

const title = '帮我用重置 · 限时任务大厅'
const description = '提前发布开发、文档和测试任务，在空闲时间接单，按成果验收。'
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
