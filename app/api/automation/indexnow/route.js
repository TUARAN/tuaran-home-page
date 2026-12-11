import { getOptionalRequestContext } from '@cloudflare/next-on-pages'

import { safeEqual } from '../../../../lib/auth/ownerAuth'
import { normalizeIndexNowRun, readIndexNowState, recordIndexNowRun } from '../../../../lib/seo/indexNowStore'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const HEADER_SECRET = 'x-automation-alert-secret'

/**
 * IndexNow 增量通知的状态入口（Issue #891），只由 scripts/indexnow-submit.mjs 调用。
 * GET 返回每个 URL 上次提交时的 lastmod；POST 记录一次运行，并在提交成功时更新 URL 状态。
 * 抓 sitemap、核验 URL 和调用 IndexNow 都在 GitHub Actions 里完成，避免占用 Edge 子请求额度。
 * 鉴权沿用自动化告警的 Secret 回退链。
 */
function authorize(request, env) {
  const configured = [
    env.AUTOMATION_ALERT_SECRET,
    env.WEEKLY_SUMMARY_SECRET,
    env.PUBLIC_OPINION_COLLECT_SECRET,
    process.env.AUTOMATION_ALERT_SECRET,
    process.env.WEEKLY_SUMMARY_SECRET,
    process.env.PUBLIC_OPINION_COLLECT_SECRET,
  ]
    .map((value) => String(value || '').trim())
    .filter(Boolean)
  if (!configured.length) {
    return Response.json({ ok: false, error: 'AUTOMATION_ALERT_SECRET_NOT_CONFIGURED' }, { status: 503 })
  }
  const supplied = request.headers.get(HEADER_SECRET) || ''
  if (!configured.some((secret) => safeEqual(supplied, secret))) {
    return Response.json({ ok: false, error: 'UNAUTHORIZED' }, { status: 401 })
  }
  if (!env.DB) return Response.json({ ok: false, error: 'D1 binding DB is missing' }, { status: 500 })
  return null
}

export async function GET(request) {
  const env = getOptionalRequestContext()?.env || {}
  const rejected = authorize(request, env)
  if (rejected) return rejected
  try {
    return Response.json({ ok: true, state: await readIndexNowState(env.DB) })
  } catch (error) {
    return Response.json({ ok: false, error: 'INDEXNOW_STATE_READ_FAILED', detail: String(error?.message || error).slice(0, 300) }, { status: 500 })
  }
}

export async function POST(request) {
  const env = getOptionalRequestContext()?.env || {}
  const rejected = authorize(request, env)
  if (rejected) return rejected
  const normalized = normalizeIndexNowRun(await request.json().catch(() => null))
  if (normalized.error) return Response.json({ ok: false, error: normalized.error }, { status: 400 })
  try {
    await recordIndexNowRun(env.DB, normalized)
    return Response.json({ ok: true, runId: normalized.run.id, recordedUrls: normalized.submitted.length })
  } catch (error) {
    return Response.json({ ok: false, error: 'INDEXNOW_RUN_RECORD_FAILED', detail: String(error?.message || error).slice(0, 300) }, { status: 500 })
  }
}
