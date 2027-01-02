import { CONTACT_CHANNELS } from '../../site/contactChannels.js'
import { workbenchPlatform } from './platforms.mjs'
import { compareExtensionVersions } from '../../community/xExtensionVersion.js'

// 插件监控的公开投影：首页要给访客看状态与日历，但不下发设备 ID、目标 ID 与错误码。
// 站长登录时才附带 device_id，用于下发远程指令。
const EVENT_FIELDS = ['task', 'taskLabel', 'result', 'occurredAt']
const REPORT_FIELDS = ['accountHandle', 'comments', 'likes', 'follows', 'followBacks', 'unfollows', 'posts', 'communityShares', 'prunes', 'replyPrunes', 'timelineComments', 'notificationComments', 'kolComments', 'uploadedAt',
  'source', 'lastEventAt', 'articleDrafts', 'checkins', 'broadcasts', 'stars', 'issues']
const PHASES = new Set(['online', 'offline', 'unknown', 'running', 'paused', 'stopping', 'idle'])

function pick(source, fields) {
  if (!source) return null
  return Object.fromEntries(fields.filter((key) => source[key] !== undefined).map((key) => [key, source[key]]))
}

function publicDevice(device, owner) {
  const schedule = device.schedule
    ? { enabled: Boolean(device.schedule.enabled), current: device.schedule.current || null }
    : null
  return {
    ...(owner ? { id: device.id } : {}),
    accountHandle: device.accountHandle || '',
    online: Boolean(device.online),
    telemetry: Boolean(device.telemetry),
    phase: PHASES.has(device.phase) ? device.phase : 'unknown',
    extensionVersion: device.extensionVersion || '',
    attention: device.attention === 'login' || device.attention === 'account-access' ? device.attention : '',
    updateAvailable: Boolean(device.updateAvailable),
    lastSeenAt: Number(device.lastSeenAt) || 0,
    schedule,
    lastAction: pick(device.lastAction, EVENT_FIELDS),
    lastFailure: pick(device.lastFailure, EVENT_FIELDS),
  }
}

const FRAME_FIELDS = ['running', 'waiting', 'needs', 'stopped']
const RULE_FIELDS = ['mode', 'enabled', 'priority', 'window']
const COMMAND_FIELDS = ['id', 'command', 'mode', 'modeLabel', 'status', 'result', 'createdAt', 'claimedAt', 'finishedAt']

// 站长控制台：排班规则、任务现场与指令回执只在登录态下发。
function ownerDevice(device) {
  const schedule = device.schedule ? {
    enabled: Boolean(device.schedule.enabled),
    current: device.schedule.current || null,
    startedAt: Number(device.schedule.startedAt) || 0,
    past: device.schedule.past || null,
    now: device.schedule.now || null,
    next: device.schedule.next || null,
    facing: pick(device.schedule.facing, FRAME_FIELDS),
    rules: (Array.isArray(device.schedule.rules) ? device.schedule.rules : []).map((rule) => pick(rule, RULE_FIELDS)),
  } : null
  return {
    ...publicDevice(device, true),
    schedule,
    commands: (device.commands || []).map((item) => pick(item, COMMAND_FIELDS)),
    groups: (device.groups || []).map((group) => ({
      id: group.id,
      label: group.label,
      tasks: (group.tasks || []).map((task) => ({
        mode: task.mode,
        label: task.label || '',
        phase: task.phase || '',
        priority: Number(task.priority) || 0,
        detail: String(task.detail || '').slice(0, 120),
        waitUntil: Number(task.waitUntil) || 0,
      })),
    })),
  }
}

const EVENT_PUBLIC_FIELDS = ['id', 'task', 'taskLabel', 'result', 'accountHandle', 'occurredAt']
const EVENT_OWNER_FIELDS = [...EVENT_PUBLIC_FIELDS, 'errorCode', 'targetId']

function publicTask(task) {
  return {
    task: task.task,
    label: task.label,
    success: Number(task.success) || 0,
    failed: Number(task.failed) || 0,
    skipped: Number(task.skipped) || 0,
    limited: Number(task.limited) || 0,
  }
}

function publicTrendDay(day) {
  return {
    date: String(day?.date || ''),
    success: Number(day?.success) || 0,
    failed: Number(day?.failed) || 0,
    skipped: Number(day?.skipped) || 0,
    limited: Number(day?.limited) || 0,
  }
}

// 公开主页能确认账号存在，只有插件实测才能确认在线。不会把名录写入设备表。
export function registeredHandle(platform) {
  if (!platform || platform === 'x') return ''
  const channel = CONTACT_CHANNELS.find(item => item.id === (platform === 'xhs' ? 'xiaohongshu' : platform))
  const prefix = workbenchPlatform(platform).profilePrefix
  return channel?.href?.startsWith(prefix) ? channel.href.slice(prefix.length).split(/[/?#]/)[0].toLowerCase() : ''
}

export function monitorAccountRows(platform, data) {
  const devices = data?.devices || []
  if (platform === 'x' || !data) return devices
  const seen = new Set(devices.map(device => device.accountHandle.toLowerCase()))
  const pending = (data.accounts || []).filter(handle => !seen.has(handle.toLowerCase()))
  return [...devices, ...pending.map(accountHandle => ({ accountHandle, phase: 'unknown', awaitingHeartbeat: true }))]
}

const ACCOUNT_PROFILE_FIELDS = ['accountHandle', 'displayName', 'profileUrl', 'avatarUrl', 'bio', 'followers', 'following', 'followersApproximate', 'followingApproximate', 'observedAt']

function publicAccountProfile(profile) {
  const result = pick(profile, ACCOUNT_PROFILE_FIELDS)
  if (!result) return null
  result.avatarUrl = String(result.avatarUrl || '')
  result.bio = String(result.bio || '')
  result.followers = result.followers === null || result.followers === undefined ? null : Math.max(0, Number(result.followers) || 0)
  result.following = result.following === null || result.following === undefined ? null : Math.max(0, Number(result.following) || 0)
  result.observedAt = Math.max(0, Number(result.observedAt) || 0)
  if (result.followersApproximate === true) result.followersApproximate = true
  else delete result.followersApproximate
  if (result.followingApproximate === true) result.followingApproximate = true
  else delete result.followingApproximate
  return result
}

export function publicMonitorPayload(data, { owner = false } = {}) {
  if (!data || typeof data !== 'object') return null
  const registered = registeredHandle(data.platform)
  const accounts = Array.isArray(data.accounts) ? data.accounts : []
  const devices = (data.devices || []).map((device) => (owner ? ownerDevice(device) : publicDevice(device, false)))
  return {
    platform: data.platform,
    accountHandle: data.accountHandle || '',
    now: Number(data.now) || Date.now(),
    selectedDate: String(data.selectedDate || ''),
    minDate: String(data.minDate || ''),
    maxDate: String(data.maxDate || ''),
    latestExtensionVersion: String(data.latestExtensionVersion || ''),
    accounts: registered ? [...new Set([registered, ...accounts.map(handle => handle.toLowerCase())])].slice(0, 40) : accounts.slice(0, 40),
    migrationRequired: Boolean(data.migrationRequired),
    countsMigrationRequired: Boolean(data.countsMigrationRequired),
    owner,
    devices,
    accountProfiles: (data.accountProfiles || []).map(publicAccountProfile).filter(Boolean),
    tasks: (data.tasks || []).map(publicTask),
    trend: (data.trend || []).map(publicTrendDay),
    reports: (data.dailyReports || []).map((report) => pick(report, REPORT_FIELDS)),
    ...(owner ? { events: (data.events || []).slice(0, 40).map((event) => pick(event, EVENT_OWNER_FIELDS)) } : {}),
  }
}

// 任务回执的状态文案，后台控制台与首页共用。
export const COMMAND_STATUS_LABELS = Object.freeze({
  pending: '排队中',
  claimed: '已下发',
  done: '已完成',
  failed: '失败',
  expired: '已过期',
})

// 八类动作的公开汇总：与插件日报面板同一套分类，关注一栏含回关。
// 日报入库仍是 follows / followBacks 分开的原始字段，只在汇总时相加。
export function summarizeReports(reports) {
  const total = { comments: 0, likes: 0, follows: 0, unfollows: 0, posts: 0, communityShares: 0, prunes: 0, replyPrunes: 0 }
  for (const report of Array.isArray(reports) ? reports : []) {
    total.comments += Number(report?.comments) || 0
    total.likes += Number(report?.likes) || 0
    total.follows += (Number(report?.follows) || 0) + (Number(report?.followBacks) || 0)
    total.unfollows += Number(report?.unfollows) || 0
    total.posts += Number(report?.posts) || 0
    total.communityShares += Number(report?.communityShares) || 0
    total.prunes += Number(report?.prunes) || 0
    total.replyPrunes += Number(report?.replyPrunes) || 0
  }
  return total
}

// 与插件日报同一套归类，只计成功。关注含回关。
// 日报还没同步时，首页用这份数填八类，和当日柱子、任务表同一来源。
const TASK_SUCCESS_ACTION = Object.freeze({
  'timeline-reply': 'comments',
  'notification-reply': 'comments',
  'kol-reply': 'comments',
  'post-like': 'likes',
  'reply-like': 'likes',
  'mutual-target-follow': 'follows',
  'mutual-search-follow': 'follows',
  'mutual-follow-back': 'follows',
  'mutual-unfollow': 'unfollows',
  'mutual-unfollow-non-sc': 'unfollows',
  'tweet-post': 'posts',
  'community-share': 'communityShares',
  'post-prune': 'prunes',
  'reply-prune': 'replyPrunes',
})

export function summarizeTaskSuccesses(tasks) {
  const total = { comments: 0, likes: 0, follows: 0, unfollows: 0, posts: 0, communityShares: 0, prunes: 0, replyPrunes: 0 }
  for (const task of Array.isArray(tasks) ? tasks : []) {
    const key = TASK_SUCCESS_ACTION[task?.task]
    if (!key) continue
    total[key] += Number(task?.success) || 0
  }
  return total
}

function highestExtensionVersion(devices, extra = '') {
  let best = String(extra || '')
  for (const device of devices) {
    const version = String(device?.extensionVersion || '')
    if (!version) continue
    if (!best || compareExtensionVersions(version, best) > 0) best = version
  }
  return best
}

// 离线、且版本低于站点最新或现场最高版本的实例，是已经换代的旧安装。
// 同版本只是暂时离线的，仍留在主列表。没有更高版本可比时，全部留在主列表。
export function splitStaleOfflineDevices(devices, latestVersion = '') {
  const list = Array.isArray(devices) ? devices : []
  const latest = highestExtensionVersion(list, latestVersion)
  if (!latest) return { current: list, stale: [] }
  const current = []
  const stale = []
  for (const device of list) {
    const version = String(device?.extensionVersion || '')
    const outdated = device?.phase === 'offline' && version && compareExtensionVersions(latest, version) > 0
    if (outdated) stale.push(device)
    else current.push(device)
  }
  return { current, stale }
}
