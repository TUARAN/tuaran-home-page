import { researchPublicSummary } from '../research/researchPublicSummary.js'

// 主线「最近更新」的纳入规则。数据从已发布目录来，不在这里手写篇目。
export const HUB_RECENT_PATTERNS = {
  'ai-agents': /AI ?Agent|智能体|Agent|MCP|Claude|Codex|WorkBuddy|CodeBuddy|OpenClaw|大模型|LLM|GPT|Buddy/i,
  openclaw: /OpenClaw/i,
  'architecture-cloud': /Cloudflare|Next\.?js|React|前端|D1|Workers|Vercel|SolidJS|站点工程|架构/i,
  books: /出版|图书|ISBN|书号|Seedance|笔名|署名|涂智岩/i,
}

function entrySortKey(entry) {
  if (entry.sortKey) return String(entry.sortKey)
  const time = entry.time || '00:00:00'
  return `${entry.date || ''}T${time}`
}

function hubRecentHaystack(entry) {
  const tags = Array.isArray(entry.tags) ? entry.tags.join(' ') : String(entry.tags || '')
  return `${entry.title || ''} ${tags}`
}

// 全文转译（content_type: archive）是外部文章，不算站长的新稿。
export function isExternalHubEntry(entry) {
  return entry?.contentType === 'archive' || /译文/.test(String(entry?.assistance || ''))
}

function matchHubEntries(slug, entries) {
  const pattern = HUB_RECENT_PATTERNS[slug]
  if (!pattern) return []
  const byHref = new Map()
  for (const entry of entries || []) {
    if (!entry || entry.encrypted) continue
    const href = String(entry.href || '')
    if (!href.startsWith('/') || href.includes('/diary') || href.includes('year-summary')) continue
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date || '')) continue
    if (!pattern.test(hubRecentHaystack(entry))) continue
    const previous = byHref.get(href)
    if (!previous || entrySortKey(entry) > entrySortKey(previous)) byHref.set(href, entry)
  }
  return [...byHref.values()]
    .sort((a, b) => entrySortKey(b).localeCompare(entrySortKey(a)) || String(a.href).localeCompare(String(b.href)))
}

function toHubItem(entry) {
  return {
    href: entry.href,
    label: entry.title,
    note: researchPublicSummary(entry),
    date: entry.date,
  }
}

// 最近更新只收站长自己的稿件。
export function selectHubRecent(slug, entries, limit = 6) {
  return matchHubEntries(slug, entries)
    .filter((entry) => !isExternalHubEntry(entry))
    .slice(0, limit)
    .map(toHubItem)
}

// 外部动态：同一主题下新收录的全文转译，单独列出并默认折叠。
export function selectHubExternal(slug, entries, limit = 6) {
  return matchHubEntries(slug, entries)
    .filter(isExternalHubEntry)
    .slice(0, limit)
    .map(toHubItem)
}

export function latestHubDate(hub, recent) {
  const dates = [...recent.map((item) => item.date), ...hub.leads.map((lead) => lead.date)]
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date || ''))
    .sort()
  return dates[dates.length - 1] || ''
}
