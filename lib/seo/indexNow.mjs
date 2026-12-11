// IndexNow 增量通知的纯函数（Issue #891）。
// 运行时分两半：GitHub Actions 里的 scripts/indexnow-submit.mjs 负责抓 sitemap、核验 URL、
// 调用 IndexNow；Edge 路由 /api/automation/indexnow 只读写 D1。这里放两边共用的规则。

export const INDEXNOW_HOST = '2aran.com'
export const INDEXNOW_SITE_ORIGIN = `https://${INDEXNOW_HOST}`
// IndexNow 的密钥按规范公开放在站点根目录，不是机密。
export const INDEXNOW_KEY = '1e78b346e3534b21da559652c3b4c95c'
export const INDEXNOW_KEY_LOCATION = `${INDEXNOW_SITE_ORIGIN}/${INDEXNOW_KEY}.txt`
export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow'
// 规范上限 10,000；单次运行再设一道保险，超出的留到下一轮。
export const INDEXNOW_MAX_URLS_PER_RUN = 2000

export const INDEXNOW_RUN_STATUSES = ['submitted', 'no_changes', 'failed', 'dry_run']

function decodeXml(value) {
  return String(value || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim()
}

export function normalizeIndexNowUrl(value) {
  let url
  try {
    url = new URL(String(value || '').trim())
  } catch {
    return ''
  }
  if (url.protocol !== 'https:' || url.hostname !== INDEXNOW_HOST) return ''
  url.hash = ''
  const text = url.toString()
  // 站点首页在 sitemap 里写作 https://2aran.com，不带结尾斜杠；统一成这一种写法。
  return url.pathname === '/' && !url.search ? INDEXNOW_SITE_ORIGIN : text
}

// 解析 <urlset>，返回 [{ url, lastmod }]。只保留本站 https 地址，按 URL 去重。
export function parseSitemapEntries(xml) {
  const entries = new Map()
  for (const match of String(xml || '').matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const block = match[1]
    const loc = normalizeIndexNowUrl(decodeXml(block.match(/<loc>([\s\S]*?)<\/loc>/)?.[1]))
    if (!loc) continue
    const lastmod = decodeXml(block.match(/<lastmod>([\s\S]*?)<\/lastmod>/)?.[1])
    entries.set(loc, { url: loc, lastmod })
  }
  return [...entries.values()]
}

// state: Map<url, lastmod>，来自 indexnow_url_state。
// 规则：从没提交过的 URL 要推；sitemap 给了 lastmod 且和上次不同的要推；
// sitemap 不给 lastmod 的页面，提交过一次以后不再重复。
export function selectChangedEntries(entries, state) {
  return entries.filter(({ url, lastmod }) => {
    if (!state.has(url)) return true
    return Boolean(lastmod) && state.get(url) !== lastmod
  })
}

export function buildIndexNowPayload(urls) {
  return {
    host: INDEXNOW_HOST,
    key: INDEXNOW_KEY,
    keyLocation: INDEXNOW_KEY_LOCATION,
    urlList: urls,
  }
}

// IndexNow 文档：200 / 202 表示已接收；429 和 5xx 可以稍后重试；其余 4xx 是请求本身的问题。
export function isIndexNowAccepted(status) {
  return status === 200 || status === 202
}

export function isIndexNowRetryable(status) {
  return status === 0 || status === 429 || status >= 500
}

export function chunk(list, size) {
  const out = []
  for (let index = 0; index < list.length; index += size) out.push(list.slice(index, index + size))
  return out
}
