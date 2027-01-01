import { getOptionalRequestContext } from '@cloudflare/next-on-pages'

import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { safeEqual } from '../../../../lib/auth/ownerAuth'
import { ACTIVE_ARTICLE_QUALITY_RUBRIC } from '../../../../lib/article/articleQualityRubric'
import {
  getArticleQualityScore,
  normalizeContentKey,
  upsertArticleQualityScore,
} from '../../../../lib/article/articleQualityScores'
import { getD1 } from '../../../../lib/db/d1'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function automationSecrets(env) {
  return [
    env.ARTICLE_QUALITY_SCORE_SECRET,
    env.AUTOMATION_ALERT_SECRET,
    env.RESEARCH_APPROVAL_SECRET,
    process.env.ARTICLE_QUALITY_SCORE_SECRET,
    process.env.AUTOMATION_ALERT_SECRET,
  ]
    .map((value) => String(value || '').trim())
    .filter(Boolean)
}

async function authorizeWrite(req) {
  const owner = await getOwnerOrReject(req)
  if (owner.ok) return { ok: true, via: 'owner' }

  const env = getOptionalRequestContext()?.env || {}
  const secrets = automationSecrets(env)
  if (!secrets.length) {
    return {
      ok: false,
      response: Response.json({ error: 'ARTICLE_QUALITY_SCORE_SECRET_NOT_CONFIGURED' }, { status: 503 }),
    }
  }
  const supplied = String(req.headers.get('x-article-quality-score-secret') || '').trim()
  if (supplied && secrets.some((secret) => safeEqual(supplied, secret))) {
    return { ok: true, via: 'automation' }
  }
  return owner
}

export async function GET(req) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response

  const contentKey = normalizeContentKey(new URL(req.url).searchParams.get('contentKey'))
  if (!contentKey) return Response.json({ error: 'INVALID_CONTENT_KEY' }, { status: 400 })

  let db
  try {
    db = getD1()
  } catch {
    return Response.json({ error: 'D1_UNAVAILABLE' }, { status: 503 })
  }

  try {
    const score = await getArticleQualityScore(db, contentKey)
    return Response.json({ score, rubric: ACTIVE_ARTICLE_QUALITY_RUBRIC })
  } catch (error) {
    return Response.json(
      { error: 'QUERY_FAILED', detail: String(error?.message || error) },
      { status: 500 },
    )
  }
}

export async function PUT(req) {
  const guard = await authorizeWrite(req)
  if (!guard.ok) return guard.response

  let body
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: 'INVALID_JSON' }, { status: 400 })
  }

  let db
  try {
    db = getD1()
  } catch {
    return Response.json({ error: 'D1_UNAVAILABLE' }, { status: 503 })
  }

  try {
    const result = await upsertArticleQualityScore(db, body)
    if (result.error) {
      return Response.json({ error: result.error, detail: result.detail || null }, { status: 400 })
    }
    return Response.json({ ok: true, via: guard.via, score: result.score })
  } catch (error) {
    return Response.json(
      { error: 'WRITE_FAILED', detail: String(error?.message || error) },
      { status: 500 },
    )
  }
}