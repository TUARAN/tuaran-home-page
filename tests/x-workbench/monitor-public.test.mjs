import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { monitorAccountRows, publicMonitorPayload, splitStaleOfflineDevices, summarizeReports, summarizeTaskSuccesses } from '../../lib/x/workbench/monitorPublic.js'

const source = (rel) => readFile(new URL(`../../${rel}`, import.meta.url), 'utf8')

const sample = {
  now: 1764000000000,
  selectedDate: '2026-11-25',
  minDate: '2025-11-25',
  maxDate: '2026-11-25',
  latestExtensionVersion: '1.9.3',
  accounts: ['TarsixSevenEig'],
  countsMigrationRequired: false,
  migrationRequired: false,
  devices: [{
    id: 'device-secret-0001',
    accountHandle: 'TarsixSevenEig',
    online: true,
    telemetry: true,
    phase: 'running',
    extensionVersion: '1.9.3',
    updateAvailable: true,
    lastSeenAt: 1763999000000,
    schedule: { enabled: true, current: 'day', rules: { day: {} } },
    commands: [{ id: 'c1', command: 'flow-start' }],
    lastAction: { task: 'timeline-reply', taskLabel: '评论首页', result: 'success', occurredAt: 1763998800000, targetId: '1899999', errorCode: 'x-1' },
    lastFailure: { task: 'kol-reply', taskLabel: '评论大V', result: 'limited', occurredAt: 1763990000000, targetId: '1898888', errorCode: 'rate-limit' },
  }],
  tasks: [{ task: 'timeline-reply', label: '评论首页', success: 12, failed: 1, skipped: 0, limited: 2 }],
  trend: [{ date: '2026-11-25', success: 12, failed: 1, skipped: 0, limited: 2, tasks: { 'timeline-reply': { success: 12 } } }],
  dailyReports: [{ deviceId: 'device-secret-0001', accountHandle: 'TarsixSevenEig', posts: 3, comments: 12, likes: 5, follows: 2, followBacks: 1, unfollows: 0, timelineComments: 8, notificationComments: 2, kolComments: 2, uploadedAt: 1763990000000 }],
}

test('公开投影剥离设备 ID、目标 ID 与错误码', () => {
  const payload = publicMonitorPayload(sample)
  const device = payload.devices[0]
  assert.equal(payload.owner, false)
  assert.equal(device.id, undefined)
  assert.equal(device.commands, undefined)
  assert.equal(device.lastAction.targetId, undefined)
  assert.equal(device.lastAction.errorCode, undefined)
  assert.equal(device.lastAction.taskLabel, '评论首页')
  assert.deepEqual(device.schedule, { enabled: true, current: 'day' })
  assert.equal(payload.reports[0].deviceId, undefined)
  assert.equal(payload.reports[0].accountHandle, 'TarsixSevenEig')
  assert.equal(payload.trend[0].tasks, undefined)
})

test('账号资料投影保留约数标记，未标记的不带多余字段', () => {
  const payload = publicMonitorPayload({
    ...sample,
    accountProfiles: [
      { accountHandle: 'tarsixseveneig1', followers: 10700, following: 8805, followersApproximate: true, observedAt: 1 },
      { accountHandle: 'tuaranx', followers: 100, following: 50, observedAt: 2 },
    ],
  })
  assert.equal(payload.accountProfiles[0].followersApproximate, true)
  assert.equal(payload.accountProfiles[0].followingApproximate, undefined)
  assert.equal('followersApproximate' in payload.accountProfiles[1], false)
})

test('站长登录时附带 device_id 用于下发指令', () => {
  const payload = publicMonitorPayload(sample, { owner: true })
  assert.equal(payload.owner, true)
  assert.equal(payload.devices[0].id, 'device-secret-0001')
  assert.equal(payload.devices[0].lastAction.errorCode, undefined)
})

test('站长控制台数据：排班规则、指令回执与动作明细只给站长', () => {
  const rich = {
    ...sample,
    devices: [{
      ...sample.devices[0],
      schedule: {
        enabled: true,
        current: 'timeline',
        rules: [{ mode: 'timeline', enabled: true, priority: 8, window: 'all' }],
        facing: { running: 1, waiting: 2, needs: 0, stopped: 3 },
      },
      commands: [{ id: 'c1', command: 'schedule-set', status: 'pending', mode: '', modeLabel: '排班', createdAt: 1763990000000, result: '' }],
      groups: [{ id: 'reply', label: '评论', tasks: [{ mode: 'timeline', label: '评论首页', phase: 'running', priority: 8, detail: '正在评论', waitUntil: 0 }] }],
    }],
    events: [{ id: 'e1', task: 'timeline-reply', taskLabel: '评论首页', result: 'success', accountHandle: 'TarsixSevenEig', occurredAt: 1763990000000, errorCode: 'x-1', targetId: '1899' }],
  }
  const owner = publicMonitorPayload(rich, { owner: true })
  assert.deepEqual(owner.devices[0].schedule.rules, [{ mode: 'timeline', enabled: true, priority: 8, window: 'all' }])
  assert.equal(owner.devices[0].commands[0].command, 'schedule-set')
  assert.equal(owner.devices[0].groups[0].tasks[0].label, '评论首页')
  assert.equal(owner.events[0].errorCode, 'x-1')
  assert.equal(owner.events[0].targetId, '1899')

  const guest = publicMonitorPayload(rich)
  assert.equal(guest.events, undefined)
  assert.equal(guest.devices[0].commands, undefined)
  assert.equal(guest.devices[0].groups, undefined)
  assert.deepEqual(guest.devices[0].schedule, { enabled: true, current: 'timeline' })
})

test('日报汇总八类，与插件日报面板同一套；关注并入回关，缺失字段按 0', () => {
  assert.deepEqual(summarizeReports([
    { posts: 3, comments: 12, likes: 5, follows: 2, followBacks: 1, unfollows: 4, communityShares: 2, prunes: 1, replyPrunes: 3 },
    { posts: 1, comments: 2 },
    null,
  ]), { comments: 14, likes: 5, follows: 3, unfollows: 4, posts: 4, communityShares: 2, prunes: 1, replyPrunes: 3 })
  assert.deepEqual(summarizeReports(null), {
    comments: 0, likes: 0, follows: 0, unfollows: 0, posts: 0, communityShares: 0, prunes: 0, replyPrunes: 0,
  })
})

test('公开监控路由允许匿名读取，并挂在 x-workbench 路由表上', async () => {
  const [route, dispatch] = await Promise.all([
    source('lib/x/workbench/routes/monitor.js'),
    source('app/api/x-workbench/[...path]/route.js'),
  ])
  assert.match(route, /allowAnonymousGet: true/)
  assert.match(route, /platformParam|platform =/)
  assert.match(route, /readExtensionMonitor\(db,\s*\{[\s\S]*platform/)
  assert.match(route, /isOwnerUser\(user\)/)
  assert.match(dispatch, /import \* as monitor from/)
  assert.match(dispatch, /leaderboard, monitor, observe/)
})

test('X 监控与排班在 X 站后台，主站不再保留插件监控页', async () => {
  const [ops, consoleSrc, community] = await Promise.all([
    source('app/(x)/x-workbench/OperatorClient.jsx'),
    source('app/(x)/x-workbench/ops/PluginConsole.jsx'),
    source('app/(admin)/admin/community-actions/CommunityActionsClient.jsx'),
  ])
  assert.match(ops, /<PluginConsole view="devices" platform="x" \/>/)
  assert.match(ops, /<PluginConsole view="devices" platform=\{platform\} \/>/)
  assert.match(ops, /<SchedulePool \/>/)
  assert.match(ops, /<PluginConsole view="schedule" platform="x" \/>/)
  assert.match(ops, /<PluginConsole view="events" platform=\{platform\} \/>/)
  assert.match(consoleSrc, /export default function PluginConsole\(\{ view = 'devices', platform = 'x' \}\)/)
  assert.doesNotMatch(consoleSrc, /opsPlatformTabs/)
  assert.doesNotMatch(consoleSrc, /type="checkbox"|toggleRule|参与排班|pendingRules/)
  assert.match(consoleSrc, /全部任务/)
  assert.match(consoleSrc, /task-start/)
  assert.match(consoleSrc, /动作明细/)
  assert.doesNotMatch(community, /\/admin\/community-actions\/monitor/)
  assert.match(community, /x-workbench\/ops/)
})

test('首页按平台页签渲染 MonitorSection，账号选择由首页统一管理', async () => {
  const [home, section, picker] = await Promise.all([
    source('app/(x)/x-workbench/WorkbenchClient.jsx'),
    source('app/(x)/x-workbench/MonitorSection.jsx'),
    source('app/(x)/x-workbench/PlatformPicker.jsx'),
  ])
  assert.match(home, /<PlatformDataBoard platform=\{platform\} onSelect=\{selectPlatform\} \/>/)
  assert.match(home, /<MonitorSection/)
  assert.match(home, /view=\{detailTab\}/)
  assert.match(home, /account=\{platform === 'x' \? account : ''\}/)
  assert.match(home, /onAccountChange=\{selectAccount\}/)
  assert.match(home, /const DETAIL_TABS =/)
  assert.match(home, /setDetailTab/)
  assert.match(home, /useWorkbenchPlatform/)
  assert.match(picker, /if \(next !== 'x'\) url\.searchParams\.delete\('account'\)/)
  assert.match(section, /workbenchPlatform\(platform\).label/)
  assert.match(section, /view = 'accounts'/)
  assert.match(section, /onAccountChange/)
  assert.match(section, /useState\(true\)/) // calendarOpen 默认展开
  assert.match(section, /OBSERVED_AGENTS/)
  assert.match(section, /platform=\$\{encodeURIComponent\(platform\)\}/)
  assert.match(section, /account=\$\{encodeURIComponent\(queryAccount\)\}/)
  assert.match(section, /changeAccount/)
  assert.match(section, /aria-expanded=\{calendarOpen\}/)
  assert.match(section, /useState\(false\)/) // 过时离线实例默认折叠
  assert.match(section, /splitStaleOfflineDevices/)
  assert.match(section, /owner=\{platform === 'x' && data\?\.owner\}/)
  assert.match(section, /owner && OBSERVED_AGENTS\.some/)
  assert.match(section, /admin\.2aran\.com\/admin\/operation-tasks\?account=.*encodeURIComponent\(device.accountHandle\)/)
  assert.doesNotMatch(section, /URLSearchParams\(window.location.search\).get\('account'\)/)
  assert.doesNotMatch(section, /\/commands|method: 'POST'|operation_actions/) // 只给入口，站长指令仍在 ops
  assert.doesNotMatch(section, /s\[`/)
})

test('离线且版本低于现场最高版本的实例归入折叠', () => {
  const devices = [
    { id: 'live', phase: 'running', extensionVersion: '5.22.1', accountHandle: 'tuaranx' },
    { id: 'same', phase: 'offline', extensionVersion: '5.22.1', accountHandle: 'tuaran003' },
    { id: 'old-a', phase: 'offline', extensionVersion: '5.10.1', accountHandle: 'drbenjamin81269' },
    { id: 'current-paused', phase: 'paused', extensionVersion: '5.22.1', accountHandle: 'drbenjamin81269' },
    { id: 'old-b', phase: 'offline', extensionVersion: '5.10.1', accountHandle: 'mhnchebokldif' },
    { id: 'blank', phase: 'offline', extensionVersion: '', accountHandle: 'unknown' },
  ]
  const { current, stale } = splitStaleOfflineDevices(devices)
  assert.deepEqual(stale.map((device) => device.id), ['old-a', 'old-b'])
  assert.deepEqual(current.map((device) => device.id), ['live', 'same', 'current-paused', 'blank'])
})

test('没有日报时，八类按任务成功回执汇总', () => {
  const counts = summarizeTaskSuccesses([
    { task: 'mutual-target-follow', success: 36 },
    { task: 'mutual-search-follow', success: 5 },
    { task: 'mutual-follow-back', success: 2 },
    { task: 'timeline-reply', success: 1 },
    { task: 'notification-reply', success: 1 },
    { task: 'kol-reply', success: 1 },
    { task: 'post-like', success: 3 },
    { task: 'reply-like', success: 1 },
    { task: 'mutual-unfollow', success: 4 },
    { task: 'mutual-unfollow-non-sc', success: 1 },
    { task: 'tweet-post', success: 1 },
    { task: 'community-share', success: 2 },
    { task: 'post-prune', success: 1 },
    { task: 'reply-prune', success: 1 },
    { task: 'article-draft', success: 9 },
    { task: 'timeline-reply', success: 0, failed: 5 },
  ])
  assert.deepEqual(counts, {
    comments: 3,
    likes: 4,
    follows: 43,
    unfollows: 5,
    posts: 1,
    communityShares: 2,
    prunes: 1,
    replyPrunes: 1,
  })
  assert.deepEqual(summarizeTaskSuccesses(null).follows, 0)
})

test('没有更高版本可比时，离线实例留在主列表', () => {
  const devices = [{ id: 'only', phase: 'offline', extensionVersion: '5.10.1' }]
  const { current, stale } = splitStaleOfflineDevices(devices)
  assert.equal(stale.length, 0)
  assert.equal(current.length, 1)
  assert.deepEqual(splitStaleOfflineDevices(null), { current: [], stale: [] })
})

test('站点最新版本可排除旧版本离线实例；公开设备保留有限的异常分类', () => {
  const devices = [
    { id: 'old', phase: 'offline', extensionVersion: '5.10.1' },
    { id: 'fresh-offline', phase: 'offline', extensionVersion: '5.53.3' },
    { id: 'blocked', phase: 'online', extensionVersion: '5.53.3' },
  ]
  const { current, stale } = splitStaleOfflineDevices(devices, '5.53.3')
  assert.deepEqual(stale.map((device) => device.id), ['old'])
  assert.deepEqual(current.map((device) => device.id), ['fresh-offline', 'blocked'])
  const payload = publicMonitorPayload({
    ...sample,
    devices: [{
      ...sample.devices[0],
      extensionVersion: '5.53.3',
      attention: 'account-access',
    }],
  })
  assert.equal(payload.devices[0].attention, 'account-access')
  const invalid = publicMonitorPayload({ ...sample, devices: [{ ...sample.devices[0], attention: 'secret-code' }] })
  assert.equal(invalid.devices[0].attention, '')
})

test('已登记的站长账号在首次心跳前可见，收到上报后不重复计数', () => {
  for (const [platform, handle] of [['xhs', '68b313f9000000001901d07e'], ['csdn', 'aifs2025'], ['juejin', '1521379823340792']]) {
    for (const owner of [true, false]) {
      const pending = publicMonitorPayload({ platform, devices: [] }, { owner })
      assert.deepEqual(pending.accounts, [handle])
      assert.deepEqual(pending.devices, [])
      const rows = monitorAccountRows(platform, pending)
      assert.equal(rows.length, 1)
      assert.equal(rows[0].phase, 'unknown')
      assert.equal(rows[0].lastSeenAt, undefined)
      const active = publicMonitorPayload({ platform, accounts: [handle.toUpperCase()], devices: [
        { accountHandle: handle, phase: 'online', online: true, lastSeenAt: 123 },
      ] }, { owner })
      assert.deepEqual(active.accounts, [handle])
      assert.equal(monitorAccountRows(platform, active).length, 1)
      assert.equal(active.devices[0].phase, 'online')
      assert.equal(active.devices[0].lastSeenAt, 123)
    }
  }
  assert.deepEqual(monitorAccountRows('x', { accounts: ['x-user'], devices: [] }), [])
})
