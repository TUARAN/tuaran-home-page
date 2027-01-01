import { isReservedArticleSlug } from '../../../../../lib/article/articleReservedSlugs'
import { getOwnerOrReject } from '../../../../../lib/admin/adminAuth'
import { revertDraftPreflightResponse } from '../../../../../lib/admin/adminRoutes'
import { articlePostToContentEntry } from '../../../../../lib/article/articleContentIndex.mjs'
import {
  normalizeSlug,
  normalizeTags,
  rowToArticlePost,
} from '../../../../../lib/article/articlePosts'
import {
  prepareDeleteContentEntry,
  prepareUpsertContentEntry,
} from '../../../../../lib/content/contentIndex'
import { normalizeArticleDocument } from '../../../../../lib/article/articleDocument.mjs'
import { getD1 } from '../../../../../lib/db/d1'
import { summaryFromArticle } from '../../../../../lib/site/articleSummary.js'
import { fanoutPublishedArticle, isFirstPublish } from '../../../../../lib/distribution/publishFanout'
import { workerEnv } from '../../../../../lib/pay/runtimeEnv'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function dbOrNull() { try { return getD1() } catch { return null } }

// Let the route answer preflight; middleware's 204 becomes 404 for this dynamic route on Pages.
export function OPTIONS(req) {
  return revertDraftPreflightResponse(req.headers.get('origin') || '')
}

export async function GET(req, { params }) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  const db = dbOrNull()
  if (!db) return Response.json({ error: 'DB_UNAVAILABLE' }, { status: 503 })
  const { id } = await params
  const row = await db.prepare('SELECT * FROM article_posts WHERE id = ?').bind(id).first()
  if (!row) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  return Response.json({ article: rowToArticlePost(row) })
}

export async function PUT(req, { params }) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  const db = dbOrNull()
  if (!db) return Response.json({ error: 'DB_UNAVAILABLE' }, { status: 503 })
  let body
  try { body = await req.json() } catch { return Response.json({ error: 'INVALID_JSON' }, { status: 400 }) }
  const { id } = await params
  const current = await db.prepare('SELECT * FROM article_posts WHERE id = ?').bind(id).first()
  if (!current) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  if (Number(body?.revision) !== Number(current.revision)) {
    return Response.json({ error: 'REVISION_CONFLICT', article: rowToArticlePost(current) }, { status: 409 })
  }

  const title = String(body?.title || '').trim().slice(0, 200)
  const slug = normalizeSlug(body?.slug)
  const status = body?.status === 'published' ? 'published' : 'draft'
  const document = normalizeArticleDocument(body?.content, body?.contentText)
  if (document.error) return Response.json({ error: document.error }, { status: 400 })
  const { contentText } = document
  if (status === 'published' && (!title || !slug || !contentText)) {
    return Response.json({ error: 'PUBLISH_FIELDS_REQUIRED' }, { status: 400 })
  }
  const now = Date.now()
  const publishedAt = current.published_at || (status === 'published' ? now : null)
  const nextSlug = slug || current.slug
  const summary = summaryFromArticle({ summary: body?.summary, plainText: contentText, title, max: 500 })
  if (nextSlug !== current.slug && await isReservedArticleSlug(nextSlug)) {
    return Response.json({ error: 'RESERVED_SLUG' }, { status: 409 })
  }
  if (current.published_at && nextSlug !== current.slug) return Response.json({ error: 'PUBLISHED_SLUG_IMMUTABLE' }, { status: 409 })
  const tags = normalizeTags(body?.tags)
  try {
    // revision is NOT NULL. A concurrent update aborts the entire batch, including its index writes.
    const statements = [db.prepare(
      `UPDATE article_posts SET
       slug = ?, title = ?, summary = ?, cover_url = ?, content_json = ?, content_text = ?, tags_json = ?,
       status = ?, revision = CASE WHEN revision = ? THEN revision + 1 ELSE NULL END, updated_at = ?, published_at = ?
       WHERE id = ?`
    ).bind(
      nextSlug, title, summary,
      String(body?.coverUrl || '').trim().slice(0, 1000), JSON.stringify(document.content),
      contentText, JSON.stringify(tags), status, current.revision, now, publishedAt, id
    )]

    if (current.slug !== nextSlug || status !== 'published') {
      statements.push(
        prepareDeleteContentEntry(db, `article:${current.slug}`, { source: 'manual' })
      )
    }
    if (status === 'published') {
      statements.push(
        prepareUpsertContentEntry(db, articlePostToContentEntry({
          id,
          slug: nextSlug,
          title,
          summary,
          contentText,
          tags,
          status,
          createdAt: Number(current.created_at) || now,
          updatedAt: now,
          publishedAt,
        }), { now })
      )
    }

    await db.batch(statements)
    const row = await db.prepare('SELECT * FROM article_posts WHERE id = ?').bind(id).first()
    // 首次发布后按主阵地白名单排待审核分发任务（#1171）；内部吞掉错误，不影响发布结果。
    const fanout = isFirstPublish(current, { status })
      ? await fanoutPublishedArticle(db, {
        slug: nextSlug, title, summary, tags, content: document.content,
      }, { env: workerEnv(), now })
      : null
    return Response.json({ ok: true, article: rowToArticlePost(row), ...(fanout ? { fanout } : {}) })
  } catch (error) {
    const message = String(error?.message || error)
    if (message.includes('NOT NULL constraint failed: article_posts.revision')) {
      const row = await db.prepare('SELECT * FROM article_posts WHERE id = ?').bind(id).first()
      return Response.json({ error: 'REVISION_CONFLICT', article: rowToArticlePost(row) }, { status: 409 })
    }
    if (message.includes('CONTENT_ROUTE_CONFLICT')) return Response.json({ error: 'RESERVED_SLUG' }, { status: 409 })
    const statusCode = message.includes('UNIQUE') ? 409 : 500
    return Response.json({ error: statusCode === 409 ? 'SLUG_EXISTS' : 'ARTICLE_UPDATE_FAILED', detail: message }, { status: statusCode })
  }
}

export async function DELETE(req, { params }) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  const db = dbOrNull()
  if (!db) return Response.json({ error: 'DB_UNAVAILABLE' }, { status: 503 })
  const { id } = await params
  const current = await db.prepare('SELECT slug FROM article_posts WHERE id = ?').bind(id).first()
  if (!current) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  await db.batch([
    db.prepare('DELETE FROM article_posts WHERE id = ?').bind(id),
    prepareDeleteContentEntry(db, `article:${current.slug}`, { source: 'manual' }),
  ])
  return Response.json({ ok: true })
}
