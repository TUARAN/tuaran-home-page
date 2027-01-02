import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { DEFAULT_X_MONITOR_ACCOUNT, X_EXTENSION_LATEST_VERSION, buildXMonitorTrend, compareMonitorAccountHandles, enqueueXRemoteCommand, isExtensionVersionOutdated, normalizeCommunityActionReport, normalizeXRemoteCommand, normalizeXRuntime, presentExtensionMonitor, presentXExtensionMonitor, presentXRuntimeGroups, presentXTaskFace, readCommunityActionCenter, readExtensionLive, readExtensionMonitor, readXExtensionLive, readXExtensionMonitor, recordCommunityActionReport, resolveMonitorAccountHandle, sortMonitorDevices, xMonitorDateRange } from '../../lib/community/communityActions.js'
import { describeXPluginSituation, selectXPluginSituationDevices, summarizeXTodayByCategory } from '../../lib/community/xExtensionMonitorShared.js'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const receipt = require('../../tools/x-reply-clipboard-extension/receipt.js')

const NOW = Date.parse('2026-10-18T08:00:00Z')

test('X task snapshot validates phases and does not accept arbitrary task names', () => {
  assert.equal(normalizeXRuntime({ phase: 'broken', tasks: [] }), null)
  const runtime = normalizeXRuntime({
    phase: 'running',
    tasks: [
      { mode: 'timeline', phase: 'running', startedAt: NOW },
      { mode: 'notifications', phase: 'idle' },
      { mode: 'likes-posts', phase: 'waiting', updatedAt: NOW },
      { mode: 'invalid', phase: 'running' },
    ],
    schedule: {
      enabled: true,
      current: 'timeline',
      sliceSeconds: 30,
      now: { mode: 'timeline', label: '评论首页', actions: 1 },
      next: { mode: 'notifications', status: 'ready', readyAt: NOW + 1000 },
      facing: { running: 1, waiting: 2, needs: 0, stopped: 5 },
    },
  }, NOW)
  assert.deepEqual(runtime.tasks.map((task) => [task.mode, task.phase]), [
    ['timeline', 'running'],
    ['notifications', 'idle'],
    ['likes-posts', 'paused'],
  ])
  assert.equal(runtime.schedule.enabled, true)
  assert.equal(runtime.schedule.current, 'timeline')
  assert.equal(runtime.schedule.next.mode, 'notifications')
  assert.equal(runtime.schedule.facing.running, 1)
  const report = normalizeCommunityActionReport({ deviceId: 'device-x-monitor', platform: 'x', runtime: { phase: 'paused', tasks: [] } }, NOW)
  assert.equal(report.runtime.phase, 'paused')
})

test('starting stays on the task and counts as waiting for the group', () => {
  const runtime = normalizeXRuntime({
    phase: 'running',
    tasks: [{ mode: 'timeline', phase: 'starting', detail: '排班已占用共享页签', waitUntil: NOW + 48000 }],
  }, NOW)
  assert.equal(runtime.tasks[0].phase, 'starting')
  assert.equal(runtime.tasks[0].detail, '排班已占用共享页签')
  assert.equal(presentXTaskFace('starting').key, 'waiting')
  assert.equal(presentXTaskFace('starting').label, '正在启动')
  const groups = presentXRuntimeGroups(runtime.tasks)
  assert.equal(groups.find((group) => group.id === 'talk').phase, 'waiting')
  assert.equal(groups.find((group) => group.id === 'talk').tasks.find((task) => task.mode === 'timeline').phase, 'starting')
})

test('status sentence names the current task, cooldown, and items that need attention', () => {
  const now = NOW
  const sentence = describeXPluginSituation({
    accountHandle: 'tuaranx',
    online: true,
    telemetry: true,
    schedule: {
      enabled: true,
      current: 'timeline',
      next: { mode: 'likes-replies', label: '点赞评论', readyAt: now + 175000 },
    },
    groups: [{
      tasks: [
        { mode: 'timeline', phase: 'starting', label: '评论首页', detail: '排班已占用共享页签', waitUntil: now + 48000 },
        { mode: 'notifications', phase: 'paused', label: '评论回复', detail: 'X 提示疑似自动化，第 1 次冷却后自动重试（评论三项共用）', waitUntil: now + 537000 },
        { mode: 'kol', phase: 'paused', label: '评论大V', detail: 'X 提示疑似自动化，第 1 次冷却后自动重试（评论三项共用）', waitUntil: now + 537000 },
        { mode: 'mutual-targetFollow', phase: 'unknown', label: '关注候选', detail: '已重启 3 次，已跳过这项任务' },
      ],
    }],
  }, now)
  assert.match(sentence, /^@tuaranx：评论首页正在启动，排班已占用共享页签，剩余约 48 秒；/)
  assert.match(sentence, /评论回复、评论大V在限制冷却，原因是X 提示疑似自动化/)
  assert.match(sentence, /剩余约 8 分 57 秒/)
  assert.match(sentence, /1 项需处理，其中关注候选是已重启 3 次，已跳过这项任务/)
  assert.match(sentence, /下一项是点赞评论，约 2 分 55 秒后开始。$/)
  assert.equal(describeXPluginSituation({ accountHandle: 'tuaranx', online: false, lastSeenAt: now }, now), `@tuaranx已离线，最近心跳是 ${new Date(now).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })}，现在看不到任务状态。`)
  assert.equal(describeXPluginSituation({ accountHandle: 'tuaranx', online: true, telemetry: false }, now), '@tuaranx有心跳，还没有上报任务状态。')
  assert.equal(describeXPluginSituation({ accountHandle: 'tuaranx', online: true, telemetry: true, schedule: { enabled: false }, groups: [] }, now), '@tuaranx：排班已暂停。')
})

test('status sentence keeps the live install and drops an older offline install of the same account', () => {
  const picked = selectXPluginSituationDevices([
    { id: 'old', accountHandle: 'tarsixseveneig1', online: false, lastSeenAt: Date.parse('2026-11-04T07:08:07Z') },
    { id: 'live', accountHandle: '@tarsixseveneig1', online: true, lastSeenAt: Date.parse('2026-11-14T06:30:00Z') },
    { id: 'other-old', accountHandle: 'tuaranx', online: false, lastSeenAt: Date.parse('2026-11-01T00:00:00Z') },
  ])
  assert.deepEqual(picked.map((device) => device.id), ['live', 'other-old'])
})

test('field cards only keep current installs and drop superseded offline installs', () => {
  const devices = [
    { id: 'old', accountHandle: 'tarsixseveneig1', online: false, lastSeenAt: Date.parse('2026-11-04T07:08:07Z') },
    { id: 'live', accountHandle: 'tarsixseveneig1', online: true, lastSeenAt: Date.parse('2026-11-17T09:43:26Z') },
    { id: 'tuaranx-live', accountHandle: 'tuaranx', online: true, lastSeenAt: Date.parse('2026-11-17T09:40:00Z') },
    { id: 'tuaran003-live', accountHandle: 'tuaran003', online: true, lastSeenAt: Date.parse('2026-11-17T09:41:00Z') },
  ]
  assert.deepEqual(selectXPluginSituationDevices(devices).map((device) => device.id), ['live', 'tuaranx-live', 'tuaran003-live'])
})

test('runtime groups follow the task shelf, with idle fill-ins', () => {
  const groups = presentXRuntimeGroups([
    { mode: 'timeline', phase: 'running', updatedAt: NOW, detail: '正在回复' },
    { mode: 'mutual-unfollow', phase: 'paused', updatedAt: NOW, detail: '风控等待中', waitUntil: NOW + 600000 },
  ])
  assert.deepEqual(groups.map((group) => [group.id, group.label, group.phase]), [
    ['express', '表态', 'idle'],
    ['talk', '对话', 'running'],
    ['spread', '传播', 'idle'],
    ['connect', '连接', 'idle'],
    ['create', '创作', 'idle'],
    ['close', '收束', 'waiting'],
  ])
  const [express, talk, spread, connect, create, close] = groups
  assert.deepEqual(talk.tasks.map((task) => [task.mode, task.phase, task.priority]), [
    ['notifications', 'idle', 8],
    ['reply-dm', 'idle', 8],
    ['timeline', 'running', 8],
    ['kol', 'idle', 8],
    ['community-copy', 'idle', 7],
  ])
  assert.deepEqual(express.tasks.map((task) => task.mode), ['likes-posts', 'likes-replies'])
  assert.deepEqual(connect.tasks.map((task) => task.mode), ['mutual-followBack', 'mutual-targetFollow', 'mutual-searchFollow'])
  assert.deepEqual(close.tasks.map((task) => task.mode), ['prune-posts', 'prune-replies', 'mutual-unfollow', 'mutual-unfollowNonSc'])
  assert.equal(close.tasks[2].detail, '风控等待中')
  assert.equal(close.tasks[2].waitUntil, NOW + 600000)
  assert.equal(close.tasks[2].priority, 3)
  assert.deepEqual(create.tasks.map((task) => task.mode), ['poster-premium', 'poster', 'poster-en', 'poster-x', 'poster-mutual', 'article'])
  assert.deepEqual(spread.tasks.map((task) => task.mode), ['site-forward', 'community-share'])
  assert.equal(spread.tasks[1].priority, 7)
})

test('remote commands enqueue and return on the next heartbeat report', async () => {
  const calls = []
  const rows = new Map()
  const db = {
    prepare(sql) {
      return {
        bind(...values) {
          return {
            async first() { return null },
            async run() {
              calls.push({ sql, values })
              if (sql.includes('INSERT INTO x_extension_commands')) {
                rows.set(values[0], { id: values[0], device_id: values[1], command: values[2], mode: values[3], status: 'pending', created_at: values[4] })
              }
              if (sql.includes("status = 'claimed'")) {
                const row = rows.get(values[1])
                if (row) row.status = 'claimed'
              }
              if (sql.includes("status = ?") && sql.includes('finished_at')) {
                const row = rows.get(values[3])
                if (row) { row.status = values[0]; row.result = values[1] }
              }
              return { meta: { changes: 1 } }
            },
            async all() {
              calls.push({ sql, values })
              if (sql.includes("status = 'pending'")) {
                return { results: [...rows.values()].filter((row) => row.status === 'pending' && row.device_id === values[0]) }
              }
              return { results: [] }
            },
          }
        },
      }
    },
  }
  const queued = await enqueueXRemoteCommand(db, { deviceId: 'device-x-monitor', command: 'flow-pause' }, NOW)
  assert.equal(queued.ok, true)
  const recorded = await recordCommunityActionReport(db, {
    deviceId: 'device-x-monitor', platform: 'x',
    runtime: { phase: 'paused', tasks: [{ mode: 'timeline', phase: 'paused', detail: '站长后台已暂停全流程', waitUntil: 0 }] },
  }, NOW)
  assert.equal(recorded.commands[0].command, 'flow-pause')
  const finished = await recordCommunityActionReport(db, {
    deviceId: 'device-x-monitor', platform: 'x',
    commandResults: [{ id: queued.id, status: 'done', result: '已暂停全流程' }],
    runtime: { phase: 'paused', tasks: [] },
  }, NOW + 1000)
  assert.equal(finished.commandsFinished, 1)
})

test('schedule config ignores legacy task membership and still queues window changes', async () => {
  assert.equal(normalizeXRemoteCommand({ command: 'schedule-set' }), null)
  assert.equal(normalizeXRemoteCommand({ command: 'schedule-set', mode: 'timeline', payload: { rules: { timeline: { enabled: false } } } }), null)
  const normalized = normalizeXRemoteCommand({
    command: 'schedule-set',
    payload: {
      rules: {
        timeline: { enabled: false, window: 'peak', priority: 9 },
        poster: { window: 'later' },
        nope: { enabled: true },
      },
    },
  })
  assert.equal(normalizeXRemoteCommand({ command: 'schedule-set', payload: { rules: { timeline: { enabled: false } } } }), null)
  assert.deepEqual(normalized.payload.rules.timeline, { window: 'peak' })
  assert.equal(normalized.payload.rules.poster, undefined)
  assert.equal(normalized.payload.rules.nope, undefined)
  const modes = ['timeline', 'notifications', 'kol', 'poster-premium', 'poster', 'poster-x', 'poster-xhs', 'article', 'site-forward', 'likes-posts', 'likes-replies', 'mutual-followBack', 'prune-posts']
  const runtime = normalizeXRuntime({
    phase: 'running',
    tasks: modes.map((mode, index) => ({ mode, phase: 'idle', enabled: index !== modes.length - 1, window: mode === 'poster-premium' ? 'day' : 'all' })),
    schedule: {
      enabled: true,
      rules: [
        { mode: 'timeline', enabled: false, priority: 9, window: 'peak' },
        { mode: 'poster-xhs', enabled: true, window: 'overnight' },
      ],
    },
  }, NOW)
  assert.equal(runtime.tasks.length, modes.length)
  assert.equal(runtime.tasks.find((task) => task.mode === 'prune-posts').enabled, false)
  assert.equal(runtime.tasks.find((task) => task.mode === 'site-forward').mode, 'site-forward')
  assert.equal(runtime.schedule.rules.find((rule) => rule.mode === 'timeline').window, 'peak')
  assert.equal(runtime.schedule.rules.find((rule) => rule.mode === 'poster-xhs').window, 'overnight')
  const rows = []
  const db = {
    prepare(sql) {
      return {
        bind(...values) {
          return {
            async run() {
              if (sql.includes('INSERT INTO x_extension_commands')) rows.push(values)
              return { meta: { changes: 1 } }
            },
            async all() { return { results: [] } },
            async first() { return null },
          }
        },
      }
    },
  }
  const queued = await enqueueXRemoteCommand(db, { deviceId: 'device-x-monitor', command: 'schedule-set', payload: normalized.payload }, NOW)
  assert.equal(queued.ok, true)
  assert.equal(queued.command, 'schedule-set')
  assert.deepEqual(JSON.parse(rows[0][2]).rules.timeline, { window: 'peak' })
})

test('ext-update remote command normalizes and enqueues without a mode', async () => {
  assert.deepEqual(normalizeXRemoteCommand({ command: 'ext-update' }), { command: 'ext-update', mode: '' })
  assert.equal(normalizeXRemoteCommand({ command: 'ext-update', mode: 'timeline' }), null)
  const rows = []
  const db = {
    prepare(sql) {
      return {
        bind(...values) {
          return {
            async run() {
              if (sql.includes('INSERT INTO x_extension_commands')) rows.push(values)
              return { meta: { changes: 1 } }
            },
            async all() { return { results: [] } },
            async first() {
              const inserted = rows.at(-1)
              return inserted ? { id: inserted[0], created_at: inserted[2] } : null
            },
          }
        },
      }
    },
  }
  const queued = await enqueueXRemoteCommand(db, { deviceId: 'device-x-monitor', command: 'ext-update' }, NOW)
  assert.equal(queued.ok, true)
  assert.equal(queued.command, 'ext-update')
  assert.equal(queued.mode, '')
  assert.equal(rows[0][1], 'device-x-monitor')
})

test('monitor latest extension version tracks manifest and site constant', () => {
  const manifest = JSON.parse(readFileSync(fileURLToPath(new URL('../../tools/x-reply-clipboard-extension/manifest.json', import.meta.url)), 'utf8'))
  assert.equal(X_EXTENSION_LATEST_VERSION, '6.3.0')
  assert.equal(manifest.version, X_EXTENSION_LATEST_VERSION)
  assert.equal(isExtensionVersionOutdated('3.32.0'), true)
  assert.equal(isExtensionVersionOutdated(X_EXTENSION_LATEST_VERSION), false)
  const result = presentXExtensionMonitor({
    devices: [
      { id: 'old-device', account_handle: 'tarsixseveneig1', extension_version: '3.32.0', last_seen_at: NOW - 1000 },
      { id: 'new-device', account_handle: 'tuaranx', extension_version: X_EXTENSION_LATEST_VERSION, last_seen_at: NOW - 1000 },
    ],
    runtimes: [],
    now: NOW,
    dateRange: xMonitorDateRange('2026-10-18', NOW),
  })
  assert.equal(result.latestExtensionVersion, X_EXTENSION_LATEST_VERSION)
  assert.deepEqual(result.devices.map((device) => [device.id, device.updateAvailable]), [
    ['old-device', false],
    ['new-device', false],
  ])
})

test('monitor separates a fresh heartbeat from actual task state', () => {
  const devices = [
    { id: 'fresh-old', last_seen_at: NOW - 1000 },
    { id: 'fresh-idle', last_seen_at: NOW - 1000 },
    { id: 'fresh-run', last_seen_at: NOW - 1000 },
    { id: 'fresh-paused', last_seen_at: NOW - 1000 },
    { id: 'fresh-stale-snapshot', last_seen_at: NOW - 1000 },
    { id: 'stale', last_seen_at: NOW - 10 * 60 * 1000 },
  ]
  const runtimes = [
    { device_id: 'fresh-idle', flow_phase: 'idle', tasks_json: '[]', reported_at: NOW - 1000 },
    { device_id: 'fresh-run', flow_phase: 'running', tasks_json: '[{"mode":"timeline","phase":"running"}]', reported_at: NOW - 1000 },
    { device_id: 'fresh-paused', flow_phase: 'paused', tasks_json: '[]', reported_at: NOW - 1000 },
    { device_id: 'fresh-stale-snapshot', flow_phase: 'running', tasks_json: '[{"mode":"timeline","phase":"running"}]', reported_at: NOW - 10 * 60 * 1000 },
    { device_id: 'stale', flow_phase: 'running', tasks_json: '[{"mode":"timeline","phase":"running"}]', reported_at: NOW - 10 * 60 * 1000 },
  ]
  const result = presentXExtensionMonitor({ devices, runtimes, now: NOW, dateRange: xMonitorDateRange('2026-10-18', NOW), taskCounts: [{ task: 'timeline-reply', result: 'success', count: 431 }] })
  assert.deepEqual(result.devices.map((device) => [device.id, device.phase]), [
    ['fresh-idle', 'idle'],
    ['fresh-old', 'unknown'],
    ['fresh-paused', 'paused'],
    ['fresh-run', 'running'],
    ['fresh-stale-snapshot', 'unknown'],
    ['stale', 'offline'],
  ])
  assert.equal(result.devices.find((device) => device.id === 'fresh-run').groups.find((group) => group.id === 'talk').phase, 'running')
  assert.equal(result.devices.find((device) => device.id === 'fresh-idle').groups.every((group) => group.phase === 'idle'), true)
  assert.equal(result.devices.find((device) => device.id === 'fresh-old').groups.length, 0)
  assert.equal(result.tasks.find((task) => task.task === 'timeline-reply').success, 431)
})

test('monitor date range uses Beijing midnight and rejects invalid or future dates', () => {
  assert.deepEqual(xMonitorDateRange('2026-10-18', NOW), {
    selectedDate: '2026-10-18', minDate: '2025-10-18', maxDate: '2026-10-18',
    start: Date.parse('2026-10-18T00:00:00+08:00'), end: Date.parse('2026-10-19T00:00:00+08:00'),
  })
  assert.equal(xMonitorDateRange('2026-02-30', NOW), null)
  assert.equal(xMonitorDateRange('2026-10-19', NOW), null)
})

test('monitor trend fills 14 Beijing dates and separates task outcomes', () => {
  const days = buildXMonitorTrend([
    { date: '2026-10-17', task: 'timeline-reply', result: 'success', count: 4 },
    { date: '2026-10-17', task: 'timeline-reply', result: 'limited', count: 1 },
    { date: '2026-10-17', task: 'post-like', result: 'success', count: 3 },
    { date: '2026-10-18', task: 'post-like', result: 'failed', count: 2 },
  ], '2026-10-18')
  assert.equal(days.length, 14)
  assert.equal(days[0].date, '2026-10-05')
  assert.equal(days.at(-1).date, '2026-10-18')
  assert.deepEqual([days.at(-2).success, days.at(-2).limited, days.at(-1).failed], [7, 1, 2])
  assert.deepEqual([days.at(-2).tasks['timeline-reply'].success, days.at(-2).tasks['post-like'].success], [4, 3])
  assert.equal(days[0].success, 0)
})

test('monitor defaults X stats to tarsixseveneig1 and scopes day details by account', async () => {
  assert.equal(resolveMonitorAccountHandle('x', ''), DEFAULT_X_MONITOR_ACCOUNT)
  assert.equal(resolveMonitorAccountHandle('x', '__all__'), '')
  assert.equal(resolveMonitorAccountHandle('x', '@TuaranX'), 'tuaranx')
  assert.equal(resolveMonitorAccountHandle('juejin', ''), '')
  const calls = []
  const db = { prepare(sql) { return {
    bind(...values) { calls.push({ sql, values }); return this },
    async all() {
      if (sql.includes('GROUP BY task, result')) return { results: [{ task: 'timeline-reply', result: 'success', count: 3 }] }
      if (sql.includes('GROUP BY date, task, result')) return { results: [{ date: '2026-10-17', task: 'timeline-reply', result: 'success', count: 3 }] }
      if (sql.includes('DISTINCT account_handle')) return { results: [{ account_handle: 'tarsixseveneig1' }, { account_handle: 'tuaranx' }] }
      if (sql.includes('community_action_devices')) return { results: [
        { id: 'device-a', account_handle: 'tarsixseveneig1', extension_version: '3.32.14', last_seen_at: NOW - 1000 },
        { id: 'device-b', account_handle: 'tuaranx', extension_version: '3.32.14', last_seen_at: NOW - 1000 },
      ] }
      return { results: [] }
    },
    async first() { return { total: 0 } },
  } } }
  const result = await readXExtensionMonitor(db, { date: '2026-10-17', offset: 20, reportOffset: 20, now: NOW })
  const start = Date.parse('2026-10-17T00:00:00+08:00')
  assert.equal(result.selectedDate, '2026-10-17')
  assert.equal(result.accountHandle, 'tarsixseveneig1')
  assert.deepEqual(result.accounts, ['tarsixseveneig1', 'tuaranx'])
  assert.deepEqual(result.devices.map((device) => device.id), ['device-a', 'device-b'])
  assert.equal(compareMonitorAccountHandles('tuaranx', 'tarsixseveneig1') > 0, true)
  assert.deepEqual(sortMonitorDevices([
    { id: 'z', accountHandle: 'tuaranx' },
    { id: 'a', accountHandle: 'other' },
    { id: 'c', accountHandle: 'tuaran003' },
    { id: 'b', accountHandle: 'tarsixseveneig1' },
  ]).map((device) => device.id), ['b', 'z', 'c', 'a'])
  assert.equal(compareMonitorAccountHandles('tuaran003', 'tuaranx') > 0, true)
  assert.equal(result.offset, 20)
  assert.equal(result.limit, 20)
  assert.deepEqual(calls.find((call) => call.sql.includes('ORDER BY occurred_at DESC LIMIT ? OFFSET ?')).values, ['x', 'tarsixseveneig1', start, start + 86400000, 20, 20])
  assert.ok(calls.some((call) => call.sql.includes('GROUP BY task, result')))
  assert.ok(calls.some((call) => call.sql.includes('GROUP BY date, task, result')))
  assert.equal(calls.some((call) => call.sql.includes('community_action_daily_counts')), false)
  assert.equal(result.eventTotal, 3)
  assert.equal(result.tasks.find((task) => task.task === 'timeline-reply').success, 3)
  assert.equal(result.trend.length, 7)
  assert.equal(result.trend.at(-1).date, '2026-10-18')
  assert.equal(result.trend.at(-2).success, 3)
  assert.deepEqual(calls.find((call) => call.sql.includes('x_extension_daily_reports') && call.sql.includes('LIMIT ? OFFSET ?')).values, ['2026-10-17', 'tarsixseveneig1', 20, 20])
  assert.equal(result.reportOffset, 20)
  calls.length = 0
  const allAccounts = await readXExtensionMonitor(db, { date: '2026-10-17', accountHandle: '__all__', now: NOW })
  assert.equal(allAccounts.accountHandle, '')
  assert.deepEqual(calls.find((call) => call.sql.includes('ORDER BY occurred_at DESC LIMIT ? OFFSET ?')).values, ['x', start, start + 86400000, 20, 0])
  assert.ok(calls.some((call) => call.sql.includes('community_action_daily_counts')))
})

test('live monitor refresh avoids trend and daily aggregate queries', async () => {
  const calls = []
  const db = { prepare(sql) { calls.push(sql); return {
    bind() { return this },
    async all() { return { results: [] } },
  } } }
  const result = await readXExtensionLive(db, { now: NOW })
  assert.deepEqual(result.devices, [])
  assert.equal(result.now, NOW)
  assert.equal(calls.length, 3)
  assert.equal(calls.some((sql) => /GROUP BY|COUNT\(\*\)|x_extension_daily_reports/.test(sql)), false)
})

test('monitor scopes Juejin devices, receipts and trend to one platform', async () => {
  const calls = []
  const db = { prepare(sql) { return {
    bind(...values) { calls.push({ sql, values }); return this },
    async all() {
      if (sql.includes('community_action_devices')) return { results: [{ id: 'juejin-device', account_handle: 'writer1', last_seen_at: NOW - 1000 }] }
      if (sql.includes('community_action_daily_counts') && sql.includes('report_date = ?')) return { results: [{ task: 'article-post', result: 'failed', count: 2 }] }
      if (sql.includes('community_action_daily_counts')) return { results: [{ date: '2026-10-17', task: 'article-post', result: 'failed', count: 2 }] }
      if (sql.includes('ORDER BY occurred_at DESC LIMIT ? OFFSET ?')) return { results: [{ id: 'juejin-event', task: 'article-post', result: 'failed', target_id: 'draft-1', occurred_at: NOW - 86400000 }] }
      return { results: [] }
    },
    async first() { return sql.includes('sqlite_master') ? { sql: "WHEN NEW.platform IN ('x', 'xhs', 'juejin')" } : { total: 0 } },
  } } }
  const result = await readExtensionMonitor(db, { platform: 'juejin', date: '2026-10-17', now: NOW })
  assert.equal(result.platform, 'juejin')
  assert.equal(result.devices[0].phase, 'online')
  assert.deepEqual(result.tasks.map((task) => task.task), ['daily-checkin', 'checkin-makeup', 'pin-post', 'article-post', 'feed-article-like', 'feed-article-comment', 'feed-pin-like', 'feed-pin-comment', 'user-follow'])
  assert.equal(result.tasks.find((task) => task.task === 'article-post').failed, 2)
  assert.equal(result.trend.at(-2).failed, 2)
  assert.equal(result.events[0].targetId, 'draft-1')
  assert.equal(result.reportTotal, 0)
  assert.equal(calls.some((call) => call.sql.includes('x_extension_daily_reports') || call.sql.includes('x_extension_runtime')), false)
  assert.ok(calls.filter((call) => call.sql.includes('community_action_events')).every((call) => call.values[0] === 'juejin'))
  assert.equal((await readExtensionLive(db, { platform: 'juejin', now: NOW })).devices[0].phase, 'online')
  calls.length = 0
  const scoped = await readExtensionMonitor(db, { platform: 'juejin', date: '2026-10-17', accountHandle: 'writer1', now: NOW })
  assert.equal(scoped.accountHandle, 'writer1')
  assert.ok(calls.filter((call) => call.sql.includes('community_action_events') && call.sql.includes('account_handle = ?')).every((call) => call.values[1] === 'writer1'))
  assert.deepEqual(calls.find((call) => call.sql.includes('ORDER BY occurred_at DESC LIMIT ? OFFSET ?')).values.slice(0, 2), ['juejin', 'writer1'])
  await assert.rejects(readExtensionMonitor(db, { platform: 'unknown', now: NOW }), /INVALID_PLATFORM/)
})

test('Xiaohongshu keeps paged receipts visible before all-platform count migration', async () => {
  const calls = []
  const db = { prepare(sql) { return {
    bind(...values) { calls.push({ sql, values }); return this },
    async all() {
      if (sql.includes('ORDER BY occurred_at DESC LIMIT ? OFFSET ?')) return { results: [{ id: 'xhs-event', task: 'recommend-comment', result: 'success', occurred_at: NOW - 86400000 }] }
      return { results: [] }
    },
    async first() { return sql.includes('sqlite_master') ? { sql: "WHEN NEW.platform = 'x'" } : { total: 25 } },
  } } }
  const result = await readExtensionMonitor(db, { platform: 'xhs', date: '2026-10-17', now: NOW })
  assert.equal(result.countsMigrationRequired, true)
  assert.equal(result.events[0].taskLabel, '评论推荐页')
  assert.equal(result.eventTotal, 25)
  assert.equal(result.trend.at(-1).success, 0)
  assert.equal(calls.some((call) => call.sql.includes('community_action_daily_counts')), false)
})

test('monitor keeps X account-scoped aggregates even when platform daily counts are missing', async () => {
  const calls = []
  const db = { prepare(sql) { calls.push(sql); return {
    bind() { return this },
    async all() {
      if (sql.includes('community_action_daily_counts')) throw new Error('no such table: community_action_daily_counts')
      if (sql.includes('GROUP BY task, result')) return { results: [{ task: 'timeline-reply', result: 'success', count: 2 }] }
      if (sql.includes('GROUP BY date, task, result')) return { results: [{ date: '2026-10-17', task: 'timeline-reply', result: 'success', count: 2 }] }
      return { results: [] }
    },
    async first() { return { total: 0 } },
  } } }
  const result = await readXExtensionMonitor(db, { date: '2026-10-17', now: NOW })
  assert.equal(result.countsMigrationRequired, false)
  assert.equal(result.accountHandle, 'tarsixseveneig1')
  assert.equal(result.tasks.find((task) => task.task === 'timeline-reply').success, 2)
  assert.equal(calls.some((sql) => sql.includes('GROUP BY')), true)
  assert.equal(calls.some((sql) => sql.includes('community_action_daily_counts')), false)
})

test('runtime heartbeat stores snapshot separately from action counts', async () => {
  const calls = []
  const db = { prepare(sql) { return { bind(...values) { return { async first() { return null }, async run() { calls.push({ sql, values }); return { meta: { changes: 1 } } } } } } } }
  const result = await recordCommunityActionReport(db, {
    deviceId: 'device-x-monitor', platform: 'x', accountHandle: '@Tuaran',
    runtime: { phase: 'running', tasks: [{ mode: 'timeline', phase: 'running', startedAt: NOW }] },
  }, NOW)
  assert.equal(result.accepted, 0)
  const runtimeCall = calls.find((call) => /INSERT INTO x_extension_runtime/.test(call.sql))
  assert.ok(runtimeCall)
  assert.equal(runtimeCall.values[2], 'running')
})

test('non-x community center reads each platform through the time index', async () => {
  const calls = []
  const db = { prepare(sql) { return {
    bind(...values) { calls.push({ sql, values }); return this },
    async all() {
      const platform = calls.at(-1).values[0]
      if (sql.includes('community_action_devices')) return { results: [{ id: platform, platform, account_handle: 'writer', last_seen_at: platform === 'juejin' ? 20 : 10 }] }
      return { results: [{ id: platform, platform, occurred_at: platform === 'xhs' ? 30 : 5 }] }
    },
  } } }
  const result = await readCommunityActionCenter(db, 100)
  assert.equal(calls.some((call) => call.sql.includes('!=')), false)
  assert.deepEqual(calls.filter((call) => call.sql.includes('community_action_events')).map((call) => call.values[0]).sort(), ['csdn', 'github', 'juejin', 'toutiao', 'xhs', 'zhihu'])
  assert.equal(result.recent[0].platform, 'xhs')
  assert.equal(result.devices[0].platform, 'juejin')
})

test('account monitor reuses the event aggregate for two minutes', async () => {
  let grouped = 0
  const db = { prepare(sql) { return {
    bind() { return this },
    async all() {
      if (sql.includes('GROUP BY')) grouped += 1
      if (sql.includes('GROUP BY task, result')) return { results: [{ task: 'timeline-reply', result: 'success', count: 3 }] }
      if (sql.includes('GROUP BY date, task, result')) return { results: [{ date: '2026-10-17', task: 'timeline-reply', result: 'success', count: 3 }] }
      return { results: [] }
    },
    async first() { return { total: 0 } },
  } } }
  const first = await readXExtensionMonitor(db, { date: '2026-10-17', now: NOW })
  const second = await readXExtensionMonitor(db, { date: '2026-10-17', now: NOW })
  assert.equal(first.tasks.find((task) => task.task === 'timeline-reply').success, 3)
  assert.equal(second.tasks.find((task) => task.task === 'timeline-reply').success, 3)
  assert.equal(grouped, 2)
})

test('summarizeXTodayByCategory groups confirmation counts like the local home panel', () => {
  const categories = summarizeXTodayByCategory([
    { task: 'timeline', label: '评论首页', success: 2, failed: 0, skipped: 0, limited: 0 },
    { task: 'notifications', label: '评论回复', success: 3, failed: 1, skipped: 0, limited: 0 },
    { task: 'likes-posts', label: '点赞帖子', success: 4, failed: 0, skipped: 0, limited: 0 },
  ])
  assert.equal(categories.find((item) => item.id === 'talk')?.success, 5)
  assert.equal(categories.find((item) => item.id === 'express')?.success, 4)
  assert.equal(categories.find((item) => item.id === 'connect')?.success, 0)
})

test('extension heartbeat includes a task snapshot in the authenticated request', async () => {
  const previousChrome = globalThis.chrome
  const previousFetch = globalThis.fetch
  const store = {}
  let body
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: store[key] } },
    async set(value) { Object.assign(store, value) },
  } }, runtime: { getManifest: () => ({ version: '3.27.20' }) } }
  globalThis.fetch = async (_, options) => { body = JSON.parse(options.body); return { ok: true } }
  try {
    receipt.setRuntimeProvider(async () => ({ phase: 'running', tasks: [{ mode: 'timeline', phase: 'running' }] }))
    await receipt.saveSecret('test-secret')
    assert.equal(body.runtime.phase, 'running')
    assert.equal(body.runtime.tasks[0].mode, 'timeline')
  } finally {
    receipt.setRuntimeProvider(null)
    globalThis.chrome = previousChrome
    globalThis.fetch = previousFetch
  }
})

test('非 X 按账号显示最新设备，跨设备关联动作，X 保持多实例', () => {
  const devices = [
    { id: 'empty', account_handle: '', last_seen_at: NOW },
    { id: 'old', account_handle: 'Writer', last_seen_at: NOW - 1000 },
    { id: 'new', account_handle: 'writer', last_seen_at: NOW },
  ]
  const recentEvents = [
    { device_id: 'new', account_handle: 'other', task: 'pin-post' },
    { device_id: 'old', account_handle: 'writer', task: 'daily-checkin' },
  ]
  const monitor = presentExtensionMonitor({ platform: 'juejin', devices, recentEvents, now: NOW })
  assert.deepEqual(monitor.devices.map(row => row.id), ['new'])
  assert.equal(monitor.devices[0].lastAction.task, 'daily-checkin')
  assert.equal(presentExtensionMonitor({ platform: 'x', devices, now: NOW }).devices.length, 3)
})
