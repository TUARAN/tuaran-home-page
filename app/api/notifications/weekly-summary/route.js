import { getOptionalRequestContext } from '@cloudflare/next-on-pages'

import { safeEqual } from '../../../../lib/auth/ownerAuth'
import { buildWeeklySummary } from '../../../../lib/admin/weeklySummary.mjs'
import { createWeeklySummaryNotification } from '../../../../lib/site/siteNotifications'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const HEADER_SECRET = 'x-weekly-summary-secret'

async function handle(request) {
  const env = getOptionalRequestContext()?.env || {}
  const requiredSecret = String(env.WEEKLY_SUMMARY_SECRET || env.PUBLIC_OPINION_COLLECT_SECRET || '')
  const suppliedSecret = request.headers.get(HEADER_SECRET) || ''
  if (!safeEqual(suppliedSecret, requiredSecret)) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (!env.DB) {
    return Response.json({ error: 'D1 binding DB is missing' }, { status: 500 })
  }

  try {
    const now = Date.now()
    const summary = await buildWeeklySummary(env.DB, now)
    const notification = await createWeeklySummaryNotification(env.DB, {
      weekKey: summary.weekKey,
      messageExcerpt: summary.messageExcerpt,
      createdAt: now,
    })
    return Response.json({
      ok: true,
      generatedAt: now,
      timezone: 'Asia/Shanghai',
      ...summary,
      notification,
    })
  } catch (error) {
    return Response.json(
      { ok: false, error: 'WEEKLY_SUMMARY_FAILED', detail: String(error?.message || error) },
      { status: 500 }
    )
  }
}

export const GET = handle
export const POST = handle
