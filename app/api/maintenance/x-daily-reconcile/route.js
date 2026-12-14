import { getOptionalRequestContext } from '@cloudflare/next-on-pages'

import { safeEqual } from '../../../../lib/auth/ownerAuth'
import {
  parseShanghaiDate,
  readXDailyReconciliation,
  yesterdayShanghaiDayIndex,
} from '../../../../lib/community/xDailyReconcile'
import { createXReconcileNotification } from '../../../../lib/site/siteNotifications'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const HEADER_SECRET = 'x-reconcile-secret'

// X 大互动每日对账（#915）：默认对上海时间昨天，?date=YYYY-MM-DD 可补对某一天。
export async function POST(request) {
  const env = getOptionalRequestContext()?.env || {}
  const requiredSecret = String(
    env.X_RECONCILE_SECRET
      || env.WEEKLY_SUMMARY_SECRET
      || env.PUBLIC_OPINION_COLLECT_SECRET
      || '',
  )
  if (!safeEqual(request.headers.get(HEADER_SECRET) || '', requiredSecret)) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (!env.DB) {
    return Response.json({ error: 'D1 binding DB is missing' }, { status: 500 })
  }

  const now = Date.now()
  const dateParam = new URL(request.url).searchParams.get('date')
  const dayIndex = dateParam ? parseShanghaiDate(dateParam) : yesterdayShanghaiDayIndex(now)
  if (dayIndex === null) {
    return Response.json({ error: 'invalid date, expected YYYY-MM-DD' }, { status: 400 })
  }

  try {
    const report = await readXDailyReconciliation(env.DB, { dayIndex, now })
    const notification = report.issueCount
      ? await createXReconcileNotification(env.DB, { date: report.date, summary: report.summary, createdAt: now })
      : { created: false, reason: 'no_issues' }
    return Response.json({ ok: true, generatedAt: now, ...report, notification })
  } catch (error) {
    return Response.json(
      { ok: false, error: 'X_RECONCILE_FAILED', detail: String(error?.message || error) },
      { status: 500 },
    )
  }
}
