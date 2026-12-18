import { getOptionalRequestContext } from '@cloudflare/next-on-pages'

import { loadCombinedDailyTopDays } from '../../../lib/interaction/dailyTop/store.js'
import WorkbenchClient from './WorkbenchClient'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function contentFeedBucket() {
  // next build / next dev 在 Node 里调用会抛错。线上 Edge 才有 CONTENT_FEED。
  if (globalThis.process?.release?.name === 'node') return null
  return getOptionalRequestContext()?.env?.CONTENT_FEED || null
}

export const metadata = {
  metadataBase: new URL('https://x.2aran.com'),
  title: { absolute: '大互动' },
  description: '浏览器插件执行任务，本站实时汇总动作与状态。',
  alternates: { canonical: '/' },
  robots: { index: false, follow: false },
}

export default async function XWorkbenchPage() {
  const days = await loadCombinedDailyTopDays(contentFeedBucket())
  return <WorkbenchClient roundtableDays={days} />
}
