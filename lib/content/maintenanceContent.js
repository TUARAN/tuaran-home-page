// 维护下架：命中的内容只在详情页显示「信息维护更新中」占位，
// 不进任何公开列表、热力图、首页推荐、RSS、sitemap，也不在元数据里暴露标题/关键字。
//
// 设计要点：
// - 下架可逆。数据本体（research/*.md、D1 content_documents、research-archive JSON）一律不动。
// - 运行时状态以 D1 表 content_maintenance 为准（后台 /admin/content-maintenance 管理，
//   过了 restore_at 自动视为已上架），读取见 maintenanceRuntime.js。
// - 下方静态清单有两个用途：迁移 0148 的初始数据；D1 不可用或表未建时的兜底，
//   以及构建期静态产物（sitemap-static、rss-static、llms.txt）的过滤。
//   因此彻底恢复一篇内容时，除了后台点「恢复」，还要把它从静态清单里删掉。
// - 本模块为纯 JS，无 Node-only API，可在 Edge 运行时与构建期安全引入。

export const MAINTENANCE_NOTICE = '信息维护更新中'

// 调研/文章条目，键为 `${category}/${slug}`。
export const MAINTENANCE_RESEARCH_KEYS = new Set([
  'companies/china-mobile-internet',
  'people/hong-xiaoqin',
  'companies/montnets',
  'topics/china-mobile-mobilework',
  'topics/ip-messaging-rcs-standoff',
  'topics/workbuddy-sms-rcs-channel',
  'topics/workbuddy-5g-sms-acp-current-session',
  'topics/workbuddy-sms-personal-agent',
  'topics/workbuddy-skillhub-sms',
  'topics/oas-sms-agent-platform-design',
  'topics/enterprise-sms-ip-messaging-code-numbers',
  'topics/cpaas-industry-evolution',
  'topics/ccporg-organization-plaza',
])

// 独立页面路径（非调研条目）。
export const MAINTENANCE_PATHS = new Set([
  '/products/new-message-phone',
])

const RESEARCH_PATH_RE = /^\/articles\/research\/(companies|topics|people)\/([a-z0-9-]+)$/

export function researchPath(category, slug) {
  return `/articles/research/${category}/${slug}`
}

// 去掉 query、hash、末尾斜杠，得到可比对的站内路径；不合法时返回空串。
export function normalizeMaintenancePath(href) {
  if (typeof href !== 'string' || !href) return ''
  const path = href.trim().split(/[?#]/)[0].replace(/\/+$/, '') || '/'
  return path.startsWith('/') ? path : ''
}

// 后台登记时的路径校验：只收站内路径，字符限定在小写字母、数字、连字符与斜杠。
export function isValidMaintenancePath(path) {
  return typeof path === 'string' && path.length <= 200 && /^\/[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(path)
}

// 静态清单的全部路径（迁移种子与兜底）。
export const STATIC_MAINTENANCE_PATH_LIST = [
  ...[...MAINTENANCE_RESEARCH_KEYS].map((key) => `/articles/research/${key}`),
  ...MAINTENANCE_PATHS,
]

// 由一组「当前下架」路径生成判定函数。
export function createMaintenanceMatcher(paths) {
  const set = paths instanceof Set ? paths : new Set(paths)
  const isHref = (href) => {
    const path = normalizeMaintenancePath(href)
    return path ? set.has(path) : false
  }
  return {
    paths: set,
    isHref,
    isResearch: (category, slug) => set.has(researchPath(category, slug)),
    isResearchKey: (key) => set.has(`/articles/research/${key}`),
  }
}

// restore_at 为空表示一直下架；过了该时间（毫秒）自动视为已上架。
export function isMaintenanceRowActive(row, now = Date.now()) {
  if (!row) return false
  const restoreAt = row.restore_at == null ? null : Number(row.restore_at)
  return restoreAt == null || !Number.isFinite(restoreAt) || restoreAt > now
}

export function parseResearchPath(path) {
  const m = normalizeMaintenancePath(path).match(RESEARCH_PATH_RE)
  return m ? { category: m[1], slug: m[2] } : null
}

const staticMatcher = createMaintenanceMatcher(STATIC_MAINTENANCE_PATH_LIST)
export const STATIC_MAINTENANCE_MATCHER = staticMatcher

// 静态判定：仅供构建期产物与兜底使用；运行时请用 maintenanceRuntime.js。
export function isMaintenanceResearchKey(key) {
  return staticMatcher.isResearchKey(key)
}

export function isMaintenanceResearch(category, slug) {
  return staticMatcher.isResearch(category, slug)
}

export function isMaintenanceHref(href) {
  return staticMatcher.isHref(href)
}
