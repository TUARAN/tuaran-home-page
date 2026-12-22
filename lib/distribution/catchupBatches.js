export const LEGACY_CATCHUP_BATCH_ID = '00000000-0000-4000-a000-000000000001'

function text(value, max) {
  return String(value ?? '').slice(0, max)
}

function line(value, max) {
  return text(String(value ?? '').replace(/\s+/g, ' ').trim(), max)
}

const ACTIVE_BATCH = `status = 'active'`

export async function getCatchupBatch(db, id) {
  const batchId = String(id || '').trim()
  if (!batchId) return null
  return db.prepare(
    'SELECT id, title, note, status, created_at, updated_at FROM distribution_catchup_batches WHERE id = ?',
  ).bind(batchId).first()
}

export async function listCatchupBatches(db) {
  const { results } = await db.prepare(
    'SELECT id, title, note, status, created_at, updated_at FROM distribution_catchup_batches ORDER BY created_at ASC, id ASC',
  ).all()
  return results || []
}

function toBatchRow(row) {
  if (!row) return null
  return {
    id: row.id,
    title: row.title,
    note: row.note || '',
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export async function createCatchupBatch(db, { title, note = '' }, now = Date.now()) {
  const name = line(title, 200)
  if (!name) throw new RangeError('CATCHUP_BATCH_TITLE_REQUIRED')
  const id = crypto.randomUUID()
  const body = text(note, 4000)
  await db.prepare(
    `INSERT INTO distribution_catchup_batches (id, title, note, status, created_at, updated_at)
     VALUES (?, ?, ?, 'active', ?, ?)`,
  ).bind(id, name, body, now, now).run()
  return toBatchRow({ id, title: name, note: body, status: 'active', created_at: now, updated_at: now })
}

export async function resolveCatchupBatchTarget(db, {
  batchId,
  batchTitle,
  note = '',
  defaultBatchId = null,
  requireTitle = false,
} = {}, now = Date.now()) {
  const explicitId = String(batchId || '').trim()
  if (explicitId) {
    const batch = await getCatchupBatch(db, explicitId)
    if (!batch) throw new RangeError('CATCHUP_BATCH_NOT_FOUND')
    if (batch.status !== 'active') throw new RangeError('CATCHUP_BATCH_NOT_ACTIVE')
    return toBatchRow(batch)
  }
  const fallbackId = String(defaultBatchId || '').trim()
  if (fallbackId && !line(batchTitle, 200)) {
    const existing = await getCatchupBatch(db, fallbackId)
    if (existing?.status === 'active') return toBatchRow(existing)
  }
  const title = line(batchTitle, 200)
  if (!title) {
    if (requireTitle) throw new RangeError('CATCHUP_BATCH_TITLE_REQUIRED')
    return createCatchupBatch(db, {
      title: `补发任务 ${new Date(now + 8 * 3600000).toISOString().slice(0, 10)}`,
      note,
    }, now)
  }
  return createCatchupBatch(db, { title, note }, now)
}

export async function listActiveCatchupBatches(db) {
  const { results } = await db.prepare(
    `SELECT id, title, note, status, created_at, updated_at FROM distribution_catchup_batches
     WHERE ${ACTIVE_BATCH} ORDER BY created_at ASC, id ASC`,
  ).all()
  return (results || []).map((row) => toBatchRow(row))
}

export async function getNextCatchupOrder(db, batchId) {
  const id = String(batchId || '').trim()
  if (!id) throw new RangeError('CATCHUP_BATCH_REQUIRED')
  const row = await db.prepare(
    'SELECT MAX(catchup_order) AS max_order FROM distribution_jobs WHERE catchup_batch_id = ? AND catchup_order IS NOT NULL',
  ).bind(id).first()
  return (Number(row?.max_order) || 0) + 1
}

export async function touchCatchupBatch(db, batchId, now = Date.now()) {
  await db.prepare('UPDATE distribution_catchup_batches SET updated_at = ? WHERE id = ?').bind(now, batchId).run()
}

export async function syncCatchupBatchCompletion(db, batchId, { complete, total }, now = Date.now()) {
  if (!batchId || !total) return
  const nextStatus = complete >= total ? 'completed' : 'active'
  await db.prepare(
    `UPDATE distribution_catchup_batches SET status = ?, updated_at = ?
     WHERE id = ? AND status != ?`,
  ).bind(nextStatus, now, batchId, nextStatus).run()
}