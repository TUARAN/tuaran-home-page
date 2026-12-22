// 首次来源归因（#937 入口事件段）：浏览器端记下访客第一次进站的来源，下单时随订单落库。
// 口径：首次触达（first touch），30 天第一方 cookie；只记来源平台、媒介、活动和落地路径，不记个人信息。
// 这是订单级归因：不合并匿名访客与登录身份，不据此计算跨阶段用户转化率。契约见 docs/specs/order-attribution.md。

export const ATTRIBUTION_COOKIE = 'tuaran_attr'
export const ATTRIBUTION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60
export const ATTRIBUTION_VERSION = 1

const SITE_HOST_RE = /(?:^|\.)2aran\.com$/i

// 来源 host → 来源标识。标识与分发平台 id（lib/distribution/platforms.js）保持一致，便于和分发回链对账。
const REFERRER_SOURCES = [
  [/(?:^|\.)(?:x\.com|twitter\.com|t\.co)$/i, 'twitter', 'social'],
  [/(?:^|\.)juejin\.cn$/i, 'juejin', 'community'],
  [/(?:^|\.)zhihu\.com$/i, 'zhihu', 'community'],
  [/(?:^|\.)xiaohongshu\.com$|(?:^|\.)xhslink\.com$/i, 'xiaohongshu', 'social'],
  [/(?:^|\.)weixin\.qq\.com$|(?:^|\.)wx\.qq\.com$/i, 'wechat', 'social'],
  [/(?:^|\.)weibo\.(?:com|cn)$/i, 'weibo', 'social'],
  [/(?:^|\.)csdn\.net$/i, 'csdn', 'community'],
  [/(?:^|\.)toutiao\.com$/i, 'toutiao', 'social'],
  [/(?:^|\.)douyin\.com$/i, 'douyin-article', 'social'],
  [/(?:^|\.)github\.com$/i, 'github', 'community'],
  [/(?:^|\.)(?:chatgpt\.com|openai\.com)$/i, 'chatgpt', 'ai'],
  [/(?:^|\.)perplexity\.ai$/i, 'perplexity', 'ai'],
  [/(?:^|\.)claude\.ai$/i, 'claude', 'ai'],
  [/(?:^|\.)(?:kimi\.moonshot\.cn|kimi\.com)$/i, 'kimi', 'ai'],
  [/(?:^|\.)(?:chat\.deepseek\.com)$/i, 'deepseek', 'ai'],
  [/(?:^|\.)(?:yuanbao\.tencent\.com)$/i, 'yuanbao', 'ai'],
  [/(?:^|\.)google\.[a-z.]+$/i, 'google', 'search'],
  [/(?:^|\.)bing\.com$/i, 'bing', 'search'],
  [/(?:^|\.)baidu\.com$/i, 'baidu', 'search'],
  [/(?:^|\.)sogou\.com$/i, 'sogou', 'search'],
  [/(?:^|\.)duckduckgo\.com$/i, 'duckduckgo', 'search'],
]

function token(value, max = 40) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
}

function safePath(value) {
  const raw = String(value || '').trim()
  if (!raw.startsWith('/') || raw.startsWith('//')) return ''
  // 只保留路径，去掉查询串和锚点，避免把 utm 以外的参数（可能含个人信息）写进订单
  return raw.split(/[?#]/)[0].slice(0, 160)
}

function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return ''
  }
}

/** 依据落地 URL 与 referrer 判定首次来源；站内跳转返回 null（不覆盖、不新建）。 */
export function resolveTouch({ href = '', referrer = '', now = Date.now() } = {}) {
  let url
  try {
    url = new URL(href)
  } catch {
    return null
  }
  const params = url.searchParams
  const utmSource = token(params.get('utm_source'))
  const path = safePath(url.pathname)
  if (utmSource) {
    return {
      v: ATTRIBUTION_VERSION,
      source: utmSource,
      medium: token(params.get('utm_medium')) || 'referral',
      campaign: token(params.get('utm_campaign'), 60),
      path,
      at: now,
    }
  }
  const refHost = hostOf(referrer)
  if (refHost && SITE_HOST_RE.test(refHost)) return null
  if (refHost) {
    const match = REFERRER_SOURCES.find(([re]) => re.test(refHost))
    return {
      v: ATTRIBUTION_VERSION,
      source: match ? match[1] : token(refHost.replace(/^www\./, ''), 40),
      medium: match ? match[2] : 'referral',
      campaign: '',
      path,
      at: now,
    }
  }
  return { v: ATTRIBUTION_VERSION, source: 'direct', medium: 'none', campaign: '', path, at: now }
}

export function encodeTouch(touch) {
  if (!touch?.source) return ''
  return encodeURIComponent(
    [touch.v || ATTRIBUTION_VERSION, touch.source, touch.medium || '', touch.campaign || '', touch.path || '', touch.at || 0].join('|')
  )
}

/** 解析 cookie 值；任何字段不合规都按无来源处理（返回 null），服务端不信任客户端原文。 */
export function decodeTouch(value) {
  let raw = ''
  try {
    raw = decodeURIComponent(String(value || ''))
  } catch {
    return null
  }
  const parts = raw.split('|')
  if (parts.length !== 6 || Number(parts[0]) !== ATTRIBUTION_VERSION) return null
  const source = token(parts[1])
  if (!source) return null
  const at = Number(parts[5])
  return {
    v: ATTRIBUTION_VERSION,
    source,
    medium: token(parts[2]) || 'none',
    campaign: token(parts[3], 60),
    path: safePath(parts[4]),
    at: Number.isFinite(at) && at > 0 ? at : 0,
  }
}

export function readTouchFromCookieHeader(cookieHeader) {
  const pair = String(cookieHeader || '')
    .split(/;\s*/)
    .find((item) => item.startsWith(`${ATTRIBUTION_COOKIE}=`))
  return pair ? decodeTouch(pair.slice(ATTRIBUTION_COOKIE.length + 1)) : null
}

/** 浏览器端：仅在没有首次来源时写入。返回最终生效的来源。 */
export function captureFirstTouch(doc = typeof document !== 'undefined' ? document : null, loc = typeof window !== 'undefined' ? window.location : null) {
  if (!doc || !loc) return null
  const existing = readTouchFromCookieHeader(doc.cookie)
  if (existing) return existing
  const touch = resolveTouch({ href: loc.href, referrer: doc.referrer })
  if (!touch) return null
  const secure = loc.protocol === 'https:' ? '; Secure' : ''
  doc.cookie = `${ATTRIBUTION_COOKIE}=${encodeTouch(touch)}; Max-Age=${ATTRIBUTION_MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`
  return touch
}

/** 分发回链：给站内原文 URL 带上平台 utm，便于订单按平台对账。站外 URL 原样返回。 */
export function withDistributionUtm(url, platformId, { campaign = 'distribution' } = {}) {
  const source = token(platformId)
  if (!url || !source) return url || ''
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    return url
  }
  if (!SITE_HOST_RE.test(parsed.hostname)) return url
  if (!parsed.searchParams.has('utm_source')) {
    parsed.searchParams.set('utm_source', source)
    parsed.searchParams.set('utm_medium', 'distribution')
    if (campaign) parsed.searchParams.set('utm_campaign', token(campaign, 60))
  }
  return parsed.toString()
}

export function buildDistributionSourceLinks(url, platformIds = []) {
  const links = {}
  for (const id of Array.isArray(platformIds) ? platformIds : []) {
    const link = withDistributionUtm(url, id)
    if (link) links[id] = link
  }
  return links
}

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign']

/** #937：分发短链带的 utm 参数转交给落地页，落地页才能记下首次来源；目标已有 utm 时不覆盖。 */
export function forwardUtmParams(requestUrl, destination) {
  let incoming
  try {
    incoming = new URL(requestUrl).searchParams
  } catch {
    return destination
  }
  if (!incoming.get('utm_source') || destination.searchParams.has('utm_source')) return destination
  for (const key of UTM_KEYS) {
    const value = incoming.get(key)
    if (value) destination.searchParams.set(key, value.slice(0, 60))
  }
  return destination
}
