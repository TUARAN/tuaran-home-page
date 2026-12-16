import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { getD1 } from '../../../../lib/db/d1'
import {
  normalizePatentInput,
  patentRecordToDbParams,
  rowToPatentRecord,
} from '../../../../lib/patents/patentRecords'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const HEADERS = { 'Cache-Control': 'private, no-store, max-age=0', 'X-Robots-Tag': 'noindex, nofollow, noarchive' }

function json(body, status = 200) {
  return Response.json(body, { status, headers: HEADERS })
}

function dbOrNull() {
  try {
    return getD1()
  } catch {
    return null
  }
}

async function readJson(req) {
  try {
    const value = await req.json()
    return value && typeof value === 'object' && !Array.isArray(value) ? { value } : { error: 'INVALID_JSON' }
  } catch {
    return { error: 'INVALID_JSON' }
  }
}

export async function GET(req) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  const db = dbOrNull()
  if (!db) return json({ error: 'DB_UNAVAILABLE' }, 503)

  const scope = new URL(req.url).searchParams.get('scope')
  try {
    const result = scope
      ? await db
          .prepare('SELECT * FROM patent_records WHERE scope = ? ORDER BY sort_order ASC, proposed_at DESC, code ASC')
          .bind(scope)
          .all()
      : await db
          .prepare('SELECT * FROM patent_records ORDER BY CASE scope WHEN \'mine\' THEN 0 ELSE 1 END, sort_order ASC, proposed_at DESC, code ASC')
          .all()
    return json({ items: (result?.results || []).map(rowToPatentRecord) })
  } catch {
    return json({ error: 'PATENTS_READ_FAILED' }, 500)
  }
}

export async function POST(req) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  const db = dbOrNull()
  if (!db) return json({ error: 'DB_UNAVAILABLE' }, 503)

  const parsed = await readJson(req)
  if (parsed.error) return json({ error: parsed.error }, 400)

  const normalized = normalizePatentInput(parsed.value)
  if (normalized.error) return json({ error: normalized.error }, 400)

  const id = crypto.randomUUID()
  const now = Date.now()
  const record = { id, ...normalized.value, createdAt: now, updatedAt: now }
  const params = patentRecordToDbParams(record)
  try {
    await db
      .prepare(
        `INSERT INTO patent_records
         (id, scope, code, title, level, status, department, apply_type, proposed_at, reviewed_at, granted_at,
          inventors, owner_role, source, source_path, source_url, notes, tags, sort_order, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21)`,
      )
      .bind(
        id,
        params.scope,
        params.code,
        params.title,
        params.level,
        params.status,
        params.department,
        params.apply_type,
        params.proposed_at,
        params.reviewed_at,
        params.granted_at,
        params.inventors,
        params.owner_role,
        params.source,
        params.source_path,
        params.source_url,
        params.notes,
        params.tags,
        params.sort_order,
        now,
        now,
      )
      .run()
    return json({ ok: true, item: record }, 201)
  } catch {
    return json({ error: 'PATENT_WRITE_FAILED' }, 500)
  }
}

export async function PATCH(req) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  const db = dbOrNull()
  if (!db) return json({ error: 'DB_UNAVAILABLE' }, 503)

  const parsed = await readJson(req)
  if (parsed.error) return json({ error: parsed.error }, 400)
  const id = String(parsed.value.id || '').trim()
  if (!id) return json({ error: 'ID_REQUIRED' }, 400)

  try {
    const row = await db.prepare('SELECT * FROM patent_records WHERE id = ?').bind(id).first()
    if (!row) return json({ error: 'NOT_FOUND' }, 404)
    const existing = rowToPatentRecord(row)
    const normalized = normalizePatentInput(parsed.value, { existing })
    if (normalized.error) return json({ error: normalized.error }, 400)

    const now = Date.now()
    const record = { ...existing, ...normalized.value, id, createdAt: existing.createdAt || now, updatedAt: now }
    const params = patentRecordToDbParams(record)
    await db
      .prepare(
        `UPDATE patent_records SET
           scope = ?2, code = ?3, title = ?4, level = ?5, status = ?6, department = ?7, apply_type = ?8,
           proposed_at = ?9, reviewed_at = ?10, granted_at = ?11, inventors = ?12, owner_role = ?13,
           source = ?14, source_path = ?15, source_url = ?16, notes = ?17, tags = ?18, sort_order = ?19,
           updated_at = ?20
         WHERE id = ?1`,
      )
      .bind(
        id,
        params.scope,
        params.code,
        params.title,
        params.level,
        params.status,
        params.department,
        params.apply_type,
        params.proposed_at,
        params.reviewed_at,
        params.granted_at,
        params.inventors,
        params.owner_role,
        params.source,
        params.source_path,
        params.source_url,
        params.notes,
        params.tags,
        params.sort_order,
        now,
      )
      .run()
    return json({ ok: true, item: record })
  } catch {
    return json({ error: 'PATENT_WRITE_FAILED' }, 500)
  }
}

export async function DELETE(req) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  const db = dbOrNull()
  if (!db) return json({ error: 'DB_UNAVAILABLE' }, 503)

  const id = String(new URL(req.url).searchParams.get('id') || '').trim()
  if (!id) return json({ error: 'ID_REQUIRED' }, 400)

  try {
    await db.prepare('DELETE FROM patent_records WHERE id = ?').bind(id).run()
    return json({ ok: true })
  } catch {
    return json({ error: 'PATENT_DELETE_FAILED' }, 500)
  }
}
