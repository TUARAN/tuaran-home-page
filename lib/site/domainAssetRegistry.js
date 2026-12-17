export const DOMAIN_ASSET_SOURCE = '阿里云域名控制台'
export const DOMAIN_ASSET_SYNCED_AT = '2026-12-17'

export const DOMAIN_STATUSES = { active: '持有中', pending: '待处理', archived: '已归档' }
export const DOMAIN_HOLDER_TYPES = { personal: '个人', company: '企业' }

const DEFAULT_DOMAINS = [
  ['tuaran.cc', { expiresAt: '2027-05-22 23:02:26', registeredAt: '2026-05-22 23:02:26', nameservers: ['dns23.hichina.com', 'dns24.hichina.com'] }],
  ['syncblog.cn', { role: '东尼分发 Skill · 历史主域名', expiresAt: '2027-05-18 11:45:12', registeredAt: '2026-05-18 11:45:12', nameservers: ['jason.ns.cloudflare.com', 'piper.ns.cloudflare.com'], publicVisible: true }],
  ['frontendnext.com', { role: '前端周看主域名', expiresAt: '2027-04-23 10:08:20', registeredAt: '2026-04-23 10:08:20', nameservers: ['jason.ns.cloudflare.com', 'piper.ns.cloudflare.com'], publicVisible: true }],
  ['eatwhat.help', { expiresAt: '2027-04-10 07:59:59', registeredAt: '2026-04-09 19:45:13', nameservers: ['jason.ns.cloudflare.com', 'piper.ns.cloudflare.com'] }],
  ['easysass.work', { expiresAt: '2027-04-08 15:23:16', registeredAt: '2026-04-08 15:23:16', nameservers: ['dns1.hichina.com', 'dns2.hichina.com'] }],
  ['openclaudecode.site', { expiresAt: '2027-04-03 14:17:27', registeredAt: '2026-04-03 14:17:27', nameservers: ['jason.ns.cloudflare.com', 'piper.ns.cloudflare.com'] }],
  ['2aran.com', { role: '个人主页与内容主站', expiresAt: '2027-03-25 18:11:15', registeredAt: '2026-03-25 18:11:15', nameservers: ['jason.ns.cloudflare.com', 'piper.ns.cloudflare.com'], publicVisible: true }],
  ['qdzk.site', { role: '前端周刊历史/实验域', expiresAt: '2027-03-24 08:30:51', registeredAt: '2026-03-24 08:30:51', nameservers: ['jason.ns.cloudflare.com', 'piper.ns.cloudflare.com'], publicVisible: true }],
  ['bzlm.net', { role: '博主联盟备用域', expiresAt: '2027-03-20 10:45:12', registeredAt: '2026-03-20 10:45:12', nameservers: ['jason.ns.cloudflare.com', 'piper.ns.cloudflare.com'], publicVisible: true }],
  ['frontend2aiagent.com', { role: '前端 → Agent 转型叙事域', expiresAt: '2027-03-20 09:00:42', registeredAt: '2026-03-20 09:00:42', nameservers: ['jason.ns.cloudflare.com', 'piper.ns.cloudflare.com'], publicVisible: true }],
  ['publishlab.cc', { expiresAt: '2027-03-13 16:48:46', registeredAt: '2026-03-13 15:48:46', nameservers: ['jason.ns.cloudflare.com', 'piper.ns.cloudflare.com'] }],
  ['matrixlink.tech', { role: 'MatrixLink 公司官网', expiresAt: '2027-03-02 07:59:59', registeredAt: '2026-03-01 23:50:09', nameservers: ['jason.ns.cloudflare.com', 'piper.ns.cloudflare.com'], publicVisible: true }],
  ['iamvibecoder.cn', { role: 'Vibe Coding 品牌实验域', expiresAt: '2027-02-27 14:12:25', registeredAt: '2026-02-27 14:12:25', nameservers: ['jason.ns.cloudflare.com', 'piper.ns.cloudflare.com'], publicVisible: true }],
  ['blogger-alliance.cn', { role: '博主联盟主域名', expiresAt: '2028-01-06 10:21:20', registeredAt: '2026-01-06 10:21:20', nameservers: ['jason.ns.cloudflare.com', 'piper.ns.cloudflare.com'], publicVisible: true }],
  ['frontendweekly.cn', { expiresAt: '2026-12-29 14:55:55', registeredAt: '2025-12-29 14:55:55', nameservers: ['jason.ns.cloudflare.com', 'piper.ns.cloudflare.com'], providerStatus: '急需续费' }],
  ['tuaran.me', { role: '301 → 2aran.com', expiresAt: '2027-07-04 14:27:49', registeredAt: '2025-07-04 14:27:49', nameservers: ['jason.ns.cloudflare.com', 'piper.ns.cloudflare.com'], publicVisible: true }],
  ['yxsv.net', { holderType: 'company', holderMasked: '****司', expiresAt: '2029-09-19 10:29:14', registeredAt: '2023-09-19 10:29:14', nameservers: ['dns31.hichina.com', 'dns32.hichina.com'] }],
  ['yxgf.net', { holderType: 'company', holderMasked: '****司', expiresAt: '2029-09-19 10:29:15', registeredAt: '2023-09-19 10:29:15', nameservers: ['dns27.hichina.com', 'dns28.hichina.com'] }],
  ['yxas.net', { holderType: 'company', holderMasked: '****司', expiresAt: '2029-09-19 10:29:15', registeredAt: '2023-09-19 10:29:15', nameservers: ['dns13.hichina.com', 'dns14.hichina.com'] }],
  ['yxnl.net', { holderType: 'company', holderMasked: '****司', expiresAt: '2029-09-19 10:29:15', registeredAt: '2023-09-19 10:29:15', nameservers: ['dns31.hichina.com', 'dns32.hichina.com'] }],
  ['yxtp.net', { holderType: 'company', holderMasked: '****司', expiresAt: '2029-09-19 10:29:15', registeredAt: '2023-09-19 10:29:15', nameservers: ['dns11.hichina.com', 'dns12.hichina.com'] }],
  ['yxdl.net', { holderType: 'company', holderMasked: '****司', expiresAt: '2029-09-19 10:29:15', registeredAt: '2023-09-19 10:29:15', nameservers: ['ns1.cmedns.com', 'ns2.cmedns.com'] }],
]

export const DEFAULT_DOMAIN_ASSETS = DEFAULT_DOMAINS.map(([domain, extra]) => ({
  domain,
  role: extra.role || '',
  status: 'active',
  holderType: extra.holderType || 'personal',
  holderMasked: extra.holderMasked || '**燃',
  registeredAt: extra.registeredAt,
  expiresAt: extra.expiresAt,
  autoRenew: false,
  group: '',
  nameservers: extra.nameservers,
  providerStatus: extra.providerStatus || '正常',
  publicVisible: Boolean(extra.publicVisible),
  notes: '',
}))

export function createDomainRegistry() {
  return {
    version: 1,
    revision: 0,
    source: DOMAIN_ASSET_SOURCE,
    syncedAt: DOMAIN_ASSET_SYNCED_AT,
    domains: DEFAULT_DOMAIN_ASSETS.map((asset) => ({ ...asset, nameservers: [...asset.nameservers] })),
  }
}

export class DomainRegistryError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

function requireValue(condition, message) {
  if (!condition) throw new DomainRegistryError(message)
}

function textField(value, label, max, required = false) {
  requireValue(typeof value === 'string', `${label}必须是文本。`)
  const result = value.trim()
  requireValue(result.length <= max && (!required || result.length > 0), `${label}${required ? '不能为空，且' : ''}不能超过 ${max} 字。`)
  return result
}

const DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/
const HOST_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/
const TIME_RE = /^\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2}:\d{2})?$/

function timeField(value, label, required) {
  const result = textField(value ?? '', label, 19, required)
  if (!result) return ''
  requireValue(TIME_RE.test(result), `${label}格式须为 YYYY-MM-DD 或 YYYY-MM-DD HH:mm:ss。`)
  requireValue(Number.isFinite(parseDomainTime(result)), `${label}不是有效日期。`)
  return result
}

function normalizeNameservers(value) {
  const raw = Array.isArray(value) ? value : String(value ?? '').split(/[\s,|，]+/)
  const seen = new Set()
  const nameservers = []
  for (const entry of raw) {
    const host = String(entry || '').trim().toLowerCase()
    if (!host) continue
    requireValue(HOST_RE.test(host), `DNS 服务器「${host}」不是有效域名。`)
    if (seen.has(host)) continue
    seen.add(host)
    nameservers.push(host)
  }
  requireValue(nameservers.length <= 8, 'DNS 服务器最多填写 8 条。')
  return nameservers
}

export function normalizeDomainAsset(input) {
  requireValue(input && typeof input === 'object', '缺少域名资产资料。')
  const domain = textField(input.domain, '域名', 253, true).toLowerCase()
  requireValue(DOMAIN_RE.test(domain), '域名格式无效，请填写完整域名，不含协议、端口和路径。')
  requireValue(Object.hasOwn(DOMAIN_STATUSES, input.status), '无效的资产状态。')
  const holderType = input.holderType ?? 'personal'
  requireValue(Object.hasOwn(DOMAIN_HOLDER_TYPES, holderType), '无效的持有人归属。')
  return {
    domain,
    role: textField(input.role ?? '', '用途', 120),
    status: input.status,
    holderType,
    holderMasked: textField(input.holderMasked ?? '', '持有人显示名', 60),
    registeredAt: timeField(input.registeredAt, '注册时间', false),
    expiresAt: timeField(input.expiresAt, '到期时间', true),
    autoRenew: Boolean(input.autoRenew),
    group: textField(input.group ?? '', '分组', 60),
    nameservers: normalizeNameservers(input.nameservers),
    providerStatus: textField(input.providerStatus ?? '正常', '注册商状态', 60),
    publicVisible: Boolean(input.publicVisible),
    notes: textField(input.notes ?? '', '备注', 1000),
  }
}

export function changeDomainRegistry(current, action) {
  const next = structuredClone(current)
  requireValue(action && typeof action === 'object', '缺少管理动作。')
  if (action.type === 'save-domain') {
    const asset = normalizeDomainAsset(action.domain)
    const index = next.domains.findIndex((item) => item.domain === asset.domain)
    if (action.create) requireValue(index === -1, '该域名已在台账中，请直接编辑。')
    else requireValue(index !== -1, '域名资产不存在，请刷新后重试。')
    if (index === -1) next.domains.push(asset)
    else next.domains[index] = asset
  } else if (action.type === 'delete-domain') {
    const domain = textField(action.domain, '域名', 253, true).toLowerCase()
    requireValue(next.domains.some((item) => item.domain === domain), '域名资产不存在，请刷新后重试。')
    next.domains = next.domains.filter((item) => item.domain !== domain)
  } else {
    throw new DomainRegistryError('不支持的管理动作。')
  }
  requireValue(next.domains.length <= 500, '台账最多登记 500 个域名。')
  next.revision += 1
  return next
}

export function parseDomainTime(value) {
  const text = String(value || '').trim()
  if (!text) return NaN
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return Date.parse(`${text}T23:59:59+08:00`)
  if (TIME_RE.test(text)) return Date.parse(`${text.replace(' ', 'T')}+08:00`)
  return Date.parse(text)
}

export function daysUntilExpiry(asset, now = Date.now()) {
  const timestamp = parseDomainTime(asset?.expiresAt)
  if (!Number.isFinite(timestamp)) return null
  return Math.floor((timestamp - now) / 86400000)
}

export function expiryState(asset, now = Date.now()) {
  if (!asset || asset.status === 'archived') return 'archived'
  const days = daysUntilExpiry(asset, now)
  if (days === null) return 'unknown'
  if (days < 0) return 'expired'
  if (days <= 30) return 'expiring'
  if (days <= 90) return 'soon'
  return 'healthy'
}

export function dnsProviderOf(asset) {
  const nameservers = asset?.nameservers || []
  if (!nameservers.length) return '未填写'
  if (nameservers.some((host) => host.includes('cloudflare.com'))) return 'Cloudflare'
  if (nameservers.some((host) => host.includes('hichina.com'))) return '阿里云 DNS'
  if (nameservers.some((host) => host.includes('cmedns.com'))) return 'Cmedns'
  return '其他'
}
