import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  normalizeCommunityActionReport,
  normalizeXExecutionAlerts,
  recordCommunityActionReport,
} from '../../lib/community/communityActions.js'
import {
  X_RECONCILE_CATEGORIES,
  buildXDailyReconciliation,
  parseShanghaiDate,
  readXDailyReconciliation,
  shanghaiDayIndex,
  yesterdayShanghaiDayIndex,
} from '../../lib/community/xDailyReconcile.js'

const NOW = Date.parse('2026-12-14T02:00:00.000Z') // 上海 10:00
const DAY = parseShanghaiDate('2026-12-13')

function baselineRows(handle, perDay) {
  const rows = []
  for (let offset = 1; offset <= 28; offset += 1) {
    for (const [task, n] of Object.entries(perDay)) rows.push({ handle, day: DAY - offset, task, result: 'success', n })
  }
  return rows
}

test('搜索互关计入关注类对账', () => {
  assert.ok(X_RECONCILE_CATEGORIES.follow.tasks.includes('mutual-search-follow'))
})

test('上海日期解析与昨天', () => {
  assert.equal(parseShanghaiDate('2026-02-30'), null)
  assert.equal(parseShanghaiDate('bad'), null)
  assert.equal(yesterdayShanghaiDayIndex(NOW), DAY)
  assert.equal(shanghaiDayIndex(Date.parse('2026-12-13T16:00:00.000Z')), DAY + 1)
})

test('账号名统一小写，告警只收合法字段', () => {
  const report = normalizeCommunityActionReport({
    deviceId: 'device-12345678', platform: 'x', accountHandle: '@TuaranX', events: [],
    alerts: [
      { id: '1765000000000-abc123', occurredAt: NOW - 1000, task: 'timeline', kind: 'retry-exhausted', message: '执行页停在 /compose/post', attempts: 3, count: 197, accountHandle: 'TuaranX' },
      { id: 'bad id', occurredAt: NOW, task: 'timeline', kind: 'retry-exhausted', message: 'x' },
      { id: '1765000000000-abc124', occurredAt: NOW, task: 'timeline', kind: 'nope', message: 'x' },
      { id: '1765000000000-abc125', occurredAt: NOW - 40 * 86400000, task: 'timeline', kind: 'unconfirmed', message: 'x' },
    ],
  }, NOW)
  assert.equal(report.ok, true)
  assert.equal(report.accountHandle, 'tuaranx')
  assert.equal(report.alerts.length, 1)
  assert.equal(report.alerts[0].accountHandle, 'tuaranx')
  assert.equal(report.alerts[0].count, 197)
  assert.deepEqual(normalizeXExecutionAlerts('nope', NOW), [])
})

test('告警写入 x_extension_alerts 并回 alertsSaved；表不存在时不影响回执', async () => {
  const writes = []
  const makeDb = (missingAlerts) => ({
    prepare(sql) {
      return {
        bind(...values) {
          return {
            async run() {
              if (missingAlerts && sql.includes('x_extension_alerts')) throw new Error('D1_ERROR: no such table: x_extension_alerts')
              writes.push({ sql, values })
              return { meta: { changes: 1 } }
            },
            async all() { return { results: [] } },
            async first() { return null },
          }
        },
      }
    },
  })
  const body = {
    deviceId: 'device-12345678', platform: 'x', accountHandle: 'alpha', events: [],
    alerts: [{ id: '1765000000000-abc123', occurredAt: NOW - 1000, task: 'timeline', kind: 'unconfirmed', message: '执行未确认', count: 2 }],
  }
  const saved = await recordCommunityActionReport(makeDb(false), body, NOW)
  assert.equal(saved.alertsSaved, true)
  assert.equal(saved.alertsAccepted, 1)
  assert.ok(writes.some((write) => write.sql.includes('INSERT INTO x_extension_alerts')))
  const skipped = await recordCommunityActionReport(makeDb(true), body, NOW)
  assert.equal(skipped.ok, true)
  assert.equal(skipped.alertsSaved, false)
})

test('对账：全天零动作、分类缺口、限流、验证页和心跳中断', () => {
  const counts = [
    ...baselineRows('alpha', { 'timeline-reply': 40, 'mutual-target-follow': 30, 'tweet-post': 4 }),
    { handle: 'alpha', day: DAY, task: 'timeline-reply', result: 'success', n: 5 },
    { handle: 'alpha', day: DAY, task: 'mutual-target-follow', result: 'success', n: 28 },
    { handle: 'alpha', day: DAY, task: 'tweet-post', result: 'success', n: 4 },
    { handle: 'alpha', day: DAY, task: 'mutual-target-follow', result: 'limited', n: 12 },
    ...baselineRows('beta', { 'kol-reply': 20 }),
    ...baselineRows('quiet', { 'post-like': 3 }),
    { handle: 'quiet', day: DAY, task: 'post-like', result: 'success', n: 3 },
  ]
  const hours = [
    ...Array.from({ length: 28 }, (_, index) => ({ handle: 'alpha', day: DAY - index - 1, hours: 16 })),
    { handle: 'alpha', day: DAY, hours: 4 },
  ]
  const report = buildXDailyReconciliation({
    dayIndex: DAY,
    counts,
    hours,
    runtime: [
      { deviceId: 'device-live', handle: 'alpha', reportedAt: NOW - 60000 },
      { deviceId: 'device-dead', handle: 'beta', reportedAt: NOW - 30 * 3600000 },
      { deviceId: 'device-retired', handle: 'old', reportedAt: NOW - 30 * 86400000 },
      { deviceId: 'device-stuck', handle: 'Stuck', reportedAt: NOW - 120000 },
    ],
    alerts: [
      { handle: 'gamma', task: 'timeline', kind: 'retry-exhausted', message: '执行页停在 /account/access', count: 3 },
      { handle: 'alpha', task: 'timeline', kind: 'retry-exhausted', message: '执行页停在 /compose/post', count: 25 },
    ],
    now: NOW,
  })
  const byHandle = Object.fromEntries(report.accounts.map((account) => [account.handle, account]))
  assert.equal(report.date, '2026-12-13')
  assert.deepEqual(byHandle.alpha.issues, [
    '评论 5，近 28 天常态 40',
    '只活跃 4 小时，近 28 天常态 16',
    '被限流 12 次',
    '重试用完 25 次',
  ])
  assert.deepEqual(byHandle.beta.issues, ['全天没有成功动作（近 28 天常态 20）'])
  assert.deepEqual(byHandle.gamma.issues, ['停在 X 账号验证页，需要人工处理'])
  assert.deepEqual(byHandle.quiet.issues, [])
  assert.deepEqual(byHandle.stuck.issues, ['心跳正常但全天没有成功动作'])
  assert.deepEqual(report.staleDevices.map((device) => device.deviceId), ['device-dead'])
  assert.equal(report.issueCount, 8)
  assert.match(report.summary, /^2026-12-13 对账 4 个账号有缺口/)
})

test('对账：没有缺口时摘要为无缺口', () => {
  const report = buildXDailyReconciliation({ dayIndex: DAY, counts: [], now: NOW })
  assert.equal(report.issueCount, 0)
  assert.equal(report.summary, '2026-12-13 对账无缺口')
})

test('readXDailyReconciliation 在告警表缺失时仍出数', async () => {
  const db = {
    prepare(sql) {
      return {
        bind() {
          return {
            async all() {
              if (sql.includes('x_extension_alerts')) throw new Error('no such table: x_extension_alerts')
              if (sql.includes('task, result')) return { results: [{ handle: 'alpha', day: DAY - 1, task: 'timeline-reply', result: 'success', n: 30 }] }
              return { results: [] }
            },
          }
        },
      }
    },
  }
  const report = await readXDailyReconciliation(db, { dayIndex: DAY, now: NOW })
  assert.equal(report.accounts.length, 1)
})

test('对账路由与定时任务契约', async () => {
  const route = await readFile(new URL('../../app/api/maintenance/x-daily-reconcile/route.js', import.meta.url), 'utf8')
  const workflow = await readFile(new URL('../../.github/workflows/x-daily-reconcile.yml', import.meta.url), 'utf8')
  assert.match(route, /runtime = 'edge'/)
  assert.match(route, /x-reconcile-secret/)
  assert.match(route, /createXReconcileNotification/)
  assert.match(workflow, /x-reconcile-secret/)
  assert.match(workflow, /api\/automation\/alert/)
})
