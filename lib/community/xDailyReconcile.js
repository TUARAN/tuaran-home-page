/**
 * X 大互动每日对账（#915）。
 *
 * 按账号把上海时间某一天的评论、关注、发帖回执和近 28 天常态（每日数的 P75）对比。
 * 用 P75 而不是近 28 天常态数：整周都在退化时，中位数会跟着掉，缺口就看不出来。
 * 再结合活跃小时、限流次数、心跳快照和插件上报的执行告警，列出当天的缺口。
 * 纯函数 buildXDailyReconciliation 负责判定，readXDailyReconciliation 只负责从 D1 取数。
 */

const DAY_MS = 24 * 60 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000
const SHANGHAI_OFFSET_MS = 8 * HOUR_MS
const BASELINE_DAYS = 28
const BASELINE_PERCENTILE = 0.75
// 心跳快照超过这个时长没更新，算设备已经停了。
const STALE_HEARTBEAT_MS = 6 * HOUR_MS
// 停了一周以上的设备视为退役，不再每天提醒。
const STALE_DEVICE_WINDOW_DAYS = 7

export const X_RECONCILE_CATEGORIES = Object.freeze({
  reply: { label: '评论', tasks: ['timeline-reply', 'notification-reply', 'kol-reply'], threshold: 10 },
  follow: { label: '关注', tasks: ['mutual-target-follow', 'mutual-search-follow', 'mutual-follow-back'], threshold: 10 },
  post: { label: '发帖', tasks: ['tweet-post'], threshold: 2 },
})

const LIMITED_ISSUE_THRESHOLD = 10
const RETRY_EXHAUSTED_ISSUE_THRESHOLD = 20
const ACTIVE_HOURS_FLOOR = 6
const VERIFICATION_RE = /\/account\/access|验证|verify|captcha|locked/iu

const TASK_CATEGORY = new Map(
  Object.entries(X_RECONCILE_CATEGORIES).flatMap(([key, { tasks }]) => tasks.map((task) => [task, key])),
)

export function shanghaiDayIndex(time) {
  return Math.floor((Number(time) + SHANGHAI_OFFSET_MS) / DAY_MS)
}

export function shanghaiDayString(dayIndex) {
  return new Date(dayIndex * DAY_MS).toISOString().slice(0, 10)
}

export function parseShanghaiDate(value) {
  const text = String(value || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(text)) return null
  const time = Date.parse(`${text}T00:00:00Z`)
  if (!Number.isFinite(time)) return null
  const index = Math.floor(time / DAY_MS)
  return shanghaiDayString(index) === text ? index : null
}

export function yesterdayShanghaiDayIndex(now = Date.now()) {
  return shanghaiDayIndex(now) - 1
}

function percentile(values, ratio = BASELINE_PERCENTILE) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const position = (sorted.length - 1) * ratio
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  return Math.round((sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower)) * 10) / 10
}

function cleanHandle(value) {
  return String(value || '').trim().replace(/^@+/u, '').toLowerCase()
}

function emptyDay() {
  return { reply: 0, follow: 0, post: 0, success: 0, limited: 0, failed: 0, activeHours: 0 }
}

/**
 * @param {object} input
 * @param {number} input.dayIndex 上海日期序号（shanghaiDayIndex）
 * @param {Array<{handle,day,task,result,n}>} input.counts 目标日与前 28 天的回执分组计数
 * @param {Array<{handle,day,hours}>} input.hours 每个账号每天有回执的小时数
 * @param {Array<{deviceId,handle,reportedAt,flowPhase}>} input.runtime 心跳快照
 * @param {Array<{handle,task,kind,message,count}>} input.alerts 目标日的执行告警
 * @param {number} input.now
 */
export function buildXDailyReconciliation({ dayIndex, counts = [], hours = [], runtime = [], alerts = [], now = Date.now() }) {
  const days = new Map()
  const handles = new Set()
  const dayOf = (handle, day) => {
    const key = `${handle}|${day}`
    if (!days.has(key)) days.set(key, emptyDay())
    return days.get(key)
  }

  for (const row of counts) {
    const handle = cleanHandle(row.handle)
    const day = Number(row.day)
    if (!handle || day > dayIndex || day < dayIndex - BASELINE_DAYS) continue
    handles.add(handle)
    const bucket = dayOf(handle, day)
    const n = Math.max(0, Number(row.n) || 0)
    if (row.result === 'success') {
      bucket.success += n
      const category = TASK_CATEGORY.get(row.task)
      if (category) bucket[category] += n
    } else if (row.result === 'limited') bucket.limited += n
    else if (row.result === 'failed') bucket.failed += n
  }
  for (const row of hours) {
    const handle = cleanHandle(row.handle)
    const day = Number(row.day)
    if (!handle || day > dayIndex || day < dayIndex - BASELINE_DAYS) continue
    handles.add(handle)
    dayOf(handle, day).activeHours = Math.max(0, Number(row.hours) || 0)
  }

  const alertsByHandle = new Map()
  for (const alert of alerts) {
    const handle = cleanHandle(alert.handle)
    if (!alertsByHandle.has(handle)) alertsByHandle.set(handle, [])
    alertsByHandle.get(handle).push(alert)
  }
  for (const handle of alertsByHandle.keys()) if (handle) handles.add(handle)

  const dayStart = dayIndex * DAY_MS - SHANGHAI_OFFSET_MS
  const aliveHandles = new Set(runtime
    .filter((row) => Number(row.reportedAt) >= dayStart + DAY_MS)
    .map((row) => cleanHandle(row.handle))
    .filter(Boolean))
  for (const handle of aliveHandles) handles.add(handle)

  const accounts = []
  for (const handle of [...handles].sort()) {
    const today = days.get(`${handle}|${dayIndex}`) || emptyDay()
    const baselineDays = Array.from({ length: BASELINE_DAYS }, (_, offset) => days.get(`${handle}|${dayIndex - offset - 1}`) || emptyDay())
    const baseline = {
      reply: percentile(baselineDays.map((day) => day.reply)),
      follow: percentile(baselineDays.map((day) => day.follow)),
      post: percentile(baselineDays.map((day) => day.post)),
      success: percentile(baselineDays.map((day) => day.success)),
      activeHours: percentile(baselineDays.map((day) => day.activeHours)),
    }
    const issues = []
    if (today.success === 0 && baseline.success > 0) {
      issues.push(`全天没有成功动作（近 28 天常态 ${baseline.success}）`)
    } else if (today.success === 0 && aliveHandles.has(handle)) {
      // 插件一直在心跳，却连续没有动作：多半卡在验证页、登录页或排班没开。
      issues.push('心跳正常但全天没有成功动作')
    } else {
      for (const [key, { label, threshold }] of Object.entries(X_RECONCILE_CATEGORIES)) {
        if (baseline[key] >= threshold && today[key] < baseline[key] * 0.5) {
          issues.push(`${label} ${today[key]}，近 28 天常态 ${baseline[key]}`)
        }
      }
      if (baseline.activeHours >= ACTIVE_HOURS_FLOOR && today.activeHours < baseline.activeHours * 0.5) {
        issues.push(`只活跃 ${today.activeHours} 小时，近 28 天常态 ${baseline.activeHours}`)
      }
    }
    if (today.limited >= LIMITED_ISSUE_THRESHOLD) issues.push(`被限流 ${today.limited} 次`)

    const accountAlerts = alertsByHandle.get(handle) || []
    const alertTotal = accountAlerts.reduce((sum, alert) => sum + (Number(alert.count) || 1), 0)
    const retryExhausted = accountAlerts
      .filter((alert) => alert.kind === 'retry-exhausted')
      .reduce((sum, alert) => sum + (Number(alert.count) || 1), 0)
    if (accountAlerts.some((alert) => VERIFICATION_RE.test(String(alert.message || '')))) {
      issues.push('停在 X 账号验证页，需要人工处理')
    }
    if (retryExhausted >= RETRY_EXHAUSTED_ISSUE_THRESHOLD) issues.push(`重试用完 ${retryExhausted} 次`)

    const topAlerts = [...accountAlerts]
      .sort((a, b) => (Number(b.count) || 1) - (Number(a.count) || 1))
      .slice(0, 3)
      .map((alert) => ({ task: alert.task, kind: alert.kind, message: alert.message, count: Number(alert.count) || 1 }))

    accounts.push({ handle, today, baseline, alertTotal, topAlerts, issues })
  }

  const staleDevices = runtime
    .filter((row) => now - Number(row.reportedAt) > STALE_HEARTBEAT_MS
      && shanghaiDayIndex(Number(row.reportedAt)) >= dayIndex - STALE_DEVICE_WINDOW_DAYS)
    .map((row) => ({
      deviceId: String(row.deviceId || ''),
      handle: cleanHandle(row.handle),
      hoursSilent: Math.floor((now - Number(row.reportedAt)) / HOUR_MS),
    }))

  const flagged = accounts.filter((account) => account.issues.length)
  return {
    date: shanghaiDayString(dayIndex),
    accounts,
    staleDevices,
    issueCount: flagged.reduce((sum, account) => sum + account.issues.length, 0) + staleDevices.length,
    summary: summarizeReconciliation(shanghaiDayString(dayIndex), flagged, staleDevices),
  }
}

function summarizeReconciliation(date, flagged, staleDevices) {
  if (!flagged.length && !staleDevices.length) return `${date} 对账无缺口`
  const parts = flagged.map((account) => `@${account.handle || '未知账号'} ${account.issues.join('，')}`)
  if (staleDevices.length) {
    parts.push(`${staleDevices.length} 台设备心跳中断：${staleDevices.map((device) => `@${device.handle || device.deviceId.slice(0, 8)} ${device.hoursSilent} 小时`).join('，')}`)
  }
  return `${date} 对账 ${flagged.length} 个账号有缺口。${parts.join('；')}`
}

async function allRows(statement) {
  const result = await statement.all()
  return Array.isArray(result?.results) ? result.results : []
}

async function optionalRows(statement) {
  try {
    return await allRows(statement)
  } catch (error) {
    // 告警表需要 migration 0155；没跑之前对账照常出数，只是没有告警部分。
    if (/no such table/iu.test(String(error?.message || error))) return []
    throw error
  }
}

export async function readXDailyReconciliation(db, { dayIndex, now = Date.now() }) {
  const start = (dayIndex - BASELINE_DAYS) * DAY_MS - SHANGHAI_OFFSET_MS
  const end = (dayIndex + 1) * DAY_MS - SHANGHAI_OFFSET_MS
  const dayStart = dayIndex * DAY_MS - SHANGHAI_OFFSET_MS
  const [counts, hours, runtime, alerts] = await Promise.all([
    allRows(db.prepare(
      `SELECT LOWER(account_handle) AS handle,
              CAST((occurred_at + ?3) / ?4 AS INTEGER) AS day,
              task, result, COUNT(*) AS n
       FROM community_action_events
       WHERE platform = 'x' AND occurred_at >= ?1 AND occurred_at < ?2
       GROUP BY handle, day, task, result`,
    ).bind(start, end, SHANGHAI_OFFSET_MS, DAY_MS)),
    allRows(db.prepare(
      `SELECT LOWER(account_handle) AS handle,
              CAST((occurred_at + ?3) / ?4 AS INTEGER) AS day,
              COUNT(DISTINCT CAST((occurred_at + ?3) / ?5 AS INTEGER)) AS hours
       FROM community_action_events
       WHERE platform = 'x' AND occurred_at >= ?1 AND occurred_at < ?2
       GROUP BY handle, day`,
    ).bind(start, end, SHANGHAI_OFFSET_MS, DAY_MS, HOUR_MS)),
    allRows(db.prepare(
      `SELECT device_id AS deviceId, LOWER(account_handle) AS handle, flow_phase AS flowPhase, reported_at AS reportedAt
       FROM x_extension_runtime
       WHERE reported_at >= ?1 AND flow_phase != 'profile-pool'`,
    ).bind(start)),
    optionalRows(db.prepare(
      `SELECT LOWER(account_handle) AS handle, task, kind, message, SUM(count) AS count
       FROM x_extension_alerts
       WHERE occurred_at >= ?1 AND occurred_at < ?2
       GROUP BY handle, task, kind, message`,
    ).bind(dayStart, end)),
  ])
  return buildXDailyReconciliation({ dayIndex, counts, hours, runtime, alerts, now })
}
