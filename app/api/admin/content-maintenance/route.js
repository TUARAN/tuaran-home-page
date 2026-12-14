import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { getD1 } from '../../../../lib/db/d1'
import { STATIC_MAINTENANCE_PATH_LIST } from '../../../../lib/content/maintenanceContent'
import {
  MAINTENANCE_BATCH_LIMIT,
  collectMaintenancePathInputs,
  parseMaintenanceNote,
  parseMaintenanceRestoreAt,
  resolveMaintenancePaths,
} from '../../../../lib/content/maintenanceBatch'
import { isMaintenanceRowActive, listMaintenanceRows } from '../../../../lib/content/maintenanceRuntime'
import { loadMaintenanceTitlesByHref, titleForMaintenancePath } from '../../../../lib/content/maintenanceDisplay'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function getDb() {
  try {
    return getD1()
  } catch {
    return null
  }
}

function fail(error, message, status = 400) {
  return Response.json({ error, message }, { status })
}

function isMissingTable(err) {
  return /no such table/i.test(String(err?.message || err))
}

function pathPlaceholders(paths) {
  return paths.map(() => '?').join(', ')
}

async function deleteMaintenancePaths(db, paths) {
  await db.prepare(
    `DELETE FROM content_maintenance WHERE path IN (${pathPlaceholders(paths)})`
  ).bind(...paths).run()
}

async function findMaintenancePaths(db, paths) {
  const result = await db.prepare(
    `SELECT path FROM content_maintenance WHERE path IN (${pathPlaceholders(paths)})`
  ).bind(...paths).all()
  return new Set((result?.results || []).map((row) => row.path))
}

async function upsertMaintenancePaths(db, paths, note, restoreAt, now) {
  await db.batch(paths.map((path) => db.prepare(
    `INSERT INTO content_maintenance (path, note, restore_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(path) DO UPDATE SET note = excluded.note, restore_at = excluded.restore_at, updated_at = excluded.updated_at`
  ).bind(path, note, restoreAt, now, now)))
}

async function scheduleMaintenancePaths(db, paths, restoreAt, now) {
  await db.batch(paths.map((path) => db.prepare(
    'UPDATE content_maintenance SET restore_at = ?, updated_at = ? WHERE path = ?'
  ).bind(restoreAt, now, path)))
}

export async function GET(req) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response

  const db = getDb()
  if (!db) return fail('DB_UNAVAILABLE', '需要 Cloudflare D1 绑定；当前按静态清单下架。', 503)

  const now = Date.now()
  try {
    const rows = await listMaintenanceRows(db)
    const paths = rows.map((row) => row.path)
    const titlesByHref = await loadMaintenanceTitlesByHref(db, paths).catch(() => new Map())
    const items = rows.map((row) => ({
      path: row.path,
      title: titleForMaintenancePath(row.path, titlesByHref),
      note: row.note || '',
      restoreAt: row.restore_at == null ? null : Number(row.restore_at),
      createdAt: Number(row.created_at) || null,
      updatedAt: Number(row.updated_at) || null,
      active: isMaintenanceRowActive(row, now),
      inStaticList: STATIC_MAINTENANCE_PATH_LIST.includes(row.path),
    }))
    return Response.json({ items, now, staticPaths: STATIC_MAINTENANCE_PATH_LIST })
  } catch (err) {
    if (isMissingTable(err)) {
      return fail('TABLE_MISSING', '表 content_maintenance 未建，请先在 Cloudflare D1 执行迁移 0148；当前按静态清单下架。', 503)
    }
    throw err
  }
}

// action: add（新增或更新下架）/ schedule（改恢复时间）/ restore（立即恢复，删除记录）。
// path 仍是单条；paths 为多条。一次最多 MAINTENANCE_BATCH_LIMIT 条。
export async function POST(req) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response

  let body = null
  try {
    body = await req.json()
  } catch {
    return fail('INVALID_JSON', '请求体不是合法 JSON。')
  }

  const db = getDb()
  if (!db) return fail('DB_UNAVAILABLE', '需要 Cloudflare D1 绑定。', 503)

  const action = String(body?.action || '')
  const resolved = resolveMaintenancePaths(collectMaintenancePathInputs(body))
  if (resolved.error === 'TOO_MANY') {
    return fail('TOO_MANY', `一次最多处理 ${MAINTENANCE_BATCH_LIMIT} 条。`)
  }
  const { paths, rejected } = resolved
  if (!paths.length) return fail('INVALID_PATH', '路径要是站内路径，如 /articles/research/topics/xxx。')

  const now = Date.now()
  try {
    if (action === 'restore') {
      await deleteMaintenancePaths(db, paths)
      return Response.json({ ok: true, path: paths[0], paths, rejected })
    }

    const restore = parseMaintenanceRestoreAt(body?.restoreAt, now)
    if (restore.error) return fail('INVALID_RESTORE_AT', restore.error)

    if (action === 'add') {
      await upsertMaintenancePaths(db, paths, parseMaintenanceNote(body?.note), restore.value, now)
      return Response.json({ ok: true, path: paths[0], paths, rejected })
    }

    if (action === 'schedule') {
      const existing = await findMaintenancePaths(db, paths)
      const present = paths.filter((path) => existing.has(path))
      const missing = paths.filter((path) => !existing.has(path))
      if (!present.length) {
        return fail('NOT_FOUND', paths.length === 1 ? '没有这条下架记录。' : '没有这些下架记录。', 404)
      }
      await scheduleMaintenancePaths(db, present, restore.value, now)
      return Response.json({ ok: true, path: present[0], paths: present, missing, rejected })
    }

    return fail('INVALID_ACTION', 'action 只能是 add、schedule、restore。')
  } catch (err) {
    if (isMissingTable(err)) {
      return fail('TABLE_MISSING', '表 content_maintenance 未建，请先执行迁移 0148。', 503)
    }
    throw err
  }
}
