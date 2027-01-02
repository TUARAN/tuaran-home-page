import taxonomy from '../../tools/x-reply-clipboard-extension/actionTaxonomy.js'
import { normalizePoolReport } from './schedulePool.js'
import { shanghaiDateKey } from '../automation/dailyGreeting.js'
import { X_EXTENSION_LATEST_VERSION, isExtensionVersionOutdated } from './xExtensionVersion.js'
import { cleanResultId, normalizeXOutcomes, recordXOutcomes } from '../x/actionOutcomes.js'

export { X_EXTENSION_LATEST_VERSION, compareExtensionVersions, isExtensionVersionOutdated } from './xExtensionVersion.js'

export const COMMUNITY_ACTION_SECRET_KEY = 'community_action.report_secret'
export const COMMUNITY_ACTION_SECRET_HEADER = 'x-community-action-secret'
export const COMMUNITY_ACTION_REPORT_URL = 'https://2aran.com/api/community-actions/report'
/** 监控心跳约每分钟；在线窗口略宽于心跳间隔。次数统计另走小时级同步。 */
export const COMMUNITY_ACTION_ONLINE_MS = 5 * 60 * 1000
export const COMMUNITY_ACTION_HEARTBEAT_WRITE_MS = 2 * 60 * 1000
export const COMMUNITY_ACTION_EVENT_LIMIT = 20
export const COMMUNITY_ACTION_RECENT_LIMIT = 40
/** 插件从云端拉回执时的上限；过大且无账号索引时会一次扫几千到上万行。 */
export const COMMUNITY_ACTION_HISTORY_EVENT_LIMIT = 500
export const COMMUNITY_ACTION_HISTORY_DAILY_LIMIT = 120
export const COMMUNITY_ACTION_HISTORY_DAYS = 90
/** 账号维度的 7 日汇总没有日表，重复打开监控时复用这次扫描。 */
export const MONITOR_AGGREGATE_TTL_MS = 2 * 60 * 1000

export const COMMUNITY_ACTION_TASKS = Object.freeze([
  { platform: 'x', task: 'timeline-reply', label: '评论首页' },
  { platform: 'x', task: 'notification-reply', label: '评论回复' },
  { platform: 'x', task: 'kol-reply', label: '评论大V' },
  { platform: 'x', task: 'mutual-unfollow', label: '清理未回关' },
  { platform: 'x', task: 'mutual-unfollow-non-sc', label: '清理非简中' },
  { platform: 'x', task: 'mutual-follow-back', label: '回关粉丝' },
  { platform: 'x', task: 'mutual-target-follow', label: '关注候选' },
  { platform: 'x', task: 'mutual-search-follow', label: '搜索互关' },
  { platform: 'x', task: 'tweet-post', label: '发布定时帖' },
  { platform: 'x', task: 'article-draft', label: '写文章' },
  { platform: 'x', task: 'site-forward', label: '转发站长帖' },
  { platform: 'x', task: 'community-share', label: '分发社群帖' },
  { platform: 'x', task: 'community-copy', label: '发送社群问候' },
  { platform: 'x', task: 'post-prune', label: '清理低质帖' },
  { platform: 'x', task: 'reply-prune', label: '清理差评论' },
  { platform: 'x', task: 'post-like', label: '点赞帖子' },
  { platform: 'x', task: 'reply-like', label: '点赞评论' },
  { platform: 'xhs', task: 'recommend-comment', label: '评论推荐页' },
  { platform: 'xhs', task: 'note-post', label: '发布笔记' },
  { platform: 'juejin', task: 'daily-checkin', label: '每日签到' },
  { platform: 'juejin', task: 'checkin-makeup', label: '签到补签' },
  { platform: 'juejin', task: 'pin-post', label: '发布沸点' },
  { platform: 'juejin', task: 'article-post', label: '写文章' },
  { platform: 'juejin', task: 'feed-article-like', label: '首页文章点赞' },
  { platform: 'juejin', task: 'feed-article-comment', label: '首页文章评论' },
  { platform: 'juejin', task: 'feed-pin-like', label: '首页沸点点赞' },
  { platform: 'juejin', task: 'feed-pin-comment', label: '首页沸点评论' },
  { platform: 'juejin', task: 'user-follow', label: '关注作者' },
  { platform: 'github', task: 'repo-star', label: 'Star 仓库' },
  { platform: 'github', task: 'issue-create', label: '创建 Issue' },
  { platform: 'csdn', task: 'fan-broadcast', label: '群发粉丝私信' },
  { platform: 'csdn', task: 'article-like', label: '点赞文章' },
  { platform: 'csdn', task: 'article-comment', label: '评论文章' },
  { platform: 'csdn', task: 'follow-blogger', label: '关注博主' },
  { platform: 'zhihu', task: 'zhihu-like', label: '点赞内容' },
  { platform: 'zhihu', task: 'zhihu-comment', label: '评论内容' },
  { platform: 'zhihu', task: 'zhihu-follow', label: '关注作者' },
  { platform: 'toutiao', task: 'toutiao-like', label: '点赞内容' },
  { platform: 'toutiao', task: 'toutiao-comment', label: '评论内容' },
  { platform: 'toutiao', task: 'toutiao-follow', label: '关注作者' },
])

export const COMMUNITY_ACTION_RESULTS = Object.freeze(['success', 'failed', 'skipped', 'limited'])
export const COMMUNITY_ACTION_PLATFORMS = Object.freeze(['x', 'xhs', 'juejin', 'csdn', 'github', 'zhihu', 'toutiao'])
export const DEFAULT_X_MONITOR_ACCOUNT = 'tarsixseveneig1'
export const X_MONITOR_ACCOUNT_ORDER = Object.freeze([DEFAULT_X_MONITOR_ACCOUNT, 'tuaranx', 'tuaran003'])

export const COMMUNITY_ACTION_LINKS = Object.freeze([
  { href: '/admin/community-actions?tab=extension', label: '浏览器插件', note: '管理 X、小红书、掘金、CSDN、GitHub、知乎和今日头条插件及共用密钥。' },
  { href: '/admin/community-actions?tab=x-publish', label: '纯云端 · X 发布', note: '不依赖插件常开；网站侧 X API 定时发布。' },
  { href: '/admin/community-actions?tab=x-reply', label: '纯云端 · X 回复', note: '不依赖插件常开；人工确认后走 X API。' },
])

const ID_RE = /^[A-Za-z0-9_-]{8,80}$/
const ERROR_CODE_RE = /^[a-z0-9-]{1,40}$/

function cleanText(value, limit) {
  return String(value || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, limit)
}

// X 账号名大小写不敏感；统一小写，避免同一账号被拆成两行统计（#915）。
function cleanHandle(value, limit = 40) {
  const handle = cleanText(value, 160).replace(/^@+/u, '').replace(/\s+/g, '').slice(0, limit).toLowerCase()
  return handle === 'default' ? '' : handle
}

function taskFor(platform, task) {
  return COMMUNITY_ACTION_TASKS.find((item) => item.platform === platform && item.task === task) || null
}

export function communityActionTaskLabel(platform, task) {
  return taskFor(platform, task)?.label || String(task || '')
}

export function shanghaiDayStart(now = new Date()) {
  const date = now instanceof Date ? now : new Date(now)
  return Date.parse(`${shanghaiDateKey(date.getTime())}T00:00:00+08:00`)
}

export function createCommunityActionSecret() {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function communityActionAuthorized(headerValue, secret) {
  const expected = String(secret || '')
  if (!expected) return { ok: false, status: 503, error: 'SECRET_NOT_CONFIGURED' }
  if (String(headerValue || '') !== expected) return { ok: false, status: 401, error: 'UNAUTHORIZED' }
  return { ok: true }
}

function normalizeActionContext(raw) {
  if (!raw || !/^[a-f0-9]{64}$/.test(raw.promptHash || '') || !/^[a-f0-9]{64}$/.test(raw.bodyHash || '')) return null
  return {
    experimentId: raw.experimentId === 'reply-specific-point-v1' && ['A', 'B'].includes(raw.variant) ? raw.experimentId : '',
    variant: ['A', 'B'].includes(raw.variant) ? raw.variant : '',
    market: raw.market === 'en' ? 'en' : 'zh', source: cleanText(raw.source, 32),
    promptHash: raw.promptHash, bodyHash: raw.bodyHash,
  }
}

export function normalizeCommunityActionEvent(raw, { platform, now = Date.now() } = {}) {
  const task = taskFor(platform, String(raw?.task || ''))
  const result = String(raw?.result || '')
  const id = String(raw?.id || '')
  if (!task || !COMMUNITY_ACTION_RESULTS.includes(result) || !ID_RE.test(id)) return null
  const occurredAt = Number(raw?.occurredAt)
  const fresh = Number.isFinite(occurredAt) && occurredAt >= now - 2 * 24 * 60 * 60 * 1000 && occurredAt <= now + 5 * 60 * 1000
  const errorCode = String(raw?.errorCode || '')
  return {
    id,
    platform,
    task: task.task,
    result,
    context: normalizeActionContext(raw?.context),
    targetId: cleanText(raw?.targetId, 80),
    // 动作产出的帖子 id（目前是自己发出的评论），用于回查这条评论有没有人回复（#939）。
    resultId: platform === 'x' && result === 'success' ? cleanResultId(raw?.resultId) : '',
    accountHandle: platformAccount(platform, raw?.accountHandle),
    errorCode: ERROR_CODE_RE.test(errorCode) ? errorCode : '',
    occurredAt: fresh ? Math.floor(occurredAt) : now,
  }
}

function normalizeAccountNumber(value) {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isSafeInteger(number) && number >= 0 && number <= 1000000000 ? number : null
}

export function normalizeCommunityAccountProfile(raw, { platform, accountHandle, now = Date.now() } = {}) {
  if (!raw || typeof raw !== 'object' || !COMMUNITY_ACTION_PLATFORMS.includes(platform)) return null
  const handle = platformAccount(platform, accountHandle)
  if (!handle) return null
  const displayName = cleanText(raw.displayName, 60)
  const profileUrl = cleanText(raw.profileUrl, 300)
  const avatarUrl = cleanText(raw.avatarUrl, 500)
  const bio = cleanText(raw.bio, 160)
  const url = /^https?:\/\//i.test(profileUrl) ? profileUrl : ''
  const avatar = /^https?:\/\//i.test(avatarUrl) ? avatarUrl : ''
  const followers = normalizeAccountNumber(raw.followers)
  const following = normalizeAccountNumber(raw.following)
  if (!displayName && !url && !avatar && !bio && followers === null && following === null) return null
  const profile = { platform, accountHandle: handle, displayName, profileUrl: url, avatarUrl: avatar, bio, followers, following, observedAt: now }
  if (followers != null && raw.followersApproximate === true) profile.followersApproximate = true
  if (following != null && raw.followingApproximate === true) profile.followingApproximate = true
  return profile
}

export function normalizeCommunityAttention(value) {
  const code = String(value || '').trim().toLowerCase()
  return code === 'account-access' || code === 'login' ? code : ''
}

export function normalizeCommunityActionReport(body, now = Date.now()) {
  const deviceId = String(body?.deviceId || '')
  const platform = COMMUNITY_ACTION_PLATFORMS.includes(body?.platform) ? body.platform : ''
  if (!ID_RE.test(deviceId) || !platform) return { ok: false, error: 'INVALID_REPORT' }
  const rawEvents = Array.isArray(body?.events) ? body.events.slice(0, COMMUNITY_ACTION_EVENT_LIMIT) : []
  const accountHandle = platformAccount(platform, body?.accountHandle)
  const pool = accountHandle ? normalizePoolReport(platform, body?.pool, now) : null
  const hasAttention = Boolean(body) && Object.prototype.hasOwnProperty.call(body, 'attention')
  return {
    ok: true,
    deviceId,
    platform,
    extensionVersion: cleanText(body?.extensionVersion, 32),
    accountHandle,
    pool,
    attention: hasAttention ? normalizeCommunityAttention(body.attention) : null,
    accountProfile: normalizeCommunityAccountProfile(body?.accountProfile, {
      platform, accountHandle: body?.accountHandle, now,
    }),
    events: rawEvents.map((event) => normalizeCommunityActionEvent(event, { platform, now })).filter(Boolean),
    dailyReport: platform === 'x' && body?.dailyReport ? normalizeXDailyReport(body.dailyReport, now) : null,
    runtime: platform === 'x' && body?.runtime ? normalizeXRuntime(body.runtime, now) : null,
    commandResults: platform === 'x' ? normalizeXCommandResults(body?.commandResults, now) : [],
    alerts: platform === 'x' ? normalizeXExecutionAlerts(body?.alerts, now) : [],
    outcomes: platform === 'x' ? normalizeXOutcomes(body?.outcomes, { accountHandle: body?.accountHandle, now }) : null,
  }
}

export const X_EXECUTION_ALERT_KINDS = Object.freeze(['rate-limit', 'retry-exhausted', 'send-failed', 'unconfirmed', 'storage-failed', 'self-healed'])
export const X_EXECUTION_ALERT_LIMIT = 10
// 插件任务模式比监控面板多（poster-en、poster-mutual 等），告警只校验格式。
const ALERT_TASK_RE = /^[A-Za-z][A-Za-z-]{1,31}$/

// 插件本机执行告警（xrcExecutionAlertsV1）随回执上报；字段与 background.js recordExecutionAlert 一致。
export function normalizeXExecutionAlerts(raw, now = Date.now()) {
  if (!Array.isArray(raw)) return []
  const seen = new Set()
  const alerts = []
  for (const item of raw.slice(0, X_EXECUTION_ALERT_LIMIT)) {
    const id = String(item?.id || '')
    const task = String(item?.task || '')
    const kind = String(item?.kind || '')
    const message = cleanText(item?.message, 240)
    const occurredAt = Math.floor(Number(item?.occurredAt))
    if (!ID_RE.test(id) || seen.has(id) || !ALERT_TASK_RE.test(task) || !X_EXECUTION_ALERT_KINDS.includes(kind) || !message) continue
    if (!Number.isFinite(occurredAt) || occurredAt < now - 30 * 24 * 60 * 60 * 1000 || occurredAt > now + 5 * 60 * 1000) continue
    seen.add(id)
    alerts.push({
      id,
      task,
      kind,
      message,
      attempts: Math.max(0, Math.min(1000, Math.floor(Number(item?.attempts) || 0))),
      count: Math.max(1, Math.min(100000, Math.floor(Number(item?.count) || 1))),
      accountHandle: cleanHandle(item?.accountHandle),
      occurredAt,
    })
  }
  return alerts
}

// Keep the old poster-xhs state readable for installations predating the shared shelf.
const X_RUNTIME_MODES = new Set([...X_RUNTIME_GROUPS.flatMap(group => group.modes), 'poster-xhs'])
const X_RUNTIME_PHASES = new Set(['running', 'paused', 'stopping', 'stopped', 'idle'])
const X_TASK_PHASES = new Set(['running', 'paused', 'waiting', 'stopping', 'idle', 'unknown', 'starting'])
export {
  X_RUNTIME_MODE_LABELS,
  X_DEFAULT_TASK_PRIORITY,
  X_SCHEDULE_PRIORITY_HINT,
  X_PRIORITY_LABELS,
  xPriorityLabel,
  X_RUNTIME_GROUPS,
  defaultXTaskPriority,
} from './xExtensionMonitorShared.js'

import {
  X_RUNTIME_MODE_LABELS,
  X_SCHEDULE_PRIORITY_HINT,
  X_RUNTIME_GROUPS,
  defaultXTaskPriority,
  defaultXTaskWindow,
  isXScheduleWindow,
} from './xExtensionMonitorShared.js'

function normalizeXScheduleSnapshot(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object') return null
  const labelOf = (mode) => X_RUNTIME_MODE_LABELS[mode] || String(mode || '')
  const past = raw.past && X_RUNTIME_MODES.has(raw.past.mode) ? {
    mode: raw.past.mode,
    label: cleanText(raw.past.label, 32) || labelOf(raw.past.mode),
    actions: Math.max(0, Number(raw.past.actions) || 0),
    reason: cleanText(raw.past.reason, 100),
    endedAt: Number(raw.past.endedAt) || 0,
  } : null
  const currentMode = X_RUNTIME_MODES.has(raw.current) ? raw.current : (raw.now?.mode && X_RUNTIME_MODES.has(raw.now.mode) ? raw.now.mode : '')
  const nowCard = currentMode ? {
    mode: currentMode,
    label: cleanText(raw.now?.label, 32) || labelOf(currentMode),
    actions: Math.max(0, Number(raw.now?.actions) || 0),
  } : null
  const next = raw.next && X_RUNTIME_MODES.has(raw.next.mode) ? {
    mode: raw.next.mode,
    label: cleanText(raw.next.label, 32) || labelOf(raw.next.mode),
    status: ['ready', 'scheduled'].includes(raw.next.status) ? raw.next.status : 'scheduled',
    readyAt: Number(raw.next.readyAt) || 0,
    reason: cleanText(raw.next.reason, 100),
  } : null
  const facingRaw = raw.facing && typeof raw.facing === 'object' ? raw.facing : {}
  return {
    enabled: Boolean(raw.enabled),
    current: currentMode,
    startedAt: Number(raw.startedAt) || 0,
    sliceSeconds: [20, 30, 45].includes(Number(raw.sliceSeconds)) ? Number(raw.sliceSeconds) : 30,
    priorityHint: X_SCHEDULE_PRIORITY_HINT,
    past,
    now: nowCard,
    next,
    facing: {
      running: Math.max(0, Number(facingRaw.running) || 0),
      waiting: Math.max(0, Number(facingRaw.waiting) || 0),
      needs: Math.max(0, Number(facingRaw.needs) || 0),
      stopped: Math.max(0, Number(facingRaw.stopped) || 0),
    },
    rules: normalizeXScheduleRules(raw.rules),
    reportedAt: now,
  }
}

function normalizeXScheduleRules(raw) {
  const list = Array.isArray(raw) ? raw : []
  if (!list.length) return null
  const seen = new Set()
  const rules = []
  for (const rule of list) {
    const mode = String(rule?.mode || '')
    if (!X_RUNTIME_MODES.has(mode) || seen.has(mode)) continue
    seen.add(mode)
    const priority = Number(rule.priority)
    rules.push({
      mode,
      enabled: rule.enabled !== false,
      priority: Number.isInteger(priority) && priority >= 1 && priority <= 10 ? priority : defaultXTaskPriority(mode),
      window: isXScheduleWindow(rule.window) ? rule.window : defaultXTaskWindow(mode),
    })
  }
  return rules.length ? rules : null
}

export function normalizeXScheduleConfig(raw) {
  const source = raw?.rules && typeof raw.rules === 'object' && !Array.isArray(raw.rules) ? raw.rules : null
  if (!source) return null
  const rules = {}
  for (const mode of X_RUNTIME_MODES) {
    const item = source[mode]
    if (!item || typeof item !== 'object') continue
    const next = {}
    if (isXScheduleWindow(item.window)) next.window = item.window
    if (Object.keys(next).length) rules[mode] = next
  }
  return Object.keys(rules).length ? { rules } : null
}

export function normalizeXRuntime(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object' || !X_RUNTIME_PHASES.has(raw.phase) || !Array.isArray(raw.tasks)) return null
  const seen = new Set()
  const tasks = []
  for (const task of raw.tasks.slice(0, X_RUNTIME_MODES.size)) {
    if (!X_RUNTIME_MODES.has(task?.mode) || !X_TASK_PHASES.has(task?.phase) || seen.has(task.mode)) continue
    seen.add(task.mode)
    const phase = task.phase === 'waiting' ? 'paused' : task.phase
    const waitUntil = Number(task.waitUntil) || 0
    const freshWait = waitUntil >= now - 60 * 1000 && waitUntil <= now + 48 * 60 * 60 * 1000
    const priority = Math.max(1, Math.min(10, Number(task.priority) || defaultXTaskPriority(task.mode)))
    tasks.push({
      mode: task.mode,
      phase,
      priority,
      enabled: typeof task.enabled === 'boolean' ? task.enabled : undefined,
      window: isXScheduleWindow(task.window) ? task.window : '',
      startedAt: Number(task.startedAt) || 0,
      updatedAt: Number(task.updatedAt) || 0,
      detail: cleanText(task.detail, 160),
      waitUntil: freshWait ? Math.floor(waitUntil) : 0,
    })
  }
  return { phase: raw.phase, tasks, localUpdate: raw.localUpdate ? { version: cleanText(raw.localUpdate.version, 32), installed: cleanText(raw.localUpdate.installed, 32), phase: cleanText(raw.localUpdate.phase, 32) } : null, schedule: normalizeXScheduleSnapshot(raw.schedule, now) }
}

export function parseXRuntimeTasksJson(value) {
  try {
    const parsed = JSON.parse(value || '[]')
    if (Array.isArray(parsed)) return { tasks: parsed, schedule: null }
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.tasks)) {
      return { tasks: parsed.tasks, localUpdate: parsed.localUpdate, schedule: parsed.schedule && typeof parsed.schedule === 'object' ? parsed.schedule : null }
    }
  } catch {}
  return { tasks: [], schedule: null }
}

export function presentXTaskFace(phase) {
  if (phase === 'running') return { key: 'running', label: '运行中', tone: 'info' }
  if (phase === 'starting') return { key: 'waiting', label: '正在启动', tone: 'warning' }
  if (phase === 'waiting' || phase === 'paused' || phase === 'stopping') return { key: 'waiting', label: '等待中', tone: 'warning' }
  if (phase === 'blocked' || phase === 'unknown') return { key: 'needs', label: '需处理', tone: 'warning' }
  return { key: 'stopped', label: '已停止', tone: 'neutral' }
}

function runtimeStateKey(tasks) {
  return (Array.isArray(tasks) ? tasks : [])
    .map((task) => `${task.mode}:${task.phase}:${Number(task.waitUntil) || 0}:${task.enabled === false ? 0 : task.enabled === true ? 1 : ''}:${task.window || ''}`)
    .sort()
    .join('|')
}

export function presentXRuntimeGroups(tasks = []) {
  const byMode = new Map((Array.isArray(tasks) ? tasks : []).map((task) => [task.mode, task]))
  return X_RUNTIME_GROUPS.map((group) => {
    const items = group.modes.map((mode) => {
      const task = byMode.get(mode)
      const phase = task?.phase === 'paused' ? 'waiting' : (task?.phase || 'idle')
      return {
        mode,
        phase,
        priority: Math.max(1, Math.min(10, Number(task?.priority) || defaultXTaskPriority(mode))),
        enabled: typeof task?.enabled === 'boolean' ? task.enabled : undefined,
        window: isXScheduleWindow(task?.window) ? task.window : '',
        label: X_RUNTIME_MODE_LABELS[mode] || mode,
        updatedAt: Number(task?.updatedAt) || 0,
        detail: String(task?.detail || ''),
        waitUntil: Number(task?.waitUntil) || 0,
      }
    })
    const phase = items.some((item) => item.phase === 'running') ? 'running'
      : items.some((item) => item.phase === 'waiting' || item.phase === 'starting') ? 'waiting'
        : items.some((item) => item.phase === 'stopping') ? 'stopping'
          : items.some((item) => item.phase === 'unknown') ? 'unknown'
            : 'idle'
    return { id: group.id, label: group.label, phase, tasks: items }
  })
}

export const X_REMOTE_COMMANDS = Object.freeze(['flow-start', 'flow-pause', 'task-start', 'task-stop', 'ext-update', 'schedule-set'])
export const X_REMOTE_COMMAND_MODES = Object.freeze([...X_RUNTIME_MODES])
const X_COMMAND_STATUSES = new Set(['pending', 'claimed', 'done', 'failed', 'expired'])
const X_COMMAND_EXPIRE_MS = 30 * 60 * 1000

export function createXRemoteCommandId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return `cmd-${Date.now()}-${Math.random().toString(16).slice(2, 12)}`
}

export function normalizeXRemoteCommand(raw) {
  const command = String(raw?.command || '')
  const mode = String(raw?.mode || '')
  if (!X_REMOTE_COMMANDS.includes(command)) return null
  if ((command === 'task-start' || command === 'task-stop') && !X_RUNTIME_MODES.has(mode)) return null
  if ((command === 'flow-start' || command === 'flow-pause' || command === 'ext-update' || command === 'schedule-set') && mode) return null
  if (command === 'schedule-set') {
    const payload = normalizeXScheduleConfig(raw.payload)
    if (!payload) return null
    return { command, mode: '', payload }
  }
  return { command, mode: command.startsWith('task-') ? mode : '' }
}

export function normalizeXCommandResults(raw, now = Date.now()) {
  if (!Array.isArray(raw)) return []
  return raw.slice(0, 20).map((item) => {
    const id = String(item?.id || '')
    const status = String(item?.status || '')
    if (!ID_RE.test(id) || !['done', 'failed'].includes(status)) return null
    return { id, status, result: cleanText(item?.result, 160), finishedAt: now }
  }).filter(Boolean)
}

export async function enqueueXRemoteCommand(db, { deviceId, command, mode = '', payload = null }, now = Date.now()) {
  const device = String(deviceId || '')
  const normalized = normalizeXRemoteCommand({ command, mode, payload })
  if (!ID_RE.test(device) || !normalized) return { ok: false, error: 'INVALID_COMMAND' }
  if (normalized.command === 'ext-update') {
    // Keep one outstanding update per device, including concurrent clicks/tabs.
    await db.prepare(
      `UPDATE x_extension_commands SET status = 'expired', finished_at = ?
       WHERE device_id = ? AND command = 'ext-update' AND status IN ('pending', 'claimed') AND created_at <= ?`,
    ).bind(now, device, now - 120000).run()
    const updateId = createXRemoteCommandId()
    await db.prepare(
      `INSERT INTO x_extension_commands (id, device_id, command, mode, status, result, created_at)
       SELECT ?, ?, 'ext-update', '', 'pending', '', ?
       WHERE NOT EXISTS (SELECT 1 FROM x_extension_commands
         WHERE device_id = ? AND command = 'ext-update' AND status IN ('pending', 'claimed'))`,
    ).bind(updateId, device, now, device).run()
    const active = await db.prepare(
      `SELECT id, created_at FROM x_extension_commands
       WHERE device_id = ? AND command = 'ext-update' AND status IN ('pending', 'claimed')
       ORDER BY created_at DESC LIMIT 1`,
    ).bind(device).first()
    return { ok: true, id: active?.id || updateId, command: normalized.command, mode: '', createdAt: Number(active?.created_at) || now }
  }
  if (normalized.command === 'schedule-set') {
    const stored = JSON.stringify(normalized.payload)
    if (stored.length > 4000) return { ok: false, error: 'INVALID_COMMAND' }
    const scheduleId = createXRemoteCommandId()
    await db.prepare(
      `INSERT INTO x_extension_commands (id, device_id, command, mode, status, result, created_at)
       VALUES (?, ?, 'schedule-set', ?, 'pending', '', ?)`,
    ).bind(scheduleId, device, stored, now).run()
    return { ok: true, id: scheduleId, command: 'schedule-set', mode: '', createdAt: now }
  }
  const id = createXRemoteCommandId()
  await db.prepare(
    `INSERT INTO x_extension_commands (id, device_id, command, mode, status, result, created_at)
     VALUES (?, ?, ?, ?, 'pending', '', ?)`,
  ).bind(id, device, normalized.command, normalized.mode, now).run()
  return { ok: true, id, command: normalized.command, mode: normalized.mode, createdAt: now }
}

export async function claimPendingXCommands(db, deviceId, now = Date.now()) {
  const device = String(deviceId || '')
  if (!ID_RE.test(device)) return []
  const cutoff = now - X_COMMAND_EXPIRE_MS
  try {
    await db.prepare(
      `UPDATE x_extension_commands SET status = 'expired', finished_at = ?
       WHERE device_id = ? AND status = 'pending' AND created_at < ?`,
    ).bind(now, device, cutoff).run()
    const pending = await db.prepare(
      `SELECT id, command, mode, created_at FROM x_extension_commands
       WHERE device_id = ? AND status = 'pending'
       ORDER BY created_at ASC LIMIT 8`,
    ).bind(device).all()
    const rows = pending?.results || []
    for (const row of rows) {
      await db.prepare(
        `UPDATE x_extension_commands SET status = 'claimed', claimed_at = ? WHERE id = ? AND status = 'pending'`,
      ).bind(now, row.id).run()
    }
    return rows.map((row) => ({
      id: String(row.id || ''),
      command: String(row.command || ''),
      mode: String(row.mode || ''),
      createdAt: Number(row.created_at) || 0,
    }))
  } catch (error) {
    if (/no such table/i.test(String(error?.message || error))) return []
    throw error
  }
}

export async function finishXCommandResults(db, deviceId, results, now = Date.now()) {
  const device = String(deviceId || '')
  if (!ID_RE.test(device) || !results.length) return 0
  let finished = 0
  for (const item of results) {
    const result = await db.prepare(
      `UPDATE x_extension_commands
       SET status = ?, result = ?, finished_at = ?
       WHERE id = ? AND device_id = ? AND status IN ('pending', 'claimed')`,
    ).bind(item.status, item.result, item.finishedAt || now, item.id, device).run()
    if (Number(result?.meta?.changes || 0) > 0) finished += 1
  }
  return finished
}

export async function readRecentXCommands(db, deviceIds = [], now = Date.now()) {
  const ids = [...new Set((deviceIds || []).map((id) => String(id || '')).filter((id) => ID_RE.test(id)))].slice(0, 30)
  if (!ids.length) return []
  try {
    const placeholders = ids.map(() => '?').join(',')
    const result = await db.prepare(
      `SELECT id, device_id, command, mode, status, result, created_at, claimed_at, finished_at
       FROM x_extension_commands
       WHERE device_id IN (${placeholders}) AND created_at >= ?
       ORDER BY created_at DESC LIMIT 120`,
    ).bind(...ids, now - 24 * 60 * 60 * 1000).all()
    return (result?.results || []).map((row) => ({
      id: String(row.id || ''),
      deviceId: String(row.device_id || ''),
      command: String(row.command || ''),
      mode: row.command === 'schedule-set' ? '' : String(row.mode || ''),
      modeLabel: row.command === 'schedule-set' ? '排班' : (X_RUNTIME_MODE_LABELS[row.mode] || ''),
      status: X_COMMAND_STATUSES.has(row.status) ? row.status : 'pending',
      result: String(row.result || ''),
      createdAt: Number(row.created_at) || 0,
      claimedAt: Number(row.claimed_at) || 0,
      finishedAt: Number(row.finished_at) || 0,
    }))
  } catch (error) {
    if (/no such table/i.test(String(error?.message || error))) return []
    throw error
  }
}

function normalizeDailyCount(value, { optional = false } = {}) {
  if (optional && value === undefined) return 0
  if (typeof value !== 'number') return null
  if (!Number.isSafeInteger(value) || value < 0 || value > 100000) return null
  return value
}

export function normalizeXDailyReport(raw, now = Date.now()) {
  const date = String(raw?.date || '')
  const today = shanghaiDateKey(now)
  const oldest = shanghaiDateKey(now - 365 * 24 * 60 * 60 * 1000)
  const parsedDate = Date.parse(`${date}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < oldest || date > today || !Number.isFinite(parsedDate) || new Date(parsedDate).toISOString().slice(0, 10) !== date) return null
  const counts = {}
  for (const field of ['comments', 'likes', 'follows', 'unfollows', 'followBacks', 'posts', 'prunes', 'replyPrunes']) {
    const value = normalizeDailyCount(raw?.counts?.[field], { optional: field === 'posts' || field === 'prunes' || field === 'replyPrunes' })
    if (value === null) return null
    counts[field] = value
  }
  for (const field of ['timelineComments', 'notificationComments', 'kolComments', 'communityShares']) {
    const value = normalizeDailyCount(raw?.counts?.[field], { optional: true })
    if (value === null) return null
    counts[field] = value
  }
  const split = counts.timelineComments + counts.notificationComments + counts.kolComments
  if (split > 0) counts.comments = Math.max(counts.comments, split)
  return { date, accountHandle: cleanHandle(raw.accountHandle), counts }
}

function platformAccount(platform, value) {
  const handle = cleanHandle(value, platform === 'x' ? 40 : 80)
  return platform !== 'x' && /^(unknown|null|undefined|0)$/.test(handle) ? '' : handle
}

// 在 LIMIT 前按账号取最新设备，避免旧匿名记录和重复安装挤掉其他账号。
function accountDeviceSql(attention, filter = '') {
  return `SELECT id, platform, extension_version, account_handle, last_seen_at, created_at${attention ? ', attention' : ''}
  FROM (
    SELECT *, ROW_NUMBER() OVER (
      PARTITION BY lower(trim(account_handle)) ORDER BY last_seen_at DESC, id
    ) AS position
    FROM community_action_devices
    WHERE platform = ?${filter} AND lower(trim(account_handle)) NOT IN ('', 'default', 'unknown', 'null', 'undefined', '0')
  ) WHERE position = 1 ORDER BY last_seen_at DESC LIMIT ?`
}
const ACCOUNT_DEVICES_SQL = accountDeviceSql(true)

function visibleDevices(devices, platform) {
  if (platform === 'x') return devices
  const latest = new Map()
  for (const row of devices) {
    const source = platform || row.platform
    if (source === 'x') {
      latest.set(row, row)
      continue
    }
    const handle = platformAccount(source, row.account_handle || row.accountHandle)
    if (!handle) continue
    const key = source + ':' + handle
    const previous = latest.get(key)
    if (!previous || Number(row.last_seen_at || row.lastSeenAt) > Number(previous.last_seen_at || previous.lastSeenAt)) latest.set(key, row)
  }
  return [...latest.values()]
}

export function presentCommunityActionCenter({ devices = [], counts = [], recent = [], now = Date.now() } = {}) {
  const countMap = new Map()
  for (const row of counts) {
    countMap.set(`${row.platform}:${row.task}:${row.result}`, Number(row.count) || 0)
  }
  const tasks = COMMUNITY_ACTION_TASKS.map((task) => {
    const success = countMap.get(`${task.platform}:${task.task}:success`) || 0
    const failed = countMap.get(`${task.platform}:${task.task}:failed`) || 0
    const skipped = countMap.get(`${task.platform}:${task.task}:skipped`) || 0
    const limited = countMap.get(`${task.platform}:${task.task}:limited`) || 0
    return { ...task, success, failed, skipped, limited }
  })
  const onlineCutoff = now - COMMUNITY_ACTION_ONLINE_MS
  return {
    tasks,
    todaySuccess: tasks.reduce((sum, task) => sum + task.success, 0),
    devices: visibleDevices(devices).map((row) => {
      const lastSeenAt = Number(row.last_seen_at || row.lastSeenAt) || 0
      return {
        id: String(row.id || ''),
        platform: COMMUNITY_ACTION_PLATFORMS.includes(row.platform) ? row.platform : 'x',
        extensionVersion: String(row.extension_version || row.extensionVersion || ''),
        accountHandle: String(row.account_handle || row.accountHandle || ''),
        lastSeenAt,
        createdAt: Number(row.created_at || row.createdAt) || 0,
        online: lastSeenAt >= onlineCutoff,
        attention: normalizeCommunityAttention(row.attention),
      }
    }),
    recent: recent.map((row) => ({
      id: String(row.id || ''),
      deviceId: String(row.device_id || row.deviceId || ''),
      platform: COMMUNITY_ACTION_PLATFORMS.includes(row.platform) ? row.platform : 'x',
      task: String(row.task || ''),
      taskLabel: communityActionTaskLabel(row.platform, row.task),
      result: String(row.result || ''),
      targetId: String(row.target_id || row.targetId || ''),
      accountHandle: String(row.account_handle || row.accountHandle || ''),
      errorCode: String(row.error_code || row.errorCode || ''),
      extensionVersion: String(row.extension_version || row.extensionVersion || ''),
      occurredAt: Number(row.occurred_at || row.occurredAt) || 0,
    })),
    links: COMMUNITY_ACTION_LINKS,
  }
}

export async function recordCommunityActionReport(db, report, now = Date.now()) {
  const normalized = normalizeCommunityActionReport(report, now)
  if (!normalized.ok) return normalized
  if (report?.dailyReport && !normalized.dailyReport) return { ok: false, error: 'INVALID_DAILY_REPORT' }
  if (report?.runtime && !normalized.runtime) return { ok: false, error: 'INVALID_RUNTIME' }
  if (normalized.platform !== 'x' && !normalized.accountHandle && !normalized.events.length && !normalized.attention) {
    return { ok: true, accepted: 0, skipped: true }
  }
  // 退出后只能标记同平台已有设备，不为匿名心跳建档或更换设备所属账号。
  if (normalized.platform !== 'x' && !normalized.accountHandle && normalized.attention) {
    await db.prepare(`UPDATE community_action_devices SET attention = ?, last_seen_at = ?
      WHERE id = ? AND platform = ? AND account_handle != ''`)
      .bind(normalized.attention, now, normalized.deviceId, normalized.platform).run()
  }
  if (normalized.platform === 'x' || normalized.accountHandle) {
    const legacyUpsert = async () => {
      await db.prepare(
        `INSERT INTO community_action_devices
          (id, platform, extension_version, account_handle, last_seen_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           platform = excluded.platform,
           extension_version = excluded.extension_version,
           account_handle = CASE
             WHEN excluded.account_handle != '' THEN excluded.account_handle
             ELSE community_action_devices.account_handle
           END,
           last_seen_at = excluded.last_seen_at
         WHERE community_action_devices.last_seen_at <= ?
            OR community_action_devices.platform != excluded.platform
            OR community_action_devices.extension_version != excluded.extension_version
            OR (excluded.account_handle != '' AND community_action_devices.account_handle != excluded.account_handle)`,
      ).bind(
        normalized.deviceId,
        normalized.platform,
        normalized.extensionVersion,
        normalized.accountHandle,
        now,
        now,
        now - COMMUNITY_ACTION_HEARTBEAT_WRITE_MS,
      ).run()
    }
    try {
      await db.prepare(
        `INSERT INTO community_action_devices
          (id, platform, extension_version, account_handle, last_seen_at, created_at, attention)
         VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, ''))
         ON CONFLICT(id) DO UPDATE SET
           platform = excluded.platform,
           extension_version = excluded.extension_version,
           account_handle = CASE
             WHEN excluded.account_handle != '' THEN excluded.account_handle
             ELSE community_action_devices.account_handle
           END,
           attention = CASE WHEN ? IS NOT NULL THEN ? ELSE community_action_devices.attention END,
           last_seen_at = excluded.last_seen_at
         WHERE community_action_devices.last_seen_at <= ?
            OR community_action_devices.platform != excluded.platform
            OR community_action_devices.extension_version != excluded.extension_version
            OR (excluded.account_handle != '' AND community_action_devices.account_handle != excluded.account_handle)
            OR community_action_devices.attention != COALESCE(?, community_action_devices.attention)`,
      ).bind(
        normalized.deviceId,
        normalized.platform,
        normalized.extensionVersion,
        normalized.accountHandle,
        now,
        now,
        normalized.attention,
        normalized.attention,
        normalized.attention,
        now - COMMUNITY_ACTION_HEARTBEAT_WRITE_MS,
        normalized.attention,
      ).run()
    } catch (error) {
      if (!/no such column: attention/i.test(String(error?.message || error))) throw error
      await legacyUpsert()
    }
  }

  if (normalized.accountProfile) {
    const profile = normalized.accountProfile
    try {
      await db.prepare(
        `INSERT INTO community_account_profiles
          (platform, account_handle, display_name, profile_url, avatar_url, bio, followers, following, observed_at, updated_at, followers_approximate, following_approximate)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(platform, account_handle) DO UPDATE SET
           display_name = CASE WHEN excluded.display_name != '' THEN excluded.display_name ELSE community_account_profiles.display_name END,
           profile_url = CASE WHEN excluded.profile_url != '' THEN excluded.profile_url ELSE community_account_profiles.profile_url END,
           avatar_url = CASE WHEN excluded.avatar_url != '' THEN excluded.avatar_url ELSE community_account_profiles.avatar_url END,
           bio = CASE WHEN excluded.bio != '' THEN excluded.bio ELSE community_account_profiles.bio END,
           followers = CASE WHEN excluded.followers IS NOT NULL THEN excluded.followers ELSE community_account_profiles.followers END,
           following = CASE WHEN excluded.following IS NOT NULL THEN excluded.following ELSE community_account_profiles.following END,
           observed_at = excluded.observed_at,
           updated_at = excluded.updated_at,
           followers_approximate = CASE WHEN excluded.followers IS NOT NULL THEN excluded.followers_approximate ELSE community_account_profiles.followers_approximate END,
           following_approximate = CASE WHEN excluded.following IS NOT NULL THEN excluded.following_approximate ELSE community_account_profiles.following_approximate END`,
      ).bind(
        profile.platform, profile.accountHandle, profile.displayName, profile.profileUrl, profile.avatarUrl, profile.bio,
        profile.followers, profile.following, profile.observedAt, now,
        profile.followersApproximate === true ? 1 : 0, profile.followingApproximate === true ? 1 : 0,
      ).run()
    } catch (error) {
      // 0172 / 0178 尚未执行时不阻塞原有心跳回执。
      if (!/no such table|no such column/i.test(String(error?.message || error))) throw error
    }
  }

  // Existing device snapshots also carry the platform-local pool summary.
  // Non-X heartbeats never accept X runtime details or remote commands.
  const snapshot = normalized.runtime || (normalized.platform !== 'x' && normalized.pool
    ? { phase: 'profile-pool', tasks: [] } : null)
  if (snapshot) {
    try {
      const previous = await db.prepare(
        'SELECT flow_phase, tasks_json, reported_at, account_handle FROM x_extension_runtime WHERE device_id = ?',
      ).bind(normalized.deviceId).first()
      let previousTasks = []
      let previousSchedule = null
      let previousPool = null
      let malformedSnapshot = false
      try {
        const parsed = JSON.parse(previous?.tasks_json || '[]')
        previousTasks = Array.isArray(parsed) ? parsed : parsed.tasks
        previousSchedule = parsed.schedule
        if (previous?.account_handle === normalized.accountHandle && parsed.poolPlatform === normalized.platform) {
          previousPool = normalizePoolReport(normalized.platform, parsed.pool, now)
        }
      } catch { malformedSnapshot = true }
      // A command response or a large event batch may omit the pool. Never
      // transfer it between accounts or let a late response turn back the clock.
      const pool = previousPool && (!normalized.pool || previousPool.at > normalized.pool.at)
        ? previousPool : normalized.pool
      const poolKey = value => value ? JSON.stringify([value.strategy, value.tasks]) : ''
      const nextSnapshot = {
        ...(pool ? { poolPlatform: normalized.platform, pool } : {}),
        tasks: snapshot.tasks,
        localUpdate: snapshot.localUpdate || null,
        schedule: snapshot.schedule || null,
      }
      const scheduleKey = (snapshot) => snapshot ? `${Boolean(snapshot.enabled)}:${snapshot.current || ''}:${snapshot.next?.mode || ''}:${Number(snapshot.next?.readyAt) || 0}:${(snapshot.rules || []).map((rule) => `${rule.mode}:${rule.enabled ? 1 : 0}:${rule.window}:${rule.priority}`).join(',')}` : ''
      const stateChanged = (previous?.account_handle || '') !== normalized.accountHandle
        || malformedSnapshot || previous?.flow_phase !== snapshot.phase
        || poolKey(previousPool) !== poolKey(pool)
        || runtimeStateKey(previousTasks) !== runtimeStateKey(snapshot.tasks)
        || scheduleKey(previousSchedule) !== scheduleKey(snapshot.schedule)
      if (!previous || stateChanged || Number(previous.reported_at) <= now - COMMUNITY_ACTION_HEARTBEAT_WRITE_MS) await db.prepare(
        `INSERT INTO x_extension_runtime (device_id, account_handle, flow_phase, tasks_json, reported_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(device_id) DO UPDATE SET
           account_handle = CASE WHEN excluded.account_handle != '' THEN excluded.account_handle ELSE x_extension_runtime.account_handle END,
           flow_phase = excluded.flow_phase, tasks_json = excluded.tasks_json, reported_at = excluded.reported_at`,
      ).bind(normalized.deviceId, normalized.accountHandle, snapshot.phase, JSON.stringify(nextSnapshot), now).run()
    } catch (error) {
      if (!/no such table/i.test(String(error?.message || error))) throw error
    }
  }

  let accepted = 0
  // 0159 之前没有 result_id 列：第一次撞到缺列就退回旧列表，回执照常确认，只是不留评论 id。
  let withResultId = true
  for (const event of normalized.events) {
    const values = [
      event.id,
      normalized.deviceId,
      event.platform,
      event.task,
      event.result,
      event.targetId,
      // 补传队列可能跨账号，不能用本轮心跳给历史动作补账号。
      event.accountHandle || (normalized.platform === 'x' ? normalized.accountHandle : ''),
      event.errorCode,
      normalized.extensionVersion,
      event.occurredAt,
      now,
    ]
    let result = null
    if (withResultId) {
      try {
        result = await db.prepare(
          `INSERT OR IGNORE INTO community_action_events
            (id, device_id, platform, task, result, target_id, account_handle, error_code, extension_version, occurred_at, created_at, result_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(...values, event.resultId || '').run()
      } catch (error) {
        if (!/no column named result_id|no such column.*result_id/i.test(String(error?.message || error))) throw error
        withResultId = false
      }
    }
    if (!withResultId) {
      result = await db.prepare(
        `INSERT OR IGNORE INTO community_action_events
          (id, device_id, platform, task, result, target_id, account_handle, error_code, extension_version, occurred_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(...values).run()
    }
    if (event.platform === 'x' && event.context) {
      const context = event.context
      await db.prepare(`INSERT OR IGNORE INTO x_action_context
        (event_id, account_handle, experiment_id, variant, market, source, prompt_hash, body_hash)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(event.id, event.accountHandle || normalized.accountHandle,
        context.experimentId, context.variant, context.market, context.source, context.promptHash, context.bodyHash).run()
    }
    // D1 的 changes 可能计入触发器更新的汇总行，每条回执最多确认一次。
    accepted += Number(result?.meta?.changes || 0) > 0 ? 1 : 0
  }
  // 写入新回执后，同一实例下一次按账号查询就能查到；重复补传不清缓存。
  if (accepted) {
    const cache = monitorAggregateCache.get(db)
    if (cache) {
      for (const [key, entry] of cache) if (entry.value.platform === normalized.platform) cache.delete(key)
    }
  }
  let dailyReportSaved = false
  if (normalized.dailyReport) {
    const daily = normalized.dailyReport
    const base = [
      ['comments', daily.counts.comments], ['likes', daily.counts.likes],
      ['follows', daily.counts.follows], ['unfollows', daily.counts.unfollows],
      ['follow_backs', daily.counts.followBacks], ['posts', daily.counts.posts],
      ['prunes', daily.counts.prunes],
    ]
    const splits = [
      ['timeline_comments', daily.counts.timelineComments],
      ['notification_comments', daily.counts.notificationComments],
      ['kol_comments', daily.counts.kolComments],
    ]
    // community_shares 在 0138 之前不存在，缺列时退到不含它的变体继续写。
    const variants = [
      [...base, ['reply_prunes', daily.counts.replyPrunes], ...splits, ['community_shares', daily.counts.communityShares ?? 0]],
      [...base, ['reply_prunes', daily.counts.replyPrunes], ...splits],
      [...base, ...splits],
      base,
    ]
    let saved = false
    let schemaPending = false
    for (const fields of variants) {
      const columns = fields.map(([column]) => column)
      const sql = `INSERT INTO x_extension_daily_reports
        (device_id, report_date, account_handle, ${columns.join(', ')}, extension_version, uploaded_at)
        VALUES (${Array(columns.length + 5).fill('?').join(', ')})
        ON CONFLICT(device_id, report_date, account_handle) DO UPDATE SET
        ${[...columns, 'extension_version', 'uploaded_at'].map((column) => `${column} = excluded.${column}`).join(', ')}`
      try {
        await db.prepare(sql).bind(
          normalized.deviceId, daily.date, daily.accountHandle,
          ...fields.map(([, value]) => value), normalized.extensionVersion, now,
        ).run()
        saved = true
        dailyReportSaved = columns.includes('reply_prunes') || daily.counts.replyPrunes === 0
        break
      } catch (error) {
        const message = String(error?.message || error)
        if (!/no such column.*(?:reply_prunes|community_shares|timeline_comments|notification_comments|kol_comments)|no column named (?:reply_prunes|community_shares|timeline_comments|notification_comments|kol_comments)/i.test(message)) throw error
        if (/reply_prunes/i.test(message) && daily.counts.replyPrunes > 0) { schemaPending = true; break }
      }
    }
    if (!saved && !schemaPending) throw new Error('DAILY_REPORT_SCHEMA_MISSING')
  }
  let alertsAccepted = 0
  let alertsSaved = false
  if (normalized.alerts.length) {
    try {
      for (const alert of normalized.alerts) {
        await db.prepare(
          `INSERT INTO x_extension_alerts
            (device_id, id, account_handle, task, kind, message, attempts, count, extension_version, occurred_at, received_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(device_id, id) DO UPDATE SET
             message = excluded.message, attempts = excluded.attempts,
             count = MAX(x_extension_alerts.count, excluded.count),
             occurred_at = MAX(x_extension_alerts.occurred_at, excluded.occurred_at),
             extension_version = excluded.extension_version, received_at = excluded.received_at`,
        ).bind(
          normalized.deviceId, alert.id, alert.accountHandle || normalized.accountHandle,
          alert.task, alert.kind, alert.message, alert.attempts, alert.count,
          normalized.extensionVersion, alert.occurredAt, now,
        ).run()
        alertsAccepted += 1
      }
      alertsSaved = true
    } catch (error) {
      // 0155 未执行时只跳过告警，不影响回执与心跳；插件没收到 alertsSaved 会下次重传。
      if (!/no such table/i.test(String(error?.message || error))) throw error
    }
  }
  let outcomesSaved = false
  if (normalized.outcomes) {
    try {
      outcomesSaved = (await recordXOutcomes(db, normalized.outcomes, { deviceId: normalized.deviceId, now })).saved
    } catch (error) {
      // 0159 / 0178 未执行时只跳过回查数据；插件没收到 outcomesSaved 会留到下次重传。
      if (!/no such table|no such column/i.test(String(error?.message || error))) throw error
    }
  }
  let commandsFinished = 0
  try {
    commandsFinished = await finishXCommandResults(db, normalized.deviceId, normalized.commandResults, now)
  } catch (error) {
    if (!/no such table|is not a function/i.test(String(error?.message || error))) throw error
  }
  let commands = []
  try {
    if (normalized.platform === 'x') commands = await claimPendingXCommands(db, normalized.deviceId, now)
  } catch (error) {
    if (!/no such table|is not a function/i.test(String(error?.message || error))) throw error
  }
  return {
    ok: true,
    accepted,
    dailyReportSaved,
    alertsAccepted,
    alertsSaved,
    outcomesSaved,
    commandsFinished,
    commands,
  }
}

const monitorAggregateCache = new WeakMap()

function readMonitorAggregateCache(db, key) {
  const hit = monitorAggregateCache.get(db)?.get(key)
  if (!hit || hit.expiresAt <= Date.now()) return null
  return hit.value
}

function writeMonitorAggregateCache(db, key, value) {
  let bucket = monitorAggregateCache.get(db)
  if (!bucket) {
    bucket = new Map()
    monitorAggregateCache.set(db, bucket)
  }
  if (bucket.size > 24) bucket.delete(bucket.keys().next().value)
  bucket.set(key, { expiresAt: Date.now() + MONITOR_AGGREGATE_TTL_MS, value })
}

function nonXPlatforms() {
  return COMMUNITY_ACTION_PLATFORMS.filter((platform) => platform !== 'x')
}

async function readLatestNonXRows(db, sql, limit, orderColumn) {
  const parts = await Promise.all(nonXPlatforms().map((platform) => db.prepare(sql).bind(platform, limit).all()))
  return parts
    .flatMap((result) => result?.results || [])
    .sort((left, right) => (Number(right?.[orderColumn]) || 0) - (Number(left?.[orderColumn]) || 0))
    .slice(0, limit)
}

export async function readCommunityActionCenter(db, now = Date.now()) {
  const [devices, recent] = await Promise.all([
    readLatestNonXRows(
      db,
      ACCOUNT_DEVICES_SQL,
      20,
      'last_seen_at',
    ),
    readLatestNonXRows(
      db,
      `SELECT id, device_id, platform, task, result, target_id, account_handle, error_code, extension_version, occurred_at
       FROM community_action_events
       WHERE platform = ?
       ORDER BY occurred_at DESC
       LIMIT ?`,
      COMMUNITY_ACTION_RECENT_LIMIT,
      'occurred_at',
    ),
  ])
  return presentCommunityActionCenter({ devices, recent, now })
}

// 非 X 插件只上传回执。按实际执行账号和任务归类，未确认成功的动作不产生日报。
const RECEIPT_METRICS = {
  comment: 'comments', like: 'likes', follow: 'follows', post: 'posts', article: 'articleDrafts',
  checkin: 'checkins', broadcast: 'broadcasts', star: 'stars', issue: 'issues',
}

function dailyReportsFromReceipts(platform, rows) {
  const byAccount = new Map()
  for (const row of rows) {
    const handle = platformAccount(platform, row.account_handle)
    if (!handle || row.result !== 'success' || !taskFor(platform, row.task)) continue
    const metric = RECEIPT_METRICS[taxonomy.taskFamily(platform, row.task)?.id]
    if (!metric) continue
    const report = byAccount.get(handle) || { accountHandle: handle, source: 'receipts', lastEventAt: 0 }
    report[metric] = (report[metric] || 0) + Number(row.count)
    report.lastEventAt = Math.max(report.lastEventAt, Number(row.last_event_at))
    byAccount.set(handle, report)
  }
  return [...byAccount.values()].sort((a, b) => b.lastEventAt - a.lastEventAt || a.accountHandle.localeCompare(b.accountHandle))
}

function dailyReportCountsFromRow(row) {
  const timelineComments = Number(row.timeline_comments) || 0
  const notificationComments = Number(row.notification_comments) || 0
  const kolComments = Number(row.kol_comments) || 0
  const split = timelineComments + notificationComments + kolComments
  const comments = Math.max(Number(row.comments) || 0, split)
  return {
    comments,
    timelineComments,
    notificationComments,
    kolComments,
    likes: Number(row.likes) || 0,
    follows: Number(row.follows) || 0,
    unfollows: Number(row.unfollows) || 0,
    followBacks: Number(row.follow_backs) || 0,
    posts: Number(row.posts) || 0,
    prunes: Number(row.prunes) || 0,
    replyPrunes: Number(row.reply_prunes) || 0,
    communityShares: Number(row.community_shares) || 0,
  }
}

export async function readCommunityActionHistory(db, { accountHandle = '', now = Date.now() } = {}) {
  const handle = cleanHandle(accountHandle)
  if (!handle) return { ok: false, error: 'ACCOUNT_REQUIRED' }
  const oldest = now - COMMUNITY_ACTION_HISTORY_DAYS * 24 * 60 * 60 * 1000
  const historySql = `SELECT report_date, account_handle, comments, likes, follows, unfollows, follow_backs, posts, prunes, reply_prunes,
      timeline_comments, notification_comments, kol_comments, community_shares, uploaded_at
     FROM x_extension_daily_reports
     WHERE account_handle = ?
     ORDER BY report_date DESC, uploaded_at DESC
     LIMIT ?`
  const withoutCommunity = historySql.replace('community_shares,', '0 AS community_shares,')
  const historyVariants = [
    historySql,
    withoutCommunity,
    withoutCommunity.replace('reply_prunes,', '0 AS reply_prunes,'),
    withoutCommunity.replace('reply_prunes,', '0 AS reply_prunes,').replace('timeline_comments, notification_comments, kol_comments,', '0 AS timeline_comments, 0 AS notification_comments, 0 AS kol_comments,'),
    withoutCommunity.replace('prunes, reply_prunes,', '0 AS prunes, 0 AS reply_prunes,').replace('timeline_comments, notification_comments, kol_comments,', '0 AS timeline_comments, 0 AS notification_comments, 0 AS kol_comments,'),
  ]
  let daily
  for (const sql of historyVariants) {
    try {
      daily = await db.prepare(sql).bind(handle, COMMUNITY_ACTION_HISTORY_DAILY_LIMIT).all()
      break
    } catch (error) {
      if (!/no such column.*(?:community_shares|reply_prunes|timeline_comments|notification_comments|kol_comments|prunes)|no column named (?:community_shares|reply_prunes|timeline_comments|notification_comments|kol_comments|prunes)/i.test(String(error?.message || error))) throw error
    }
  }
  if (!daily) throw new Error('DAILY_REPORT_SCHEMA_MISSING')
  const events = await db.prepare(
    `SELECT id, task, result, target_id, account_handle, error_code, occurred_at
     FROM community_action_events
     WHERE platform = 'x' AND account_handle = ? AND occurred_at >= ?
     ORDER BY occurred_at DESC
     LIMIT ?`,
  ).bind(handle, oldest, COMMUNITY_ACTION_HISTORY_EVENT_LIMIT).all()
  return {
    ok: true,
    accountHandle: handle,
    dailyReports: (daily?.results || []).map((row) => ({
      date: String(row.report_date || ''), accountHandle: String(row.account_handle || handle),
      counts: dailyReportCountsFromRow(row),
      eventIds: [], updatedAt: Number(row.uploaded_at) || 0, uploadedAt: Number(row.uploaded_at) || 0,
    })),
    events: (events?.results || []).map((row) => ({
      id: String(row.id || ''), task: String(row.task || ''), result: String(row.result || ''),
      targetId: String(row.target_id || ''), accountHandle: String(row.account_handle || handle),
      errorCode: String(row.error_code || ''), occurredAt: Number(row.occurred_at) || 0,
    })),
  }
}

export const X_MONITOR_EVENT_PAGE_SIZE = 20
export const X_MONITOR_REPORT_PAGE_SIZE = 20
export const X_MONITOR_TREND_DAYS = 14
/** 按账号看趋势时只能扫 events；比全站 daily_counts 更贵，窗口收短。 */
export const X_MONITOR_ACCOUNT_TREND_DAYS = 7

export function buildXMonitorTrend(rows, endDate, platform = 'x', dayCount = X_MONITOR_TREND_DAYS) {
  const daysWanted = Math.max(1, Math.min(31, Number(dayCount) || X_MONITOR_TREND_DAYS))
  const end = Date.parse(`${endDate}T00:00:00Z`)
  const days = Array.from({ length: daysWanted }, (_, index) => {
    const date = new Date(end - (daysWanted - 1 - index) * 86400000).toISOString().slice(0, 10)
    return { date, success: 0, failed: 0, skipped: 0, limited: 0, tasks: {} }
  })
  const byDate = new Map(days.map((day) => [day.date, day]))
  for (const row of rows) {
    const day = byDate.get(String(row.date || ''))
    if (!day || !COMMUNITY_ACTION_RESULTS.includes(row.result) || !taskFor(platform, row.task)) continue
    const count = Number(row.count) || 0
    day[row.result] += count
    if (!day.tasks[row.task]) day.tasks[row.task] = { success: 0, failed: 0, skipped: 0, limited: 0 }
    day.tasks[row.task][row.result] += count
  }
  return days
}

export function xMonitorDateRange(date, now = Date.now()) {
  const selectedDate = String(date || shanghaiDateKey(now))
  const minDate = shanghaiDateKey(now - 365 * 24 * 60 * 60 * 1000)
  const maxDate = shanghaiDateKey(now)
  const parsed = Date.parse(`${selectedDate}T00:00:00+08:00`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(selectedDate) || !Number.isFinite(parsed) ||
    shanghaiDateKey(parsed) !== selectedDate ||
    selectedDate < minDate || selectedDate > maxDate) return null
  return { selectedDate, minDate, maxDate, start: parsed, end: parsed + 24 * 60 * 60 * 1000 }
}

export function resolveMonitorAccountHandle(platform, accountHandle = '') {
  const handle = cleanHandle(accountHandle, platform === 'x' ? 40 : 80)
  if (handle === '__all__') return ''
  if (platform === 'x') return handle || DEFAULT_X_MONITOR_ACCOUNT
  return handle
}

export function compareMonitorAccountHandles(left, right) {
  const a = cleanHandle(left, 80)
  const b = cleanHandle(right, 80)
  const rank = (handle) => {
    const index = X_MONITOR_ACCOUNT_ORDER.findIndex((item) => item.toLowerCase() === handle)
    return index === -1 ? X_MONITOR_ACCOUNT_ORDER.length : index
  }
  return rank(a) - rank(b) || a.localeCompare(b)
}

export function sortMonitorDevices(devices = []) {
  return [...devices].sort((left, right) => {
    const byAccount = compareMonitorAccountHandles(left?.accountHandle, right?.accountHandle)
    if (byAccount) return byAccount
    return String(left?.id || '').localeCompare(String(right?.id || ''))
  })
}

export function presentExtensionMonitor({ platform = 'x', devices = [], runtimes = [], recentEvents = [], events = [], taskCounts = [], trendRows = [], dailyReports = [], accountProfiles = [], eventTotal = 0, reportTotal = 0, dateRange, offset = 0, reportOffset = 0, now = Date.now(), migrationRequired = false, dailyMigrationRequired = false, countsMigrationRequired = false, accountHandle = '', accounts = [], trendDays = X_MONITOR_TREND_DAYS } = {}) {
  const runtimeByDevice = new Map(runtimes.map((row) => [row.device_id, row]))
  const countsByTask = new Map()
  for (const row of taskCounts) {
    if (!countsByTask.has(row.task)) countsByTask.set(row.task, { success: 0, failed: 0, skipped: 0, limited: 0 })
    if (COMMUNITY_ACTION_RESULTS.includes(row.result)) countsByTask.get(row.task)[row.result] += Number(row.count) || 0
  }
  const recentByOwner = new Map()
  for (const row of recentEvents) {
    const key = platform === 'x' ? row.device_id : platformAccount(platform, row.account_handle)
    if (!key) continue
    if (!recentByOwner.has(key)) recentByOwner.set(key, [])
    recentByOwner.get(key).push(row)
  }
  const items = visibleDevices(devices, platform).map((row) => {
    const runtime = runtimeByDevice.get(row.id)
    const lastSeenAt = Number(row.last_seen_at) || 0
    const online = lastSeenAt >= now - COMMUNITY_ACTION_ONLINE_MS
    const recent = recentByOwner.get(platform === 'x' ? row.id : platformAccount(platform, row.account_handle)) || []
    const parsedRuntime = parseXRuntimeTasksJson(runtime?.tasks_json || '[]')
    const tasks = Array.isArray(parsedRuntime.tasks) ? parsedRuntime.tasks : []
    const schedule = platform === 'x' ? normalizeXScheduleSnapshot(parsedRuntime.schedule, now) : null
    const telemetry = Boolean(runtime && Number(runtime.reported_at) >= now - COMMUNITY_ACTION_ONLINE_MS)
    const activeTasks = tasks.filter((task) => ['running', 'paused', 'waiting', 'stopping', 'starting'].includes(task.phase))
    const phase = !online ? 'offline' : platform !== 'x' ? 'online' : !telemetry ? 'unknown' : activeTasks.some((task) => task.phase === 'running') ? 'running' : activeTasks.some((task) => task.phase === 'starting') || (schedule?.enabled && schedule.current) || runtime.flow_phase === 'paused' || activeTasks.some((task) => task.phase === 'paused' || task.phase === 'waiting') ? 'paused' : runtime.flow_phase === 'stopping' ? 'stopping' : 'idle'
    const withLabel = (event) => event ? {
      ...event,
      taskLabel: communityActionTaskLabel(platform, event.task),
      occurredAt: Number(event.occurred_at ?? event.occurredAt) || 0,
    } : null
    const lastAction = withLabel(recent[0])
    const lastFailure = withLabel(recent.find((event) => event.result === 'failed' || event.result === 'limited'))
    const groups = platform === 'x' && telemetry ? presentXRuntimeGroups(tasks) : []
    const face = presentXTaskFace(phase === 'offline' ? 'idle' : phase === 'unknown' && !telemetry ? 'unknown' : phase)
    const facing = groups.reduce((counts, group) => {
      for (const task of group.tasks) {
        const taskFace = presentXTaskFace(task.phase)
        counts[taskFace.key] += 1
      }
      return counts
    }, { running: 0, waiting: 0, needs: 0, stopped: 0 })
    const extensionVersion = row.extension_version || ''
    return {
      id: row.id, accountHandle: row.account_handle || runtime?.account_handle || '', extensionVersion,
      attention: normalizeCommunityAttention(row.attention),
      localUpdate: parsedRuntime.localUpdate || null,
      updateAvailable: platform === 'x' && ['available', 'waiting'].includes(parsedRuntime.localUpdate?.phase),
      lastSeenAt, online, telemetry, phase, face, facing, schedule, tasks, groups, commands: [], lastAction, lastFailure,
    }
  })
  const selectedAccount = platformAccount(platform, accountHandle)
  // Keep every live instance visible; only trends / day details stay account-scoped.
  // Sort by fixed account order so heartbeats cannot reshuffle the list.
  const scopedDevices = sortMonitorDevices(items)
  const accountOptions = [...new Set([
    ...accounts.map((item) => platformAccount(platform, item)).filter(Boolean),
    ...items.map((device) => platformAccount(platform, device.accountHandle)).filter(Boolean),
    ...(platform === 'x' && selectedAccount ? [selectedAccount] : []),
  ])].filter((item) => item.toLowerCase() !== 'default').sort(compareMonitorAccountHandles)
  return { now, platform, migrationRequired, dailyMigrationRequired, countsMigrationRequired, devices: scopedDevices,
    latestExtensionVersion: X_EXTENSION_LATEST_VERSION,
    accountHandle: selectedAccount, accounts: accountOptions,
    accountProfiles: (accountProfiles || []).map((row) => ({
      accountHandle: String(row.account_handle || ''),
      displayName: String(row.display_name || ''),
      profileUrl: String(row.profile_url || ''),
      avatarUrl: String(row.avatar_url || ''),
      bio: String(row.bio || ''),
      followers: row.followers === null || row.followers === undefined ? null : Number(row.followers) || 0,
      following: row.following === null || row.following === undefined ? null : Number(row.following) || 0,
      observedAt: Number(row.observed_at) || 0,
      ...(Number(row.followers_approximate) === 1 ? { followersApproximate: true } : {}),
      ...(Number(row.following_approximate) === 1 ? { followingApproximate: true } : {}),
    })),
    selectedDate: dateRange?.selectedDate || shanghaiDateKey(now), minDate: dateRange?.minDate || shanghaiDateKey(now - 365 * 24 * 60 * 60 * 1000), maxDate: dateRange?.maxDate || shanghaiDateKey(now),
    tasks: COMMUNITY_ACTION_TASKS.filter((task) => task.platform === platform).map((task) => ({ ...task, ...(countsByTask.get(task.task) || { success: 0, failed: 0, skipped: 0, limited: 0 }) })),
    trend: buildXMonitorTrend(trendRows, shanghaiDateKey(now), platform, trendDays),
    dailyReports: platform !== 'x' ? dailyReports : dailyReports.map((row) => ({
      deviceId: String(row.device_id || ''), accountHandle: String(row.account_handle || ''),
      ...dailyReportCountsFromRow(row),
      uploadedAt: Number(row.uploaded_at) || 0,
    })),
    eventTotal, offset, limit: X_MONITOR_EVENT_PAGE_SIZE, reportTotal, reportOffset, reportLimit: X_MONITOR_REPORT_PAGE_SIZE,
    events: events.map((row) => ({
    id: row.id, deviceId: row.device_id, task: row.task, taskLabel: communityActionTaskLabel(platform, row.task),
    result: row.result, errorCode: row.error_code || '', targetId: row.target_id || '', accountHandle: row.account_handle || '', occurredAt: Number(row.occurred_at) || 0,
  })) }
}

export const presentXExtensionMonitor = presentExtensionMonitor

// null 仅供原有后台查询。显式空名单必须拒绝，不能退回全平台日表。
// 入库时 account_handle 已统一小写，直接比较以复用按平台、账号和时间的索引。
function monitorAccountFilter(handles) {
  if (handles === null) return { sql: '', values: [] }
  if (!handles.length) throw new RangeError('ACCOUNT_NOT_PUBLIC')
  const match = handles.length === 1 ? '= ?' : `IN (${handles.map(() => '?').join(', ')})`
  return { sql: ` AND account_handle ${match}`, values: handles }
}

async function readDeviceRowsForMonitor(db, platform, filter) {
  const read = (attention) => {
    if (platform !== 'x') return db.prepare(accountDeviceSql(attention, filter.sql)).bind(platform, ...filter.values, 30).all()
    return db.prepare(`SELECT id, account_handle, extension_version, last_seen_at${attention ? ', attention' : ''}
      FROM community_action_devices WHERE platform = ?${filter.sql} ORDER BY last_seen_at DESC LIMIT 30`).bind(platform, ...filter.values).all()
  }
  try {
    return await read(true)
  } catch (error) {
    if (!/no such column: attention/i.test(String(error?.message || error))) throw error
    return read(false)
  }
}

async function readExtensionMonitorLiveRows(db, platform, now, filter = monitorAccountFilter(null)) {
  const [devicesResult, recentResult] = await Promise.all([
    readDeviceRowsForMonitor(db, platform, filter),
    db.prepare(`SELECT id, device_id, task, result, error_code, account_handle, occurred_at FROM community_action_events
      WHERE platform = ?${filter.sql} AND occurred_at >= ? ORDER BY occurred_at DESC LIMIT 300`)
      .bind(platform, ...filter.values, now - 7 * 24 * 60 * 60 * 1000).all(),
  ])
  let runtimes = []
  let migrationRequired = false
  if (platform === 'x') try {
    const statement = db.prepare(`SELECT device_id, account_handle, flow_phase, tasks_json, reported_at
      FROM x_extension_runtime WHERE flow_phase != 'profile-pool'${filter.sql} ORDER BY reported_at DESC LIMIT 30`)
    const result = await (filter.sql ? statement.bind(...filter.values) : statement).all()
    runtimes = result?.results || []
  } catch (error) {
    if (!/no such table/i.test(String(error?.message || error))) throw error
    migrationRequired = true
  }
  return { devices: devicesResult?.results || [], recentEvents: recentResult?.results || [], runtimes, migrationRequired }
}

export async function readXExtensionLive(db, { now = Date.now() } = {}) {
  return readExtensionLive(db, { platform: 'x', now })
}

function attachDeviceCommands(devices, commands) {
  const byDevice = new Map()
  for (const item of commands) {
    if (!byDevice.has(item.deviceId)) byDevice.set(item.deviceId, [])
    byDevice.get(item.deviceId).push(item)
  }
  return devices.map((device) => ({ ...device, commands: (byDevice.get(device.id) || []).slice(0, 8) }))
}

export async function readExtensionLive(db, { platform = 'x', accountHandle = '', now = Date.now() } = {}) {
  if (!COMMUNITY_ACTION_PLATFORMS.includes(platform)) throw new RangeError('INVALID_PLATFORM')
  const selectedAccount = resolveMonitorAccountHandle(platform, accountHandle)
  const live = await readExtensionMonitorLiveRows(db, platform, now)
  const presented = presentExtensionMonitor({ ...live, platform, accountHandle: selectedAccount, now })
  const commands = platform === 'x' ? await readRecentXCommands(db, presented.devices.map((device) => device.id), now) : []
  return {
    now,
    platform,
    accountHandle: presented.accountHandle,
    accounts: presented.accounts,
    latestExtensionVersion: presented.latestExtensionVersion,
    devices: attachDeviceCommands(presented.devices, commands),
    migrationRequired: live.migrationRequired,
  }
}

export async function readExtensionMonitor(db, { platform = 'x', date, accountHandle = '', showcase = null, offset = 0, reportOffset = 0, now = Date.now() } = {}) {
  if (!COMMUNITY_ACTION_PLATFORMS.includes(platform)) throw new RangeError('INVALID_PLATFORM')
  const dateRange = xMonitorDateRange(date, now)
  if (!dateRange) throw new RangeError('INVALID_DATE')
  const selectedAccount = resolveMonitorAccountHandle(platform, accountHandle || (showcase ? '__all__' : ''))
  const visible = monitorAccountFilter(showcase)
  if (showcase && selectedAccount && !showcase.includes(selectedAccount)) throw new RangeError('ACCOUNT_NOT_PUBLIC')
  const totals = selectedAccount ? monitorAccountFilter([selectedAccount]) : visible
  const safeOffset = Number.isSafeInteger(offset) && offset >= 0 ? offset : 0
  const safeReportOffset = Number.isSafeInteger(reportOffset) && reportOffset >= 0 ? reportOffset : 0
  const [live, eventsResult, accountsResult] = await Promise.all([
    readExtensionMonitorLiveRows(db, platform, now, visible),
    showcase ? null : db.prepare(`SELECT id, device_id, task, result, target_id, error_code, account_handle, occurred_at
      FROM community_action_events WHERE platform = ?${totals.sql} AND occurred_at >= ? AND occurred_at < ?
      ORDER BY occurred_at DESC LIMIT ? OFFSET ?`)
      .bind(platform, ...totals.values, dateRange.start, dateRange.end, X_MONITOR_EVENT_PAGE_SIZE, safeOffset).all(),
    showcase ? null : db.prepare(`SELECT DISTINCT account_handle FROM community_action_devices WHERE platform = ? AND account_handle != '' ORDER BY account_handle LIMIT 40`).bind(platform).all(),
  ])
  let taskCounts = []
  let trendRows = []
  let countsMigrationRequired = false
  const trendDays = selectedAccount ? X_MONITOR_ACCOUNT_TREND_DAYS : X_MONITOR_TREND_DAYS
  const trendEnd = shanghaiDateKey(now)
  const trendStart = new Date(Date.parse(`${trendEnd}T00:00:00Z`) - (trendDays - 1) * 86400000).toISOString().slice(0, 10)
  const trendStartAt = Date.parse(`${trendStart}T00:00:00+08:00`)
  const trendEndAt = Date.parse(`${trendEnd}T00:00:00+08:00`) + 24 * 60 * 60 * 1000
  try {
    if (totals.sql) {
      const cacheKey = JSON.stringify([platform, totals.values, dateRange.start, dateRange.end, trendStartAt, trendEndAt])
      const cached = readMonitorAggregateCache(db, cacheKey)
      if (cached) {
        taskCounts = cached.taskCounts
        trendRows = cached.trendRows
      } else {
        // 同一次扫描供账号日报和任务汇总使用，不能只拿第一页明细计算。
        const receiptFields = platform === 'x' ? '' : ', account_handle, MAX(occurred_at) AS last_event_at'
        const receiptGroup = platform === 'x' ? '' : ', account_handle'
        const [countsResult, trendResult] = await Promise.all([
          db.prepare(`SELECT task, result, COUNT(*) AS count${receiptFields} FROM community_action_events
            WHERE platform = ?${totals.sql} AND occurred_at >= ? AND occurred_at < ? GROUP BY task, result${receiptGroup}`)
            .bind(platform, ...totals.values, dateRange.start, dateRange.end).all(),
          db.prepare(`SELECT date(occurred_at / 1000, 'unixepoch', '+8 hours') AS date, task, result, COUNT(*) AS count FROM community_action_events WHERE platform = ?${totals.sql} AND occurred_at >= ? AND occurred_at < ? GROUP BY date, task, result`).bind(platform, ...totals.values, trendStartAt, trendEndAt).all(),
        ])
        taskCounts = countsResult?.results || []
        trendRows = trendResult?.results || []
        writeMonitorAggregateCache(db, cacheKey, { platform, taskCounts, trendRows })
      }
    } else {
      if (platform !== 'x') {
        const trigger = await db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = 'trg_community_action_daily_counts_insert'`).first()
        const triggerSql = String(trigger?.sql || '')
        if (!triggerSql.includes(`'${platform}'`)) countsMigrationRequired = true
      }
      if (!countsMigrationRequired) {
        const [countsResult, trendResult] = await Promise.all([
          db.prepare(`SELECT task, result, count FROM community_action_daily_counts WHERE platform = ? AND report_date = ?`).bind(platform, dateRange.selectedDate).all(),
          db.prepare(`SELECT report_date AS date, task, result, count FROM community_action_daily_counts WHERE platform = ? AND report_date >= ? AND report_date <= ?`).bind(platform, trendStart, trendEnd).all(),
        ])
        taskCounts = countsResult?.results || []
        trendRows = trendResult?.results || []
      }
    }
  } catch (error) {
    if (!/no such table: community_action_daily_counts/i.test(String(error?.message || error))) throw error
    countsMigrationRequired = true
  }
  let dailyReports = []
  let reportTotal = 0
  let dailyMigrationRequired = false
  if (platform === 'x') {
    const fullFields = 'device_id, account_handle, comments, likes, follows, unfollows, follow_backs, posts, prunes, reply_prunes, timeline_comments, notification_comments, kol_comments, community_shares, uploaded_at'
    const withoutCommunity = fullFields.replace('community_shares,', '0 AS community_shares,')
    const fieldVariants = [
      fullFields,
      withoutCommunity,
      withoutCommunity.replace('reply_prunes,', '0 AS reply_prunes,'),
      withoutCommunity.replace('reply_prunes,', '0 AS reply_prunes,').replace('timeline_comments, notification_comments, kol_comments,', '0 AS timeline_comments, 0 AS notification_comments, 0 AS kol_comments,'),
      withoutCommunity.replace('prunes, reply_prunes,', '0 AS prunes, 0 AS reply_prunes,').replace('timeline_comments, notification_comments, kol_comments,', '0 AS timeline_comments, 0 AS notification_comments, 0 AS kol_comments,'),
      withoutCommunity.replace('posts, prunes, reply_prunes,', '0 AS posts, 0 AS prunes, 0 AS reply_prunes,').replace('timeline_comments, notification_comments, kol_comments,', '0 AS timeline_comments, 0 AS notification_comments, 0 AS kol_comments,'),
    ]
    const reportCountSql = `SELECT COUNT(*) AS total FROM x_extension_daily_reports WHERE report_date = ?${totals.sql}`
    const reportCountBind = [dateRange.selectedDate, ...totals.values]
    // 公开看板汇总展示账号当天的所有设备。只有后台明细按页读取。
    const reportBind = showcase ? reportCountBind : [...reportCountBind, X_MONITOR_REPORT_PAGE_SIZE, safeReportOffset]
    for (const [index, fields] of fieldVariants.entries()) {
      const reportSql = `SELECT ${fields} FROM x_extension_daily_reports WHERE report_date = ?${totals.sql} ORDER BY uploaded_at DESC${showcase ? '' : ' LIMIT ? OFFSET ?'}`
      try {
        const [result, total] = await Promise.all([
          db.prepare(reportSql).bind(...reportBind).all(),
          showcase ? null : db.prepare(reportCountSql).bind(...reportCountBind).first(),
        ])
        dailyReports = result?.results || []
        reportTotal = showcase ? dailyReports.length : Number(total?.total) || 0
        dailyMigrationRequired = index > 0
        break
      } catch (error) {
        const message = String(error?.message || error)
        if (/no such table/i.test(message)) { dailyMigrationRequired = true; break }
        if (!/no such column.*(?:community_shares|reply_prunes|timeline_comments|notification_comments|kol_comments|prunes|posts)|no column named (?:community_shares|reply_prunes|timeline_comments|notification_comments|kol_comments|prunes|posts)/i.test(message)) throw error
        dailyMigrationRequired = true
      }
    }
  } else {
    // 后台全平台日计数没有账号列。只在该视图补查当天的具名成功回执。
    const rows = totals.sql ? taskCounts : (await db.prepare(
      `SELECT account_handle, task, result, COUNT(*) AS count, MAX(occurred_at) AS last_event_at
       FROM community_action_events WHERE platform = ? AND occurred_at >= ? AND occurred_at < ?
       AND account_handle != '' AND result = 'success' GROUP BY account_handle, task, result`,
    ).bind(platform, dateRange.start, dateRange.end).all()).results || []
    const reports = dailyReportsFromReceipts(platform, rows)
    reportTotal = reports.length
    dailyReports = showcase ? reports : reports.slice(safeReportOffset, safeReportOffset + X_MONITOR_REPORT_PAGE_SIZE)
  }
  let accountProfiles = []
  try {
    let result
    try {
      result = await db.prepare(
        `SELECT account_handle, display_name, profile_url,
           COALESCE(avatar_url, '') AS avatar_url, COALESCE(bio, '') AS bio,
           followers, following, observed_at, followers_approximate, following_approximate
         FROM community_account_profiles WHERE platform = ?${visible.sql} ORDER BY observed_at DESC, account_handle LIMIT 40`,
      ).bind(platform, ...visible.values).all()
    } catch (error) {
      if (!/no such column.*(?:followers_approximate|following_approximate)/i.test(String(error?.message || error))) throw error
      result = await db.prepare(
        `SELECT account_handle, display_name, profile_url,
           COALESCE(avatar_url, '') AS avatar_url, COALESCE(bio, '') AS bio,
           followers, following, observed_at
         FROM community_account_profiles WHERE platform = ?${visible.sql} ORDER BY observed_at DESC, account_handle LIMIT 40`,
      ).bind(platform, ...visible.values).all()
    }
    accountProfiles = result?.results || []
  } catch (error) {
    if (!/no such table/i.test(String(error?.message || error))) throw error
  }
  let eventTotal = taskCounts.reduce((sum, row) => sum + (Number(row.count) || 0), 0)
  if (countsMigrationRequired) {
    const total = await db.prepare(`SELECT COUNT(*) AS total FROM community_action_events
      WHERE platform = ?${totals.sql} AND occurred_at >= ? AND occurred_at < ?`)
      .bind(platform, ...totals.values, dateRange.start, dateRange.end).first()
    eventTotal = Number(total?.total) || 0
  }
  const presented = presentExtensionMonitor({
    ...live,
    platform,
    accountHandle: selectedAccount,
    accounts: showcase ?? (accountsResult?.results || []).map((row) => row.account_handle),
    events: eventsResult?.results || [],
    taskCounts,
    trendRows,
    dailyReports,
    accountProfiles,
    eventTotal,
    reportTotal,
    dateRange,
    offset: safeOffset,
    reportOffset: showcase ? 0 : safeReportOffset,
    now,
    dailyMigrationRequired,
    countsMigrationRequired,
    trendDays,
  })
  if (showcase || platform !== 'x') return presented
  const commands = await readRecentXCommands(db, presented.devices.map((device) => device.id), now)
  return { ...presented, devices: attachDeviceCommands(presented.devices, commands) }
}

export async function readXExtensionMonitor(db, options = {}) {
  return readExtensionMonitor(db, { ...options, platform: 'x' })
}
