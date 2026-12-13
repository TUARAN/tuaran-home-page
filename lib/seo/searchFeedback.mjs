// 搜索效果反馈的纯计算（Issue #900）。
// Google Search Console 与 Bing 先收成同一行结构，再按页面类型汇总、挑出异常并生成待审核任务。
// 多维页面路径由调用方注入。这里不直接引用 richPageSeo，避免 Node 测试去解析无扩展名的依赖。

export const LOW_CTR_MIN_IMPRESSIONS = 50
export const LOW_CTR_MAX_RATIO = 0.02
export const SEARCH_WINDOW_DAYS = 28
export const GSC_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly'
export const GSC_TOKEN_URL = 'https://oauth2.googleapis.com/token'

export const PAGE_TYPES = Object.freeze([
  { id: 'rich-page', label: '多维页面' },
  { id: 'article', label: '原创文章' },
  { id: 'research', label: '分析' },
  { id: 'resource', label: '资源' },
  { id: 'other', label: '其他' },
])

export const SOURCE_LABELS = Object.freeze({
  gsc: 'Google Search Console',
  bing: 'Bing',
})

// Bing GetCrawlIssues 的 Issues 是位标记。纯 301/302 只展示，不生成待审核任务。
export const BING_ISSUE_BITS = Object.freeze([
  [1, '301'],
  [2, '302'],
  [4, '4xx'],
  [8, '5xx'],
  [16, 'robots 拦截'],
  [32, '恶意软件'],
  [64, '重要 URL 被 robots 拦截'],
  [128, 'DNS 错误'],
  [256, '超时'],
])

const REDIRECT_REASONS = new Set(['301', '302'])
const TYPE_ORDER = new Map(PAGE_TYPES.map((type, index) => [type.id, index]))
let richPaths = new Set()

export function setRichPagePaths(paths) {
  richPaths = new Set((paths || []).map((path) => sitePath(path)).filter(Boolean))
}

function count(value) {
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return 0
  return number
}

export function sitePath(raw) {
  const text = String(raw || '').trim()
  if (!text) return ''
  let url
  try {
    url = text.startsWith('/') ? new URL(text, 'https://2aran.com') : new URL(text)
  } catch {
    return ''
  }
  const host = url.hostname.replace(/^www\./, '')
  if (host !== '2aran.com') return ''
  return url.pathname.replace(/\/+$/, '') || '/'
}

export function canonicalSearchUrl(raw) {
  const path = sitePath(raw)
  if (!path) return ''
  return path === '/' ? 'https://2aran.com/' : `https://2aran.com${path}`
}

export function displayPath(raw) {
  return sitePath(raw) || String(raw || '')
}

export function classifySearchUrl(raw) {
  const path = sitePath(raw)
  if (!path) return 'other'
  if (path.startsWith('/articles/research/')) return 'research'
  if (path === '/diary' || path.startsWith('/articles/')) return 'article'
  if (path.startsWith('/resources')) return 'resource'
  if (richPaths.has(path)) return 'rich-page'
  return 'other'
}

export function pageTypeLabel(pageType) {
  return PAGE_TYPES.find((type) => type.id === pageType)?.label || '其他'
}

function ptDate(date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function addDays(iso, days) {
  const [year, month, day] = iso.split('-').map(Number)
  const utc = new Date(Date.UTC(year, month - 1, day))
  utc.setUTCDate(utc.getUTCDate() + days)
  return utc.toISOString().slice(0, 10)
}

export function searchWindow(now = new Date()) {
  const endDate = addDays(ptDate(now), -2)
  return { startDate: addDays(endDate, -(SEARCH_WINDOW_DAYS - 1)), endDate }
}

export function parseBingDate(value) {
  const match = String(value || '').match(/\/Date\((-?\d+)/)
  if (!match) return ''
  const ms = Number(match[1])
  if (!Number.isFinite(ms)) return ''
  return ptDate(new Date(ms))
}

export function formatCtr(ratio) {
  const value = Number(ratio)
  if (!Number.isFinite(value) || value < 0) return '0.0%'
  return `${(value * 100).toFixed(1)}%`
}

export function formatPosition(position) {
  const value = Number(position)
  if (!Number.isFinite(value) || value <= 0) return '—'
  return value.toFixed(1)
}

export function buildGscQuery(window, startRow = 0) {
  return {
    startDate: window.startDate,
    endDate: window.endDate,
    dimensions: ['page'],
    rowLimit: 25000,
    startRow,
    dataState: 'final',
  }
}

export function gscQueryUrl(siteUrl) {
  return `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`
}

export function bingEndpoint(method, siteUrl, apiKey) {
  const url = new URL(`https://ssl.bing.com/webmaster/api.svc/json/${method}`)
  url.searchParams.set('siteUrl', siteUrl)
  url.searchParams.set('apikey', apiKey)
  return url
}

export function parseGscPages(payload) {
  return (payload?.rows || []).flatMap((row) => {
    const url = canonicalSearchUrl(row?.keys?.[0])
    if (!url) return []
    const impressions = count(row.impressions)
    const clicks = count(row.clicks)
    return [{
      source: 'gsc',
      url,
      pageType: classifySearchUrl(url),
      clicks,
      impressions,
      ctr: impressions ? clicks / impressions : 0,
      position: count(row.position),
    }]
  })
}

export function parseBingPages(payload, window) {
  const grouped = new Map()
  for (const row of payload?.d || []) {
    const date = parseBingDate(row?.Date)
    if (!date || date < window.startDate || date > window.endDate) continue
    const url = canonicalSearchUrl(row?.Query)
    if (!url) continue
    const impressions = count(row.Impressions)
    const clicks = count(row.Clicks)
    const current = grouped.get(url) || { url, clicks: 0, impressions: 0, positionWeight: 0 }
    current.clicks += clicks
    current.impressions += impressions
    current.positionWeight += count(row.AvgImpressionPosition) * impressions
    grouped.set(url, current)
  }
  return [...grouped.values()].map((row) => ({
    source: 'bing',
    url: row.url,
    pageType: classifySearchUrl(row.url),
    clicks: row.clicks,
    impressions: row.impressions,
    ctr: row.impressions ? row.clicks / row.impressions : 0,
    position: row.impressions ? row.positionWeight / row.impressions : 0,
  }))
}

export function decodeBingIssues(value) {
  if (typeof value === 'string' && value.trim() && !/^\d+$/.test(value.trim())) {
    return { mask: 0, reasons: [value.trim().slice(0, 80)] }
  }
  const mask = Math.floor(count(value))
  return {
    mask,
    reasons: BING_ISSUE_BITS.filter(([bit]) => mask & bit).map(([, label]) => label),
  }
}

export function parseBingIssues(payload) {
  return (payload?.d || []).flatMap((row) => {
    const url = canonicalSearchUrl(row?.Url || row?.url)
    if (!url) return []
    const decoded = decodeBingIssues(row?.Issues ?? row?.issues)
    const httpCode = Math.floor(count(row?.HttpCode ?? row?.httpCode))
    if (!decoded.reasons.length && httpCode < 400) return []
    return [{
      source: 'bing',
      url,
      pageType: classifySearchUrl(url),
      httpCode,
      mask: decoded.mask,
      reasons: decoded.reasons,
    }]
  })
}

export function isRedirectOnly(issue) {
  return issue.reasons.length > 0
    && issue.reasons.every((reason) => REDIRECT_REASONS.has(reason))
    && Number(issue.httpCode || 0) < 400
}

export function isIndexAnomaly(issue) {
  if (isRedirectOnly(issue)) return false
  if (issue.reasons.some((reason) => !REDIRECT_REASONS.has(reason))) return true
  return Number(issue.httpCode || 0) >= 400
}

export function findLowCtrPages(pages) {
  return (pages || [])
    .filter((page) => page.impressions >= LOW_CTR_MIN_IMPRESSIONS && page.ctr < LOW_CTR_MAX_RATIO)
    .sort((a, b) => b.impressions - a.impressions || a.url.localeCompare(b.url))
}

export function aggregateByPageType(pages) {
  const groups = new Map()
  for (const page of pages || []) {
    const key = `${page.source}:${page.pageType}`
    const current = groups.get(key) || {
      source: page.source,
      pageType: page.pageType,
      pages: 0,
      clicks: 0,
      impressions: 0,
      positionWeight: 0,
    }
    current.pages += 1
    current.clicks += page.clicks
    current.impressions += page.impressions
    current.positionWeight += page.position * page.impressions
    groups.set(key, current)
  }
  return [...groups.values()]
    .map((row) => ({
      source: row.source,
      pageType: row.pageType,
      label: pageTypeLabel(row.pageType),
      pages: row.pages,
      clicks: row.clicks,
      impressions: row.impressions,
      ctr: row.impressions ? row.clicks / row.impressions : 0,
      position: row.impressions ? row.positionWeight / row.impressions : 0,
    }))
    .sort((a, b) => a.source.localeCompare(b.source) || (TYPE_ORDER.get(a.pageType) ?? 9) - (TYPE_ORDER.get(b.pageType) ?? 9))
}

export function buildReviewTasks({ pages, issues, window }) {
  const range = `${window.startDate} 至 ${window.endDate}`
  const tasks = []
  for (const page of findLowCtrPages(pages)) {
    tasks.push({
      id: `low_ctr:${page.source}:${page.url}`,
      url: page.url,
      pageType: page.pageType,
      kind: 'low_ctr',
      source: page.source,
      title: `高曝光低点击：${displayPath(page.url)}`,
      detail: `${SOURCE_LABELS[page.source] || page.source} ${range} 曝光 ${page.impressions}、点击 ${page.clicks}、CTR ${formatCtr(page.ctr)}、平均排名 ${formatPosition(page.position)}。核对标题和首段是否对得上搜索词，确认后再改。`,
      metrics: {
        clicks: page.clicks,
        impressions: page.impressions,
        ctr: page.ctr,
        position: page.position,
      },
    })
  }
  for (const issue of (issues || []).filter(isIndexAnomaly)) {
    const reason = issue.reasons.filter((item) => !REDIRECT_REASONS.has(item)).join('、') || '抓取问题'
    tasks.push({
      id: `index_anomaly:${issue.source}:${issue.url}`,
      url: issue.url,
      pageType: issue.pageType,
      kind: 'index_anomaly',
      source: issue.source,
      title: `索引异常：${displayPath(issue.url)}`,
      detail: `${SOURCE_LABELS[issue.source] || issue.source} 报告 ${reason}${issue.httpCode ? `，HTTP ${issue.httpCode}` : ''}。核对状态码、重定向和 robots，确认后再改索引策略。`,
      metrics: { httpCode: issue.httpCode, reasons: issue.reasons },
    })
  }
  return tasks
}

export function planTaskWrites(existing, incoming, now) {
  const byId = new Map((existing || []).map((row) => [row.id, row]))
  const writes = []
  for (const task of incoming || []) {
    const prev = byId.get(task.id)
    if (!prev) {
      writes.push({ ...task, op: 'insert', status: 'pending', createdAt: now, updatedAt: now })
      continue
    }
    if (prev.status === 'pending') {
      writes.push({ ...task, op: 'update', status: 'pending', createdAt: prev.createdAt, updatedAt: now })
    }
  }
  return writes
}

export function latestSyncs(syncs) {
  const seen = new Set()
  const latest = []
  for (const row of syncs || []) {
    if (seen.has(row.source)) continue
    seen.add(row.source)
    latest.push(row)
  }
  return latest
}

export function presentDashboard({ pages, issues, tasks, syncs }) {
  const issueRows = issues || []
  const taskRows = tasks || []
  return {
    syncs: latestSyncs(syncs),
    byType: aggregateByPageType(pages),
    lowCtr: findLowCtrPages(pages).slice(0, 30),
    indexAnomalies: issueRows.filter(isIndexAnomaly).slice(0, 30),
    redirectCount: issueRows.filter(isRedirectOnly).length,
    tasks: {
      pending: taskRows.filter((task) => task.status === 'pending'),
      accepted: taskRows.filter((task) => task.status === 'accepted').length,
      dismissed: taskRows.filter((task) => task.status === 'dismissed').length,
    },
  }
}

function isoDate(value) {
  const text = String(value || '').trim()
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : ''
}

export function normalizeWindow(input, fallback) {
  const startDate = isoDate(input?.startDate)
  const endDate = isoDate(input?.endDate)
  if (startDate && endDate && startDate <= endDate) return { startDate, endDate }
  return fallback
}

export function normalizeImport(body, now = Date.now()) {
  const source = body?.source === 'bing' || body?.source === 'gsc' ? body.source : ''
  if (!source) return { error: 'INVALID_SOURCE' }
  const window = normalizeWindow(body, searchWindow(new Date(now)))
  const pages = (Array.isArray(body?.rows) ? body.rows : []).slice(0, 5000).flatMap((row) => {
    const url = canonicalSearchUrl(row?.url)
    if (!url) return []
    const impressions = count(row?.impressions)
    const clicks = count(row?.clicks)
    return [{
      source,
      url,
      pageType: classifySearchUrl(url),
      clicks,
      impressions,
      ctr: impressions ? clicks / impressions : 0,
      position: count(row?.position),
    }]
  })
  const issues = source === 'bing'
    ? parseBingIssues({
      d: (Array.isArray(body?.issues) ? body.issues : []).slice(0, 2000).map((issue) => ({
        Url: issue?.url,
        HttpCode: issue?.httpCode,
        Issues: issue?.issues,
      })),
    })
    : []
  if (!pages.length && !issues.length) return { error: 'EMPTY_IMPORT' }
  return { source, window, pages, issues }
}
