import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

import {
  COMMUNITY_ACTION_SECRET_HEADER,
  COMMUNITY_ACTION_TASKS,
  communityActionAuthorized,
  communityActionTaskLabel,
  normalizeCommunityAccountProfile,
  normalizeCommunityActionEvent,
  normalizeCommunityActionReport,
  normalizeCommunityAttention,
  normalizeXDailyReport,
  presentCommunityActionCenter,
  presentExtensionMonitor,
  recordCommunityActionReport,
  shanghaiDayStart,
} from '../../lib/community/communityActions.js'

const require = createRequire(import.meta.url)
const xReceipt = require('../../tools/x-reply-clipboard-extension/receipt.js')
const xhsReceipt = require('../../tools/xhs-interaction-extension/receipt.js')
const juejinReceipt = require('../../tools/juejin-interaction-extension/receipt.js')

const NOW = Date.parse('2026-10-12T02:00:00.000Z')

test('账号资料里的缩写粉丝数带着约数标记入库', async () => {
  const exact = normalizeCommunityAccountProfile({ followers: 100, following: 50 }, { platform: 'x', accountHandle: 'tarsixseveneig1', now: NOW })
  assert.equal('followersApproximate' in exact, false)
  const profile = normalizeCommunityAccountProfile({
    displayName: '矿工阿三', followers: 10700, following: 8805, followersApproximate: true,
  }, { platform: 'x', accountHandle: '@tarsixseveneig1', now: NOW })
  assert.equal(profile.followersApproximate, true)
  assert.equal('followingApproximate' in profile, false)
  const writes = []
  const db = { prepare(sql) { return { bind(...values) { return { async run() { writes.push({ sql, values }); return { meta: { changes: 1 } } } } } } } }
  await recordCommunityActionReport(db, {
    deviceId: 'device-x-profile', platform: 'x', accountHandle: 'tarsixseveneig1', accountProfile: profile,
  }, NOW)
  const write = writes.find((item) => /community_account_profiles/.test(item.sql))
  assert.match(write.sql, /followers_approximate/)
  assert.deepEqual(write.values.slice(-2), [1, 0])
})

test('X monitor task labels match the extension task names', () => {
  assert.deepEqual(
    Object.fromEntries(COMMUNITY_ACTION_TASKS.filter((item) => item.platform === 'x').map((item) => [item.task, item.label])),
    {
      'timeline-reply': '评论首页',
      'notification-reply': '评论回复',
      'kol-reply': '评论大V',
      'mutual-unfollow': '清理未回关',
      'mutual-unfollow-non-sc': '清理非简中',
      'mutual-follow-back': '回关粉丝',
      'mutual-target-follow': '关注候选',
      'mutual-search-follow': '搜索互关',
      'tweet-post': '发布定时帖',
      'article-draft': '写文章',
      'site-forward': '转发站长帖',
      'community-share': '分发社群帖',
      'community-copy': '发送社群问候',
      'post-prune': '清理低质帖',
      'reply-prune': '清理差评论',
      'post-like': '点赞帖子',
      'reply-like': '点赞评论',
    },
  )
})

test('mutual-search-follow receipt is accepted and labeled', () => {
  const event = normalizeCommunityActionEvent({
    id: 'event-search-follow-001', task: 'mutual-search-follow', result: 'success', targetId: 'alice', occurredAt: NOW,
  }, { platform: 'x', now: NOW })
  assert.equal(event.task, 'mutual-search-follow')
  assert.equal(event.result, 'success')
  assert.equal(communityActionTaskLabel('x', 'mutual-search-follow'), '搜索互关')
})

test('X daily report validates post counts and accepts older reports without posts', async () => {
  const dailyReport = { date: '2026-10-12', accountHandle: '@Tuaran', counts: { comments: 3, likes: 5, follows: 2, unfollows: 1, followBacks: 4 } }
  assert.equal(normalizeXDailyReport(dailyReport, NOW).accountHandle, 'tuaran') // #915 站点统一小写
  assert.equal(normalizeXDailyReport(dailyReport, NOW).counts.posts, 0)
  assert.equal(normalizeXDailyReport(dailyReport, NOW).counts.prunes, 0)
  assert.equal(normalizeXDailyReport(dailyReport, NOW).counts.replyPrunes, 0)
  assert.equal(normalizeXDailyReport(dailyReport, NOW).counts.timelineComments, 0)
  assert.equal(normalizeXDailyReport(dailyReport, NOW).counts.kolComments, 0)
  assert.equal(normalizeXDailyReport({ ...dailyReport, counts: { ...dailyReport.counts, posts: 7 } }, NOW).counts.posts, 7)
  assert.equal(normalizeXDailyReport({ ...dailyReport, counts: { ...dailyReport.counts, prunes: 4 } }, NOW).counts.prunes, 4)
  assert.equal(normalizeXDailyReport({ ...dailyReport, counts: { ...dailyReport.counts, replyPrunes: 4 } }, NOW).counts.replyPrunes, 4)
  assert.equal(normalizeXDailyReport({ ...dailyReport, counts: { ...dailyReport.counts, replyPrunes: -1 } }, NOW), null)
  assert.equal(xReceipt.normalizeEvent({ id: 'event-reply-prune-001', task: 'reply-prune', result: 'success', targetId: '123' }).task, 'reply-prune')
  const withSplits = normalizeXDailyReport({
    ...dailyReport,
    counts: { ...dailyReport.counts, comments: 1, timelineComments: 2, notificationComments: 3, kolComments: 4 },
  }, NOW)
  assert.equal(withSplits.counts.comments, 9)
  assert.equal(withSplits.counts.timelineComments, 2)
  assert.equal(withSplits.counts.kolComments, 4)
  for (const posts of [-1, 1.5, 100001, NaN, Infinity, '7', null]) {
    assert.equal(normalizeXDailyReport({ ...dailyReport, counts: { ...dailyReport.counts, posts } }, NOW), null)
  }
  assert.equal(normalizeXDailyReport({ ...dailyReport, counts: { ...dailyReport.counts, likes: -1 } }, NOW), null)
  assert.equal(normalizeXDailyReport({ ...dailyReport, date: '2026-02-30' }, NOW), null)
  const writes = []
  const db = { prepare(sql) { return { bind(...values) { return { async run() { writes.push({ sql, values }); return { meta: { changes: 1 } } } } } } } }
  const result = await recordCommunityActionReport(db, { deviceId: 'device-x-daily', platform: 'x', extensionVersion: '3.16.0', dailyReport }, NOW)
  assert.equal(result.dailyReportSaved, true)
  const dailyWrite = writes.find((item) => /x_extension_daily_reports/.test(item.sql))
  assert.ok(dailyWrite)
  assert.match(dailyWrite.sql, /ON CONFLICT\(device_id, report_date, account_handle\) DO UPDATE/)
  assert.match(dailyWrite.sql, /timeline_comments/)
  assert.match(dailyWrite.sql, /reply_prunes/)
  assert.deepEqual(dailyWrite.values.slice(0, 13), ['device-x-daily', '2026-10-12', 'tuaran', 3, 5, 2, 1, 4, 0, 0, 0, 0, 0])
  const beforeReject = writes.length
  const rejected = await recordCommunityActionReport(db, { deviceId: 'device-x-daily', platform: 'x', dailyReport: { ...dailyReport, counts: { ...dailyReport.counts, posts: -1 } } }, NOW)
  assert.deepEqual(rejected, { ok: false, error: 'INVALID_DAILY_REPORT' })
  const rejectedPrunes = await recordCommunityActionReport(db, { deviceId: 'device-x-daily', platform: 'x', dailyReport: { ...dailyReport, counts: { ...dailyReport.counts, prunes: -1 } } }, NOW)
  assert.deepEqual(rejectedPrunes, { ok: false, error: 'INVALID_DAILY_REPORT' })
  assert.equal(writes.length, beforeReject)
})

test('a scheduled day with no actions still stores an explicit zero report', async () => {
  const saved = {}
  const previousChrome = globalThis.chrome
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: saved[key] } },
    async set(value) { Object.assign(saved, value) },
  } } }
  try {
    const created = await xReceipt.ensureObservedDailyReport('@Tuaran', NOW)
    assert.equal(created.created, true)
    assert.equal(created.accountHandle, 'tuaran')
    assert.equal(saved.xrcDailyReports[0].zeroAction, true)
    assert.equal(saved.xrcDailyReports[0].uploadedAt, 0)
    assert.ok(saved.xrcDailyReports[0].updatedAt > 0)
    assert.deepEqual(saved.xrcDailyReports[0].counts, {
      comments: 0, timelineComments: 0, notificationComments: 0, kolComments: 0,
      likes: 0, follows: 0, unfollows: 0, followBacks: 0, posts: 0, prunes: 0, replyPrunes: 0,
      articleDrafts: 0, siteForwards: 0, communityShares: 0,
    })
    const again = await xReceipt.ensureObservedDailyReport('tuaran', NOW)
    assert.equal(again.created, false)
    assert.equal(saved.xrcDailyReports.length, 1)
    await xReceipt.recordDailySuccess({ id: 'event-like-zero-001', task: 'post-like', result: 'success', occurredAt: NOW }, 'Tuaran')
    assert.equal(saved.xrcDailyReports[0].counts.likes, 1)
    assert.equal(saved.xrcDailyReports[0].zeroAction, undefined)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('local daily report counts successful actions once and refuses a false upload acknowledgement', async () => {
  const saved = { xrcCommunityReport: { secret: 'secret-value', deviceId: 'device-x-daily', queue: [] } }
  const previousChrome = globalThis.chrome
  const previousFetch = globalThis.fetch
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: saved[key] } },
    async set(value) { Object.assign(saved, value) },
  } }, runtime: { getManifest: () => ({ version: '3.16.0' }) } }
  globalThis.fetch = async () => ({ ok: true, async json() { return { ok: true } } })
  try {
    const event = { id: 'event-like-001', task: 'post-like', result: 'success', occurredAt: NOW }
    await xReceipt.recordDailySuccess(event, 'Tuaran')
    await xReceipt.recordDailySuccess(event, 'Tuaran')
    await xReceipt.recordDailySuccess({ id: 'event-follow-001', task: 'mutual-target-follow', result: 'success', occurredAt: NOW }, 'Tuaran')
    await xReceipt.recordDailySuccess({ id: 'event-prune-001', task: 'post-prune', result: 'success', targetId: 'status-1', occurredAt: NOW }, 'Tuaran')
    await xReceipt.recordDailySuccess({ id: 'event-prune-002', task: 'post-prune', result: 'success', targetId: 'status-1', occurredAt: NOW }, 'Tuaran')
    await xReceipt.recordDailySuccess({ id: 'event-reply-prune-001', task: 'reply-prune', result: 'success', targetId: 'reply-1', occurredAt: NOW }, 'Tuaran')
    await xReceipt.recordDailySuccess({ id: 'event-reply-prune-002', task: 'reply-prune', result: 'success', targetId: 'reply-1', occurredAt: NOW }, 'Tuaran')
    assert.deepEqual(saved.xrcDailyReports[0].counts, {
      comments: 0, timelineComments: 0, notificationComments: 0, kolComments: 0,
      likes: 1, follows: 1, unfollows: 0, followBacks: 0, posts: 0, prunes: 1, replyPrunes: 1, articleDrafts: 0, siteForwards: 0, communityShares: 0,
    })
    const uploaded = await xReceipt.uploadDaily('2026-10-12', 'tuaran')
    assert.equal(uploaded.ok, false)
    assert.equal(saved.xrcDailyReports[0].uploadedAt, 0)
    globalThis.fetch = async () => ({ ok: true, async json() { return { dailyReportSaved: true } } })
    assert.equal((await xReceipt.uploadDaily('2026-10-12', 'tuaran')).ok, true)
    assert.ok(saved.xrcDailyReports[0].uploadedAt > 0)
  } finally {
    globalThis.chrome = previousChrome
    globalThis.fetch = previousFetch
  }
})

test('report validation keeps confirmed task results and drops unknown items', () => {
  const report = normalizeCommunityActionReport({
    deviceId: 'device-x-001',
    platform: 'x',
    extensionVersion: '3.6.40',
    accountHandle: '@Tuaran',
    events: [
      { id: 'event-success-1', task: 'timeline-reply', result: 'success', targetId: '123', accountHandle: '@Tuaran', errorCode: '', occurredAt: NOW },
      { id: 'event-bad-task', task: 'unknown', result: 'success', occurredAt: NOW },
      { id: 'short', task: 'tweet-post', result: 'success', occurredAt: NOW },
      { id: 'event-limited-1', task: 'timeline-reply', result: 'limited', errorCode: 'Risk Blocked', occurredAt: NOW - 1000 },
    ],
  }, NOW)

  assert.equal(report.ok, true)
  assert.equal(report.accountHandle, 'tuaran') // #915 站点统一小写
  assert.deepEqual(report.events.map((event) => event.id), ['event-success-1', 'event-limited-1'])
  assert.equal(report.events[1].errorCode, '')
  assert.equal(normalizeCommunityActionReport({ deviceId: 'short', platform: 'x' }, NOW).ok, false)
})

test('authorization requires the stored report secret', () => {
  assert.deepEqual(communityActionAuthorized('', ''), { ok: false, status: 503, error: 'SECRET_NOT_CONFIGURED' })
  assert.deepEqual(communityActionAuthorized('nope', 'secret-value'), { ok: false, status: 401, error: 'UNAUTHORIZED' })
  assert.deepEqual(communityActionAuthorized('secret-value', 'secret-value'), { ok: true })
  assert.equal(COMMUNITY_ACTION_SECRET_HEADER, 'x-community-action-secret')
})

test('device attention only carries known login and account-access states', () => {
  assert.equal(normalizeCommunityAttention(' Account-Access '), 'account-access')
  assert.equal(normalizeCommunityAttention('login'), 'login')
  assert.equal(normalizeCommunityAttention('offline'), '')
  assert.equal(normalizeCommunityActionReport({ deviceId: 'device-x-001', platform: 'x', attention: 'login' }, NOW).attention, 'login')
  assert.equal(normalizeCommunityActionReport({ deviceId: 'device-x-001', platform: 'x' }, NOW).attention, null)
  const monitor = presentExtensionMonitor({
    platform: 'x', now: NOW,
    devices: [{ id: 'x-device', account_handle: 'writer', extension_version: '5.53.3', last_seen_at: NOW, attention: 'account-access' }],
  })
  assert.equal(monitor.devices[0].attention, 'account-access')
  const center = presentCommunityActionCenter({
    now: NOW,
    devices: [{ id: 'xhs-device', platform: 'xhs', account_handle: 'writer', last_seen_at: NOW, attention: 'login' }],
  })
  assert.equal(center.devices[0].attention, 'login')
})

test('Juejin reports and devices retain their platform in the center', () => {
  const report = normalizeCommunityActionReport({
    deviceId: 'device-juejin-001',
    platform: 'juejin',
    events: [{ id: 'event-juejin-001', task: 'daily-checkin', result: 'success', occurredAt: NOW }],
  }, NOW)
  assert.equal(report.ok, true)
  assert.equal(report.events[0].task, 'daily-checkin')
  assert.equal(juejinReceipt.normalizeEvent({ task: 'article-post', result: 'success' }).task, 'article-post')
  const center = presentCommunityActionCenter({
    now: NOW,
    devices: [{ id: 'device-juejin-001', platform: 'juejin', account_handle: 'writer', last_seen_at: NOW }],
    counts: [{ platform: 'juejin', task: 'daily-checkin', result: 'success', count: 1 }],
  })
  assert.equal(center.devices[0].platform, 'juejin')
  assert.equal(center.tasks.find((task) => task.task === 'daily-checkin').success, 1)
})

test('unchanged heartbeats avoid runtime writes while task transitions refresh immediately', async () => {
  const writes = []
  let previous = null
  const db = {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async first() { return sql.startsWith('SELECT flow_phase') ? previous : null },
            async all() { return { results: [] } },
            async run() {
              writes.push({ sql, args })
              if (sql.includes('INSERT INTO x_extension_runtime')) {
                previous = { flow_phase: args[2], tasks_json: args[3], reported_at: args[4] }
              }
              return { meta: { changes: 1 } }
            },
          }
        },
      }
    },
  }
  const body = { deviceId: 'device-x-throttle', platform: 'x', extensionVersion: '3.32.17', runtime: {
    phase: 'running', tasks: [{ mode: 'timeline', phase: 'running', updatedAt: NOW }],
  } }
  await recordCommunityActionReport(db, body, NOW)
  await recordCommunityActionReport(db, { ...body, runtime: { ...body.runtime, tasks: [{ ...body.runtime.tasks[0], updatedAt: NOW + 1000, detail: '扫描中' }] } }, NOW + 1000)
  assert.equal(writes.filter((item) => item.sql.includes('INSERT INTO x_extension_runtime')).length, 1)
  assert.match(writes[0].sql, /last_seen_at <= \?/)
  await recordCommunityActionReport(db, { ...body, runtime: { ...body.runtime, tasks: [{ mode: 'timeline', phase: 'paused', waitUntil: NOW + 600000 }] } }, NOW + 2000)
  assert.equal(writes.filter((item) => item.sql.includes('INSERT INTO x_extension_runtime')).length, 2)
  await recordCommunityActionReport(db, { ...body, runtime: { ...body.runtime, tasks: [{ mode: 'timeline', phase: 'paused', waitUntil: NOW + 600000 }] } }, NOW + 2 * 60 * 1000 + 2000)
  assert.equal(writes.filter((item) => item.sql.includes('INSERT INTO x_extension_runtime')).length, 3)
})

test('center summary counts today by task and marks a fresh device online', () => {
  const summary = presentCommunityActionCenter({
    now: NOW,
    devices: [
      { id: 'device-x-001', platform: 'x', extension_version: '3.6.40', account_handle: 'Tuaran', last_seen_at: NOW - 60 * 1000, created_at: NOW },
      { id: 'device-xhs-1', platform: 'xhs', extension_version: '0.2.3', account_handle: '', last_seen_at: NOW - 30 * 60 * 1000, created_at: NOW },
    ],
    counts: [
      { platform: 'x', task: 'timeline-reply', result: 'success', count: 2 },
      { platform: 'xhs', task: 'note-post', result: 'limited', count: 1 },
    ],
    recent: [
      { id: 'event-success-1', device_id: 'device-x-001', platform: 'x', task: 'timeline-reply', result: 'success', target_id: '123', account_handle: 'Tuaran', error_code: '', extension_version: '3.6.40', occurred_at: NOW },
    ],
  })

  assert.equal(summary.todaySuccess, 2)
  assert.equal(summary.tasks.find((task) => task.task === 'timeline-reply').success, 2)
  assert.equal(summary.tasks.find((task) => task.task === 'note-post').limited, 1)
  assert.equal(summary.tasks.length, COMMUNITY_ACTION_TASKS.length)
  assert.deepEqual(summary.devices.map((device) => device.online), [true])
  assert.equal(summary.recent[0].taskLabel, '评论首页')
  assert.equal(shanghaiDayStart(NOW), Date.parse('2026-10-12T00:00:00+08:00'))
})

test('recording upserts the device and ignores a duplicate event id', async () => {
  const calls = []
  const db = {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async run() {
              calls.push({ sql, args })
              const duplicate = sql.includes('INSERT OR IGNORE') && calls.filter((call) => call.args[0] === args[0]).length > 1
              return { meta: { changes: duplicate ? 0 : sql.includes('INSERT OR IGNORE') ? 2 : 1 } }
            },
          }
        },
      }
    },
  }
  const body = {
    deviceId: 'device-x-001',
    platform: 'x',
    extensionVersion: '3.6.40',
    accountHandle: 'Tuaran',
    events: [{ id: 'event-success-1', task: 'tweet-post', result: 'success', targetId: 'src-1', occurredAt: NOW }],
  }

  const first = await recordCommunityActionReport(db, body, NOW)
  const second = await recordCommunityActionReport(db, body, NOW)
  assert.equal(first.accepted, 1)
  assert.equal(second.accepted, 0)
  assert.match(calls[0].sql, /community_action_devices/)
  assert.equal(calls[0].args[1], 'x')
  assert.match(calls[1].sql, /INSERT OR IGNORE/)
  assert.equal(calls[1].args[3], 'tweet-post')
})

test('extension receipt queues events and flushes them when a secret is saved', async () => {
  const store = {}
  const requests = []
  globalThis.chrome = {
    storage: {
      local: {
        async get(key) { return { [key]: store[key] } },
        async set(payload) { Object.assign(store, payload) },
      },
    },
    runtime: {
      getManifest() { return { version: '3.6.40' } },
    },
  }
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options })
    return { ok: true, async json() { return { commands: [] } } }
  }

  try {
    const queued = await xReceipt.accept({ task: 'timeline-reply', result: 'success', targetId: '99', accountHandle: '@Tuaran' })
    assert.equal(queued.queued, true)
    assert.equal(requests.length, 0)
    assert.equal(store.xrcCommunityReport.queue.length, 1)

    await xReceipt.saveSecret('secret-value')
    assert.equal(requests.length, 1)
    assert.equal(requests[0].url, xReceipt.REPORT_URL)
    assert.equal(requests[0].options.headers['x-community-action-secret'], 'secret-value')
    const body = JSON.parse(requests[0].options.body)
    assert.equal(body.platform, 'x')
    assert.equal(body.events[0].task, 'timeline-reply')
    assert.equal(body.events[0].accountHandle, 'Tuaran')
    assert.deepEqual(store.xrcCommunityReport.queue, [])

    assert.equal(xhsReceipt.normalizeEvent({ task: 'note-post', result: 'success', targetId: 'qbitai:title' }).task, 'note-post')
    assert.equal(xhsReceipt.normalizeEvent({ task: 'timeline-reply', result: 'success' }), null)
  } finally {
    delete globalThis.chrome
    delete globalThis.fetch
  }
})

test('非 X 的匿名心跳不读写设备，具名心跳正常写入', async () => {
  for (const platform of ['juejin', 'xhs', 'csdn', 'github']) {
    const report = { platform, deviceId: 'device-001' }
    for (const accountHandle of ['', '  ', '@default', 'unknown', 'null', 'undefined', '0']) {
      assert.equal((await recordCommunityActionReport({}, { ...report, accountHandle }, NOW)).skipped, true)
    }
    const writes = []
    const db = { prepare(sql) { return { bind(...args) { return { async run() { writes.push({ sql, args }) } } } } } }
    await recordCommunityActionReport(db, { ...report, accountHandle: '@Writer' }, NOW)
    assert.equal(writes.length, 1)
    assert.equal(writes[0].args[3], 'writer')
  }
})

test('补传回执不让旧账号重新上线，也不把匿名动作归给新账号', async () => {
  const writes = []
  const db = { prepare(sql) { return { bind(...args) { return { async run() {
    writes.push({ sql, args })
    return { meta: { changes: 1 } }
  } } } } } }
  const event = { id: 'event-001', task: 'daily-checkin', result: 'success', accountHandle: 'old' }
  const report = { platform: 'juejin', deviceId: 'device-001', events: [event] }
  assert.equal((await recordCommunityActionReport(db, report, NOW)).accepted, 1)
  assert.equal(writes.length, 1)
  assert.match(writes[0].sql, /community_action_events/)
  assert.equal(writes[0].args[6], 'old')
  await recordCommunityActionReport(db, {
    ...report, accountHandle: 'next', events: [{ ...event, id: 'event-002', accountHandle: '' }],
  }, NOW)
  assert.equal(writes[1].args[3], 'next')
  assert.equal(writes[2].args[6], '')
})
