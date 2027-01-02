import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import vm from 'node:vm'

import { readExtensionMonitor, recordCommunityActionReport } from '../../lib/community/communityActions.js'
import { interactionAgentHandles } from '../../lib/interaction/agentPool.js'
import { publicMonitorPayload } from '../../lib/x/workbench/monitorPublic.js'
import { handleWorkbench } from '../../lib/x/workbench/workbenchHttp.js'
import { WORKBENCH_PLATFORMS, isWorkbenchPlatform, workbenchPlatform } from '../../lib/x/workbench/platforms.mjs'
import { showcaseAccounts } from '../../lib/x/workbench/showcase.js'

const now = Date.parse('2027-01-01T09:00:00+08:00')
const date = '2027-01-01'

function fixture(t) {
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  const migrate = (name) => sql.exec(readFileSync(new URL(`../../migrations/${name}.sql`, import.meta.url), 'utf8'))
  for (const name of [
    '0109_community_actions', '0112_x_extension_daily_reports', '0115_x_extension_runtime',
    '0117_community_action_daily_counts', '0172_community_account_profiles', '0173_community_account_profile_details',
  ]) migrate(name)
  const db = {
    prepare(query) {
      const statement = sql.prepare(query)
      const bind = (...values) => ({
        all: () => ({ results: statement.all(...values) }),
        first: () => statement.get(...values),
        run: () => ({ meta: { changes: statement.run(...values).changes } }),
      })
      return { bind, ...bind() }
    },
  }
  function add(platform, handle, i) {
    const id = 'device-' + i
    const task = platform === 'x' ? 'timeline-reply' : 'recommend-comment'
    sql.prepare('INSERT INTO community_action_devices (id, platform, account_handle, last_seen_at, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, platform, handle, now - 100 + i, now - 200)
    sql.prepare('INSERT INTO community_action_events (id, device_id, platform, task, result, account_handle, occurred_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run('event-' + i, id, platform, task, 'success', handle, now - 100 + i, now)
    if (platform === 'x') {
      sql.prepare('INSERT INTO x_extension_daily_reports (device_id, report_date, account_handle, comments, uploaded_at) VALUES (?, ?, ?, ?, ?)')
        .run(id, date, handle, i, now - 100 + i)
      sql.prepare('INSERT INTO x_extension_runtime (device_id, account_handle, flow_phase, reported_at) VALUES (?, ?, ?, ?)')
        .run(id, handle, 'running', now - 100 + i)
    } else {
      sql.prepare('INSERT INTO community_account_profiles (platform, account_handle, display_name, followers, observed_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(platform, handle, handle, i, now - 100 + i, now)
    }
  }
  return { db, sql, migrate, add }
}

test('公开范围来自站长名录，各平台均有显式配置', () => {
  assert.deepEqual(showcaseAccounts('x'), interactionAgentHandles().map(handle => handle.toLowerCase()))
  for (const { id } of WORKBENCH_PLATFORMS) {
    const handles = showcaseAccounts(id)
    assert.ok(handles.length > 0, id)
    assert.equal(handles.length, new Set(handles).size)
    assert.ok(handles.every(h => h && h.length <= (id === 'x' ? 40 : 80) && h === h.toLowerCase()))
  }
  assert.deepEqual(showcaseAccounts('unregistered'), [])
})

test('新账号的心跳、事件、资料和粉丝数不能挤掉公开账号或进入统计，兼容旧表', async t => {
  const { db, add, migrate } = fixture(t)
  const platform = 'xhs'
  const showcase = showcaseAccounts(platform)
  add(platform, showcase[0], 1)
  for (let i = 2; i <= 50; i++) add(platform, 'private-' + i, i)
  for (const upgraded of [false, true]) {
    if (upgraded) migrate('0175_community_action_device_attention')
    const result = await readExtensionMonitor(db, { now, platform, showcase, accountHandle: '__all__' })
    const payload = publicMonitorPayload(result)
    assert.deepEqual(payload.accounts, showcase)
    assert.deepEqual(payload.devices.map(d => d.accountHandle), showcase)
    assert.deepEqual(payload.accountProfiles.map(a => a.followers), [1])
    assert.equal(payload.tasks.find(t => t.task === 'recommend-comment').success, 1)
    assert.equal(payload.trend.at(-1).success, 1)
    assert.equal(payload.devices[0].lastAction.occurredAt, now - 99)
    assert.doesNotMatch(JSON.stringify(payload), /private-|device-|"commands"|"events"/)
  }
  const ops = publicMonitorPayload(await readExtensionMonitor(db, { platform, now }), { owner: true })
  assert.ok(ops.events.some(e => e.accountHandle === 'private-50'))
  assert.ok(ops.devices.some(d => d.id === 'device-50'))
})

test('X 汇总、单账号和旧版日报都限制在公开范围，重复读取不串缓存', async t => {
  const { db, add, migrate } = fixture(t)
  const showcase = showcaseAccounts('x').slice(0, 2)
  add('x', showcase[0], 1)
  add('x', showcase[1], 2)
  for (let i = 3; i <= 45; i++) add('x', 'private-' + i, i)
  const read = (accountHandle, handles = showcase) => readExtensionMonitor(db, { now, platform: 'x', showcase: handles, accountHandle })
  const all = await read()
  assert.equal(all.dailyMigrationRequired, true)
  assert.equal(all.reportTotal, 2)
  assert.equal(all.eventTotal, 2)
  assert.equal(all.devices.length, 2)
  assert.equal(all.trend.at(-1).success, 2)
  assert.equal(all.tasks.find(t => t.task === 'timeline-reply').success, 2)
  assert.doesNotMatch(JSON.stringify(publicMonitorPayload(all)), /private-|device-|"commands"|"events"/)
  for (const name of [
    '0119_x_extension_daily_report_posts', '0126_x_extension_daily_report_prunes',
    '0127_x_extension_daily_report_comment_splits', '0128_x_extension_daily_report_reply_prunes',
    '0138_x_extension_daily_report_community_shares',
  ]) migrate(name)
  const one = await read('@' + showcase[0].toUpperCase())
  assert.equal(one.dailyMigrationRequired, false)
  assert.equal(one.reportTotal, 1)
  assert.equal(one.dailyReports[0].comments, 1)
  assert.equal(one.trend.at(-1).success, 1)
  assert.equal((await read('__all__', [showcase[1]])).eventTotal, 1)
  assert.equal((await read('__all__')).eventTotal, 2)
  await assert.rejects(read('private-3'), /ACCOUNT_NOT_PUBLIC/)
  await assert.rejects(read('__all__', []), /ACCOUNT_NOT_PUBLIC/)
})

test('仅站长运维台显式申请管理数据，公开请求使用展示名单', () => {
  const route = readFileSync(new URL('../../lib/x/workbench/routes/monitor.js', import.meta.url), 'utf8')
  const ops = readFileSync(new URL('../../app/(x)/x-workbench/ops/PluginConsole.jsx', import.meta.url), 'utf8')
  assert.match(ops, /monitor\?scope=ops&account=\$\{encodeURIComponent\(handle \|\| '__all__'\)\}/)
  assert.match(ops, /选择动作明细账号/)
  assert.match(ops, /event\.accountHandle/)
  assert.match(route, /const ops = url.searchParams.get\('scope'\) === 'ops'/)
  assert.match(route, /const owner = ops && isOwnerUser\(user\)/)
  assert.match(route, /showcase: owner \? null : showcaseAccounts\(platform\)/)
  assert.match(route, /status: 404, error: 'ACCOUNT_NOT_PUBLIC'/)
})

test('同名账号的跨平台任务池快照不能挤掉 X 设备运行状态', async t => {
  const { db, sql, add } = fixture(t)
  const showcase = showcaseAccounts('x').slice(0, 1)
  add('x', showcase[0], 1)
  const insert = sql.prepare("INSERT INTO x_extension_runtime (device_id, account_handle, flow_phase, reported_at) VALUES (?, ?, 'profile-pool', ?)")
  for (let i = 1; i <= 31; i++) insert.run('pool-' + i, showcase[0], now)
  for (const handles of [null, showcase]) {
    const result = await readExtensionMonitor(db, { now, platform: 'x', showcase: handles })
    assert.equal(result.devices[0].telemetry, true)
  }
})

test('公开日报汇总当日全部展示设备，后台明细仍按页读取', async t => {
  const { db, add } = fixture(t)
  const showcase = showcaseAccounts('x').slice(0, 1)
  for (let i = 1; i <= 21; i++) add('x', showcase[0], i)
  add('x', 'private-user', 99)
  const result = await readExtensionMonitor(db, { now, showcase })
  assert.equal(result.reportTotal, 21)
  assert.equal(publicMonitorPayload(result).reports.reduce((sum, row) => sum + row.comments, 0), 231)
  const ops = await readExtensionMonitor(db, { now, accountHandle: '__all__' })
  assert.equal(ops.reportTotal, 22)
  assert.equal(ops.dailyReports.length, 20)
})

// 保留真实 GET、展示范围、SQL 和公开投影，仅替代 Cloudflare binding、登录态和时钟。
function monitorRoute(db, owner = false) {
  const code = readFileSync(new URL('../../lib/x/workbench/routes/monitor.js', import.meta.url), 'utf8')
    .replace(/^import .*$/gm, '').replaceAll('export function ', 'function ')
  const context = {
    URL, RangeError, handleWorkbench, showcaseAccounts, publicMonitorPayload, workbenchPlatform, isWorkbenchPlatform,
    getD1: () => db, getUserFromRequest: () => owner ? { id: 'owner' } : null, isOwnerUser: user => user?.id === 'owner',
    readExtensionMonitor: (binding, options) => readExtensionMonitor(binding, { ...options, now }),
  }
  vm.runInNewContext(code, context)
  return query => context.GET(new Request('https://x.2aran.com/api/x-workbench/monitor?' + new URLSearchParams(query)))
}

test('六平台从上报到监控按账号和北京时间统计，重复回执、私有账号与空心跳不增加公开日报', async t => {
  const { db, migrate } = fixture(t)
  for (const migration of [
    '0119_x_extension_daily_report_posts', '0126_x_extension_daily_report_prunes',
    '0127_x_extension_daily_report_comment_splits', '0128_x_extension_daily_report_reply_prunes',
    '0138_x_extension_daily_report_community_shares', '0174_zhihu_toutiao_community_actions', '0175_community_action_device_attention',
  ]) migrate(migration)
  const get = monitorRoute(db)
  const ops = monitorRoute(db, true)
  assert.equal((await get({ platform: 'unknown' })).status, 400)
  for (const [platform, task, metric] of [
    ['x', 'tweet-post', 'posts'], ['juejin', 'feed-article-comment', 'comments'], ['csdn', 'article-like', 'likes'],
    ['xhs', 'note-post', 'posts'], ['zhihu', 'zhihu-comment', 'comments'], ['toutiao', 'toutiao-follow', 'follows'],
  ]) {
    const handle = showcaseAccounts(platform)[0]
    const report = { platform, accountHandle: handle, deviceId: 'device-' + platform }
    const query = { platform, account: '@' + handle.toUpperCase() }
    await recordCommunityActionReport(db, report, now)
    assert.deepEqual((await (await get(query)).json()).reports, [])
    const events = ['success', 'failed', 'skipped', 'limited'].map((result, i) => ({
      task, result, id: platform + '-result-' + i, accountHandle: handle, occurredAt: now - i,
    }))
    events.push({ ...events[0], id: platform + '-yesterday', occurredAt: Date.parse('2026-12-31T23:59:59+08:00') })
    events.push({ ...events[0], id: platform + '-private', accountHandle: 'private-user' })
    const batch = { ...report, events }
    if (platform === 'x') batch.dailyReport = {
      date, accountHandle: handle, counts: { comments: 0, likes: 0, follows: 0, unfollows: 0, followBacks: 0, posts: 1 },
    }
    assert.equal((await recordCommunityActionReport(db, batch, now)).accepted, 6)
    assert.equal((await recordCommunityActionReport(db, batch, now)).accepted, 0)
    const result = await (await get(query)).json()
    assert.equal(result.platform, platform)
    assert.equal(result.accountHandle, handle)
    assert.equal(result.reports.length, 1)
    assert.equal(result.reports[0][metric], 1)
    if (platform !== 'x') {
      assert.equal(result.reports[0].source, 'receipts')
      assert.equal(result.reports[0].lastEventAt, now)
      assert.equal(result.reports[0].uploadedAt, undefined)
    } else assert.equal(result.reports[0].uploadedAt, now)
    assert.deepEqual(result.trend.at(-1), { date, success: 1, failed: 1, skipped: 1, limited: 1 })
    assert.equal(result.trend.at(-2).success, 1)
    assert.equal(result.tasks.find(item => item.task === task).success, 1)
    assert.equal((await get({ platform, account: 'private-user', scope: 'ops' })).status, 404)
    assert.doesNotMatch(JSON.stringify(result), /private-user|device-|"events"|"targetId"/)
    const own = await (await ops({ ...query, scope: 'ops' })).json()
    assert.equal(own.events.length, 4)
    assert.ok(own.events.every(event => event.task === task && event.accountHandle === handle))
  }
})

test('长账号前缀相同仍独立统计，跨账号日报合计覆盖全部回执，按账号查看不串页', async t => {
  const { db, migrate } = fixture(t)
  migrate('0174_zhihu_toutiao_community_actions')
  migrate('0175_community_action_device_attention')
  const platform = 'toutiao'
  const prefix = showcaseAccounts(platform)[0].slice(0, 40)
  const showcase = [prefix + 'one', prefix + 'two']
  for (const accountHandle of showcase) {
    const send = events => recordCommunityActionReport(db, { platform, accountHandle, deviceId: 'device-' + accountHandle, events }, now)
    const events = Array.from({ length: 21 }, (_, i) => ({
      id: accountHandle + '-' + i, accountHandle, task: 'toutiao-like', result: 'success', occurredAt: now - i,
    }))
    await send(events.slice(0, 20))
    await send(events.slice(20))
  }
  const read = options => readExtensionMonitor(db, { now, platform, ...options })
  const result = await read({ showcase })
  assert.equal(result.tasks.find(task => task.task === 'toutiao-like').success, 42)
  assert.deepEqual(result.dailyReports.map(r => [r.accountHandle, r.likes]), showcase.map(h => [h, 21]))
  assert.equal((await read({ showcase, accountHandle: showcase[0] })).eventTotal, 21)
  const ops = await read({})
  assert.equal(ops.events.length, 20)
  assert.equal(ops.dailyReports.length, 2)
  assert.deepEqual((await read({ showcase: [prefix] })).dailyReports, [])
})
