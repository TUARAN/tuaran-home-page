import { getOptionalRequestContext } from '@cloudflare/next-on-pages'

import { DAILY_TOP_METRIC_LABEL, shanghaiDateKey } from '../../../../../lib/interaction/dailyTop/model.js'
import { loadCombinedDailyTopDays } from '../../../../../lib/interaction/dailyTop/store.js'
import XPage from '../../../../(x)/x-workbench/XPage'
import InteractionCalendar from './InteractionCalendar'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function contentFeedBucket() {
  // next build / next dev 在 Node 里调用会抛错。线上 Edge 才有 CONTENT_FEED。
  if (globalThis.process?.release?.name === 'node') return null
  return getOptionalRequestContext()?.env?.CONTENT_FEED || null
}

const path = '/calendar'
const canonicalUrl = 'https://x.2aran.com/calendar'
const title = '大互动日历'
const intro = '选一天、选账号，看该账号前一自然日的互动前十排名。默认矿工阿三（tarsixseveneig1）。'
const description = '按 Asia/Shanghai 选择日期与智能体账号，查看互动前十排名；其他账号需先完成收录。'
const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: title,
  description,
  url: canonicalUrl,
  inLanguage: 'zh-CN',
  isPartOf: {
    '@type': 'WebPage',
    name: 'X大互动',
    url: 'https://x.2aran.com/',
  },
}

export const metadata = {
  title: { absolute: `${title}｜X大互动` },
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

export default async function BigInteractionCalendarPage() {
  const today = shanghaiDateKey()
  const days = await loadCombinedDailyTopDays(contentFeedBucket())
  return (
    <XPage active="/calendar" title={title} intro={intro} meta={<span>{DAILY_TOP_METRIC_LABEL}。</span>}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <InteractionCalendar days={days} initialToday={today} />
    </XPage>
  )
}
