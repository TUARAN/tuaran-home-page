// 维护下架的运行时状态：读 D1 表 content_maintenance，过了 restore_at 的条目自动视为已上架。
// D1 不可用或表未建时回退静态清单，避免已下架内容意外露出。
import { getD1 } from '../db/d1'
import { readThroughEdgeCache } from '../db/edgeCache.mjs'
import {
  STATIC_MAINTENANCE_MATCHER,
  createMaintenanceMatcher,
  isMaintenanceRowActive,
} from './maintenanceContent'

const CACHE_KEY = 'content-maintenance:v1'
const CACHE_TTL_SECONDS = 30

export { isMaintenanceRowActive }

export async function listMaintenanceRows(db) {
  const { results } = await db
    .prepare('SELECT path, note, restore_at, created_at, updated_at FROM content_maintenance ORDER BY created_at DESC, path ASC')
    .all()
  return results || []
}

// 缓存的是全部行，过期判定在读取时按当前时间做，所以定时上架不受缓存影响。
async function readCachedRows() {
  let db
  try {
    db = getD1()
  } catch {
    return null
  }
  if (!db) return null
  try {
    return await readThroughEdgeCache(CACHE_KEY, CACHE_TTL_SECONDS, async () => {
      const rows = await listMaintenanceRows(db)
      return rows.map((row) => ({ path: row.path, restore_at: row.restore_at }))
    })
  } catch {
    return null
  }
}

export async function readMaintenanceMatcher(now = Date.now()) {
  const rows = await readCachedRows()
  if (!rows) return STATIC_MAINTENANCE_MATCHER
  return createMaintenanceMatcher(rows.filter((row) => isMaintenanceRowActive(row, now)).map((row) => row.path))
}

export async function isMaintenanceResearchActive(category, slug) {
  return (await readMaintenanceMatcher()).isResearch(category, slug)
}

export async function isMaintenancePathActive(path) {
  return (await readMaintenanceMatcher()).isHref(path)
}
