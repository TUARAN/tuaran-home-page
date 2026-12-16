/** 专利记录字段归一化与 D1 行转换，Edge API 与测试共用。 */

export const PATENT_SCOPES = ['mine', 'reference']
export const OWNER_ROLES = ['', 'first-inventor', 'co-inventor']

const TEXT_LIMITS = {
  id: 80,
  code: 60,
  title: 300,
  level: 80,
  status: 80,
  department: 120,
  apply_type: 40,
  proposed_at: 40,
  reviewed_at: 40,
  granted_at: 40,
  source: 200,
  source_path: 500,
  source_url: 500,
  notes: 4000,
}

const MAX_LIST_ITEMS = 80
const MAX_LIST_ITEM_LENGTH = 80

function cleanText(value, limit) {
  return String(value ?? '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, limit)
}

function parseList(value) {
  if (Array.isArray(value)) return value
  if (typeof value !== 'string') return []
  const text = value.trim()
  if (!text) return []
  if (text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text)
      if (Array.isArray(parsed)) return parsed
    } catch {
      // 兼容用户直接输入以方括号开头的普通文本。
    }
  }
  return text.split(/[,，、\n]+/)
}

export function normalizeList(value, { maxItems = MAX_LIST_ITEMS, maxLength = MAX_LIST_ITEM_LENGTH } = {}) {
  const seen = new Set()
  const items = []
  for (const raw of parseList(value)) {
    const item = cleanText(raw, maxLength)
    if (!item || seen.has(item)) continue
    seen.add(item)
    items.push(item)
    if (items.length >= maxItems) break
  }
  return items
}

export function rowToPatentRecord(row) {
  if (!row) return null
  return {
    id: String(row.id || ''),
    scope: PATENT_SCOPES.includes(row.scope) ? row.scope : 'mine',
    code: String(row.code || ''),
    title: String(row.title || ''),
    level: String(row.level || ''),
    status: String(row.status || ''),
    department: String(row.department || ''),
    applyType: String(row.apply_type || ''),
    proposedAt: String(row.proposed_at || ''),
    reviewedAt: String(row.reviewed_at || ''),
    grantedAt: String(row.granted_at || ''),
    inventors: normalizeList(row.inventors),
    ownerRole: OWNER_ROLES.includes(row.owner_role) ? row.owner_role : '',
    source: String(row.source || ''),
    sourcePath: String(row.source_path || ''),
    sourceUrl: String(row.source_url || ''),
    notes: String(row.notes || ''),
    tags: normalizeList(row.tags),
    sortOrder: Number(row.sort_order) || 0,
    createdAt: Number(row.created_at) || 0,
    updatedAt: Number(row.updated_at) || 0,
  }
}

/**
 * 校验并归一化新增/编辑输入。
 * existing 存在时为 PATCH：调用方未提交的字段保留原值。
 */
export function normalizePatentInput(input, { existing = null } = {}) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {}
  const pick = (key, fallback = '') => (Object.prototype.hasOwnProperty.call(source, key) ? source[key] : existing?.[key] ?? fallback)

  const title = cleanText(pick('title'), TEXT_LIMITS.title)
  if (!title) return { error: 'TITLE_REQUIRED' }

  const scope = cleanText(pick('scope', 'mine'), 20) || 'mine'
  if (!PATENT_SCOPES.includes(scope)) return { error: 'INVALID_SCOPE' }

  const ownerRole = cleanText(pick('ownerRole', ''), 30)
  if (!OWNER_ROLES.includes(ownerRole)) return { error: 'INVALID_OWNER_ROLE' }

  const sourceUrl = cleanText(pick('sourceUrl', ''), TEXT_LIMITS.source_url)
  if (sourceUrl && !(sourceUrl.startsWith('/') || /^https?:\/\//i.test(sourceUrl))) {
    return { error: 'INVALID_SOURCE_URL' }
  }

  const sortOrderRaw = pick('sortOrder', 0)
  const sortOrderNumber = Number(sortOrderRaw)
  const sortOrder = Number.isFinite(sortOrderNumber) ? Math.max(-100000, Math.min(100000, Math.round(sortOrderNumber))) : 0

  const value = {
    scope,
    code: cleanText(pick('code'), TEXT_LIMITS.code),
    title,
    level: cleanText(pick('level'), TEXT_LIMITS.level),
    status: cleanText(pick('status'), TEXT_LIMITS.status),
    department: cleanText(pick('department'), TEXT_LIMITS.department),
    applyType: cleanText(pick('applyType'), TEXT_LIMITS.apply_type),
    proposedAt: cleanText(pick('proposedAt'), TEXT_LIMITS.proposed_at),
    reviewedAt: cleanText(pick('reviewedAt'), TEXT_LIMITS.reviewed_at),
    grantedAt: cleanText(pick('grantedAt'), TEXT_LIMITS.granted_at),
    inventors: normalizeList(pick('inventors', [])),
    ownerRole,
    source: cleanText(pick('source'), TEXT_LIMITS.source),
    sourcePath: cleanText(pick('sourcePath'), TEXT_LIMITS.source_path),
    sourceUrl,
    notes: cleanText(pick('notes'), TEXT_LIMITS.notes),
    tags: normalizeList(pick('tags', [])),
    sortOrder,
  }

  return { value }
}

export function patentRecordToDbParams(record) {
  return {
    scope: record.scope,
    code: record.code,
    title: record.title,
    level: record.level,
    status: record.status,
    department: record.department,
    apply_type: record.applyType,
    proposed_at: record.proposedAt,
    reviewed_at: record.reviewedAt,
    granted_at: record.grantedAt,
    inventors: JSON.stringify(record.inventors || []),
    owner_role: record.ownerRole || '',
    source: record.source,
    source_path: record.sourcePath,
    source_url: record.sourceUrl,
    notes: record.notes,
    tags: JSON.stringify(record.tags || []),
    sort_order: Number(record.sortOrder) || 0,
  }
}
