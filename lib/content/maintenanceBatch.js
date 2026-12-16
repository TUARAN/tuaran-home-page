// 内容下架的批量路径解析与列表勾选。纯逻辑，Edge 与测试都能用。
import { isValidMaintenancePath, normalizeMaintenancePath } from './maintenanceContent.js'

export const MAINTENANCE_BATCH_LIMIT = 50

const INVALID_PATH_MESSAGE = '路径要是站内路径，如 /articles/research/topics/xxx。'

// 站内路径或完整 URL 都接受，统一成可比对的路径；不合法时返回空串。
export function parseMaintenancePathInput(input) {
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

// 路径框按换行、空白或逗号拆开，空段丢掉。
export function splitMaintenancePathInput(text) {
  return String(text || '').split(/[\s,，]+/).map((part) => part.trim()).filter(Boolean)
}

export function collectMaintenancePathInputs(body) {
  const inputs = []
  const push = (value) => {
    if (typeof value !== 'string') return
    inputs.push(...splitMaintenancePathInput(value))
  }
  push(body?.path)
  if (Array.isArray(body?.paths)) {
    for (const item of body.paths) push(item)
  }
  return inputs
}

// 去重后返回可登记路径。合法条数与无效条数合计超过上限时整批拒绝。
export function resolveMaintenancePaths(inputs) {
  const rejected = []
  const paths = []
  const seenPath = new Set()
  const seenReject = new Set()
  for (const input of inputs) {
    const raw = typeof input === 'string' ? input.trim() : ''
    if (!raw) continue
    const path = parseMaintenancePathInput(raw)
    if (!path) {
      if (seenReject.has(raw)) continue
      seenReject.add(raw)
      rejected.push({ input: raw.slice(0, 200), reason: INVALID_PATH_MESSAGE })
      continue
    }
    if (seenPath.has(path)) continue
    seenPath.add(path)
    paths.push(path)
  }
  if (paths.length + rejected.length > MAINTENANCE_BATCH_LIMIT) {
    return { error: 'TOO_MANY', paths: [], rejected: [] }
  }
  return { paths, rejected }
}

// null / '' 表示一直下架；否则必须是将来的毫秒时间戳或可解析的时间字符串。
export function parseMaintenanceRestoreAt(input, now) {
  if (input === null || input === undefined || input === '') return { value: null }
  const value = typeof input === 'number' ? input : Date.parse(String(input))
  if (!Number.isFinite(value)) return { error: '恢复时间格式不对。' }
  if (value <= now) return { error: '恢复时间要晚于当前时间；想立即恢复请用「立即恢复」。' }
  return { value: Math.trunc(value) }
}

export function parseMaintenanceNote(input) {
  return typeof input === 'string' ? input.trim().slice(0, 200) : ''
}

export function toggleSelectedPath(selected, path) {
  const next = new Set(selected)
  if (next.has(path)) next.delete(path)
  else next.add(path)
  return next
}

export function applyVisibleSelection(selected, visiblePaths, checked) {
  const next = new Set(selected)
  for (const path of visiblePaths) {
    if (checked) next.add(path)
    else next.delete(path)
  }
  return next
}

export function pruneSelectedPaths(selected, allowedPaths) {
  const allowed = new Set(allowedPaths)
  let changed = false
  const next = new Set()
  for (const path of selected) {
    if (allowed.has(path)) next.add(path)
    else changed = true
  }
  return changed ? next : selected
}

export function visibleSelectionState(selected, visiblePaths) {
  const visibleCount = visiblePaths.reduce((count, path) => count + (selected.has(path) ? 1 : 0), 0)
  return {
    all: visiblePaths.length > 0 && visibleCount === visiblePaths.length,
    some: visibleCount > 0 && visibleCount < visiblePaths.length,
    selectedCount: selected.size,
    visibleCount,
  }
}
