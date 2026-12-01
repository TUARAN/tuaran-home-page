import { parseResearchPath } from './maintenanceContent.js'
import { RESEARCH_ENTRY_META } from '../research/catalog.js'

/** 独立页等非 content_index 路径的展示标题 */
const KNOWN_PAGE_TITLES = {
  '/products/new-message-phone': '新消息手机｜硬件平台原生消息应用',
}

/**
 * 站长后台用：解析下架路径的人类可读标题（Edge 安全）。
 * @param {string} path 已归一化的站内路径
 * @param {Map<string, string>} titlesByHref 来自 D1 content_index 的 href → title
 */
export function titleForMaintenancePath(path, titlesByHref = new Map()) {
  const href = String(path || '').trim()
  if (!href) return ''

  const fromIndex = titlesByHref.get(href)
  if (fromIndex) return fromIndex

  const parsed = parseResearchPath(href)
  if (parsed) {
    const meta = RESEARCH_ENTRY_META[`${parsed.category}/${parsed.slug}`]
    if (meta?.title) return String(meta.title)
  }

  return KNOWN_PAGE_TITLES[href] || ''
}

export async function loadMaintenanceTitlesByHref(db, paths) {
  const list = [...new Set(paths.filter(Boolean))]
  if (!list.length) return new Map()

  const chunkSize = 40
  const map = new Map()
  for (let i = 0; i < list.length; i += chunkSize) {
    const chunk = list.slice(i, i + chunkSize)
    const placeholders = chunk.map(() => '?').join(',')
    const result = await db
      .prepare(`SELECT href, title FROM content_index WHERE href IN (${placeholders})`)
      .bind(...chunk)
      .all()
    for (const row of result?.results || []) {
      const href = String(row.href || '').trim()
      const title = String(row.title || '').trim()
      if (href && title) map.set(href, title)
    }
  }
  return map
}