import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { getD1 } from '../../../../lib/db/d1'
import {
  STATIC_MAINTENANCE_PATH_LIST,
  isValidMaintenancePath,
  normalizeMaintenancePath,
} from '../../../../lib/content/maintenanceContent'
import { isMaintenanceRowActive, listMaintenanceRows } from '../../../../lib/content/maintenanceRuntime'
import { loadMaintenanceTitlesByHref, titleForMaintenancePath } from '../../../../lib/content/maintenanceDisplay'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const NOTE_MAX = 200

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

// 站内路径或完整站内 URL 都接受，统一成路径。
function parsePath(input) {
  let raw = typeof input === 'string' ? input.trim() : ''
  if (/^https?:\/\//i.test(raw)) {
    try {
      raw = new URL(raw).pathname
    } catch {
      return ''
    }
  }
  const path = normalizeMaintenancePath(raw)
  return isValidMaintenancePath(path) ? path : ''
}

// null / '' 表示一直下架；否则必须是将来的毫秒时间戳或可解析的时间字符串。
function parseRestoreAt(input, now) {
  if (input === null || input === undefined || input === '') return { value: null }
  const value = typeof input === 'number' ? input : Date.parse(String(input))
  if (!Number.isFinite(value)) return { error: '恢复时间格式不对。' }
  if (value <= now) return { error: '恢复时间要晚于当前时间；想立即恢复请用「立即恢复」。' }
  return { value: Math.trunc(value) }
}

function parseNote(input) {
  return typeof input === 'string' ? input.trim().slice(0, NOTE_MAX) : ''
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

// action: add（新增或更新下架）/ schedule（改恢复时间）/ restore（立即恢复，删除记录）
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
  const path = parsePath(body?.path)
  if (!path) return fail('INVALID_PATH', '路径要是站内路径，如 /articles/research/topics/xxx。')

  const now = Date.now()
  try {
    if (action === 'restore') {
      await db.prepare('DELETE FROM content_maintenance WHERE path = ?').bind(path).run()
      return Response.json({ ok: true, path })
    }

    const restore = parseRestoreAt(body?.restoreAt, now)
    if (restore.error) return fail('INVALID_RESTORE_AT', restore.error)

    if (action === 'add') {
      await db.prepare(
        `INSERT INTO content_maintenance (path, note, restore_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(path) DO UPDATE SET note = excluded.note, restore_at = excluded.restore_at, updated_at = excluded.updated_at`
      ).bind(path, parseNote(body?.note), restore.value, now, now).run()
      return Response.json({ ok: true, path })
    }

    if (action === 'schedule') {
      const result = await db.prepare(
        'UPDATE content_maintenance SET restore_at = ?, updated_at = ? WHERE path = ?'
      ).bind(restore.value, now, path).run()
      if (!result?.meta?.changes) return fail('NOT_FOUND', '没有这条下架记录。', 404)
      return Response.json({ ok: true, path })
    }

    return fail('INVALID_ACTION', 'action 只能是 add、schedule、restore。')
  } catch (err) {
    if (isMissingTable(err)) {
      return fail('TABLE_MISSING', '表 content_maintenance 未建，请先执行迁移 0148。', 503)
    }
    throw err
  }
}
