// 全平台看板的数据投影：把各平台公开监控回执整理成统一行，缺失值保持 null，不把未采集写成 0。
import { splitStaleOfflineDevices } from './monitorPublic.js'

const ACTIONS = Object.freeze(['success', 'failed', 'skipped', 'limited'])

const numberOrZero = (value) => {
  const number = Number(value)
  return Number.isFinite(number) ? Math.max(0, number) : 0
}

const sumField = (rows, key) => rows.reduce((total, row) => total + numberOrZero(row?.[key]), 0)

function sumProfileCount(profiles, key) {
  const values = profiles
    .map((profile) => profile?.[key])
    .filter((value) => typeof value === 'number' && Number.isFinite(value) && value >= 0)
  return values.length ? values.reduce((total, value) => total + value, 0) : null
}

export function summarizePlatformMonitor(platform, payload) {
  const base = { platformId: platform.id, label: platform.label, detail: platform.intro || '' }
  if (!payload || payload.ok === false) {
    const error = String(payload?.error || payload?.reason || '未上报')
    return {
      ...base, ok: false, error, accounts: null, devices: null, staleDevices: null, online: null,
      offline: null, blocked: null, login: null, pending: null,
      success: null, failed: null, skipped: null, limited: null, profiles: null,
      followers: null, following: null, taskCount: null, topTasks: [], selectedDate: '', lastSeenAt: 0,
    }
  }
  const rawDevices = Array.isArray(payload.devices) ? payload.devices : []
  const { current: devices, stale: staleDevices } = splitStaleOfflineDevices(rawDevices, String(payload.latestExtensionVersion || ''))
  const tasks = Array.isArray(payload.tasks) ? payload.tasks : []
  const accounts = Array.isArray(payload.accounts) ? payload.accounts : []
  const profiles = Array.isArray(payload.accountProfiles) ? payload.accountProfiles : []
  const attentionOf = (device) => device?.attention === 'login' || device?.attention === 'account-access' ? device.attention : ''
  const blocked = devices.filter((device) => attentionOf(device) === 'account-access').length
  const login = devices.filter((device) => attentionOf(device) === 'login').length
  const offline = devices.filter((device) => !device?.online && !attentionOf(device)).length
  const seen = new Set(devices.map(device => device.accountHandle?.toLowerCase()))
  const pending = accounts.filter(handle => !seen.has(handle.toLowerCase())).length
  const topTasks = tasks
    .map((task) => {
      const success = numberOrZero(task?.success)
      const failed = numberOrZero(task?.failed)
      const skipped = numberOrZero(task?.skipped)
      const limited = numberOrZero(task?.limited)
      return {
        task: String(task?.task || ''),
        label: String(task?.label || task?.task || ''),
        success, failed, skipped, limited,
        total: success + failed + skipped + limited,
      }
    })
    .filter((task) => task.task && task.total > 0)
    .sort((left, right) => right.total - left.total || right.success - left.success)
    .slice(0, 3)
    .map(({ task, label, success, failed, limited, skipped, total }) => ({ task, label, success, failed, limited, skipped, total }))
  return {
    ...base,
    ok: true,
    error: '',
    accounts: accounts.length,
    devices: devices.length,
    staleDevices: staleDevices.length,
    online: devices.filter((device) => device?.online === true && !attentionOf(device)).length,
    offline,
    blocked,
    login,
    pending,
    success: sumField(tasks, 'success'),
    failed: sumField(tasks, 'failed'),
    skipped: sumField(tasks, 'skipped'),
    limited: sumField(tasks, 'limited'),
    profiles: profiles.length,
    followers: sumProfileCount(profiles, 'followers'),
    following: sumProfileCount(profiles, 'following'),
    taskCount: tasks.length,
    topTasks,
    selectedDate: String(payload.selectedDate || ''),
    lastSeenAt: (devices.length ? devices : rawDevices).reduce((latest, device) => Math.max(latest, numberOrZero(device?.lastSeenAt)), 0),
  }
}

export function summarizePlatformDashboard(rows) {
  const list = Array.isArray(rows) ? rows : []
  const ready = list.filter((row) => row?.ok)
  const total = (key) => ready.reduce((sum, row) => sum + numberOrZero(row?.[key]), 0)
  return {
    platforms: list.length,
    ready: ready.length,
    accounts: total('accounts'),
    devices: total('devices'),
    staleDevices: total('staleDevices'),
    online: total('online'),
    offline: total('offline'),
    blocked: total('blocked'),
    login: total('login'),
    pending: total('pending'),
    success: total('success'),
    failed: total('failed'),
    skipped: total('skipped'),
    limited: total('limited'),
    profiles: total('profiles'),
  }
}

export const PLATFORM_ACTION_KEYS = ACTIONS
