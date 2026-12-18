import { getOptionalRequestContext } from '@cloudflare/next-on-pages'

import { DAILY_TOP_METRIC_LABEL } from '../../../../../lib/interaction/dailyTop/model.js'
import { loadCombinedDailyTopDays } from '../../../../../lib/interaction/dailyTop/store.js'
import XPage from '../../../../(x)/x-workbench/XPage'
import RoundtableHall from './RoundtableHall'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function contentFeedBucket() {
  // next build / next dev 在 Node 里调用会抛错。线上 Edge 才有 CONTENT_FEED。
  if (globalThis.process?.release?.name === 'node') return null
  return getOptionalRequestContext()?.env?.CONTENT_FEED || null
}

const path = '/roundtable'
const canonicalUrl = 'https://x.2aran.com/roundtable'
const title = '大互动圆桌'
const intro = '一张圆桌，留下每一次回应。每天十位伙伴上桌，切换日榜、周榜和月榜回看互动。'
const description = '按账号查看日榜、周榜、月榜互动前十，回看每个时段的上桌伙伴。'
const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: title,
  description,
  url: canonicalUrl,
  inLanguage: 'zh-CN',
  isPartOf: {
    '@type': 'WebPage',
    name: '大互动',
    url: 'https://x.2aran.com/',
  },
}

export const metadata = {
  icons: { icon: '/x-brand.svg' },
  title: { absolute: `${title}｜大互动` },
  description,
  alternates: { canonical: canonicalUrl },
  openGraph: {
    type: 'website',
    title,
    description,
    url: canonicalUrl,
    locale: 'zh_CN',
  },
}

export default async function RoundtablePage() {
  const days = await loadCombinedDailyTopDays(contentFeedBucket())
  return (
    <XPage active="/roundtable" title={title} intro={intro} meta={<span>{DAILY_TOP_METRIC_LABEL}。</span>}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <RoundtableHall days={days} />
    </XPage>
  )
}
