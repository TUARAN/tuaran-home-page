import { getOwnerOrReject } from '../../../../../lib/admin/adminAuth'
import { SHARED_NOTE_MAX_CONTENT_LENGTH } from '../../../../../lib/content/shareContent'
import { getD1 } from '../../../../../lib/db/d1'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const NOTE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function toNote(row) {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    revision: Number(row.revision || 1),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  }
}

export async function GET(req) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  let db
  try {
    db = getD1()
  } catch {
    return Response.json({ error: 'DB_UNAVAILABLE' }, { status: 503 })
  }
  try {
    const relationships = new URL(req.url).searchParams.get('collection') === 'relationships'
    const result = await db
      .prepare(
        `SELECT id, title, body, revision, created_at, updated_at
         FROM private_document_notes
         ${relationships ? "WHERE title LIKE '关系原文｜%'" : ''}
         ORDER BY updated_at DESC
         LIMIT 200`,
      )
      .all()
    return Response.json(
      { items: (result?.results || []).map(toNote) },
      { headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive' } },
    )
  } catch {
    return Response.json({ error: 'NOTES_READ_FAILED' }, { status: 500 })
  }
}

export async function POST(req) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  let db
  try {
    db = getD1()
  } catch {
    return Response.json({ error: 'DB_UNAVAILABLE' }, { status: 503 })
  }
  let payload = null
  try {
    payload = await req.json()
  } catch {
    return Response.json({ error: 'INVALID_JSON' }, { status: 400 })
  }
  const text = String(payload?.body || '')
  if (!text.trim()) return Response.json({ error: 'BODY_REQUIRED' }, { status: 400 })
  if (text.length > SHARED_NOTE_MAX_CONTENT_LENGTH) {
    return Response.json({ error: 'CONTENT_TOO_LARGE', maxLength: SHARED_NOTE_MAX_CONTENT_LENGTH }, { status: 413 })
  }
  const requestedId = String(payload?.id || '')
  if (requestedId && !NOTE_ID.test(requestedId)) {
    return Response.json({ error: 'INVALID_ID' }, { status: 400 })
  }
  const id = requestedId || crypto.randomUUID()
  const title = String(payload?.title || '').trim().slice(0, 200) || '未命名文档'
  const now = Date.now()
  try {
    await db
      .prepare(
        `INSERT INTO private_document_notes (id, title, body, revision, created_at, updated_at)
         VALUES (?1, ?2, ?3, 1, ?4, ?4)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           body = excluded.body,
           revision = private_document_notes.revision + 1,
           updated_at = excluded.updated_at`,
      )
      .bind(id, title, text, now)
      .run()
    return Response.json({ ok: true, item: { id, title, body: text, revision: 1, createdAt: now, updatedAt: now } }, { status: 201 })
  } catch {
    return Response.json({ error: 'NOTE_WRITE_FAILED' }, { status: 500 })
  }
}
