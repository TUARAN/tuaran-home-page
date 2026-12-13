import { getOptionalRequestContext } from '@cloudflare/next-on-pages'

import { getOwnerOrReject } from '../../../../../lib/admin/adminAuth'
import { getD1 } from '../../../../../lib/db/d1'
import { RICH_PAGE_SEO } from '../../../../../lib/site/richPageSeo'
import { normalizeImport, setRichPagePaths } from '../../../../../lib/seo/searchFeedback.mjs'
import { pullSearchFeedback, readGscCredentials } from '../../../../../lib/seo/searchFeedbackSync.mjs'

setRichPagePaths(Object.values(RICH_PAGE_SEO).map((page) => page.canonical || page.url || ''))
import { applyFeedbackResult, readSearchFeedback, setTaskStatus } from '../../../../../lib/seo/searchFeedbackStore.js'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function publicConfig(env) {
  const gsc = readGscCredentials(env.GOOGLE_SEARCH_CONSOLE_CREDENTIALS)
  return {
    gsc: Boolean(gsc && !gsc.error),
    bing: Boolean(String(env.BING_WEBMASTER_API_KEY || '').trim()),
    gscAccount: gsc && !gsc.error ? gsc.clientEmail : '',
    gscSite: String(env.GOOGLE_SEARCH_CONSOLE_SITE || 'sc-domain:2aran.com').trim(),
    bingSite: String(env.BING_WEBMASTER_SITE || 'https://2aran.com/').trim(),
  }
}

function readFailure(error) {
  const detail = String(error?.message || error).slice(0, 300)
  const missingTable = /no such table/i.test(detail)
  return Response.json({
    ok: false,
    error: missingTable ? 'SEARCH_FEEDBACK_TABLE_MISSING' : 'SEARCH_FEEDBACK_FAILED',
    detail,
  }, { status: missingTable ? 503 : 500 })
}

export async function GET(request) {
  const guard = await getOwnerOrReject(request)
  if (!guard.ok) return guard.response
  const env = getOptionalRequestContext()?.env || {}
  try {
    const data = await readSearchFeedback(getD1())
    return Response.json({ ok: true, configured: publicConfig(env), ...data })
  } catch (error) {
    return readFailure(error)
  }
}

export async function POST(request) {
  const guard = await getOwnerOrReject(request)
  if (!guard.ok) return guard.response
  const env = getOptionalRequestContext()?.env || {}
  const body = await request.json().catch(() => null)
  const action = String(body?.action || 'refresh')
  const now = Date.now()

  try {
    const db = getD1()
    if (action === 'review') {
      if (!['accepted', 'dismissed'].includes(body?.status)) {
        return Response.json({ ok: false, error: 'INVALID_STATUS' }, { status: 400 })
      }
      const updated = await setTaskStatus(db, String(body?.id || ''), body.status, now)
      if (!updated.ok) return Response.json({ ok: false, error: 'TASK_NOT_PENDING' }, { status: 404 })
      return Response.json({ ok: true })
    }

    if (action === 'import') {
      const imported = normalizeImport(body, now)
      if (imported.error) return Response.json({ ok: false, error: imported.error }, { status: 400 })
      const saved = await applyFeedbackResult(db, { ...imported, status: 'ok', error: '' }, now)
      return Response.json({ ok: true, results: [saved] })
    }

    if (action !== 'refresh') return Response.json({ ok: false, error: 'INVALID_ACTION' }, { status: 400 })
    const results = await pullSearchFeedback({ env, now })
    const saved = []
    for (const result of results) saved.push(await applyFeedbackResult(db, result, now))
    return Response.json({ ok: true, results: saved })
  } catch (error) {
    return readFailure(error)
  }
}
