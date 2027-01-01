import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'

import { readExtensionMonitor } from '../../lib/community/communityActions.js'
import { interactionAgentHandles } from '../../lib/interaction/agentPool.js'
import { publicMonitorPayload } from '../../lib/x/workbench/monitorPublic.js'
import { WORKBENCH_PLATFORMS } from '../../lib/x/workbench/platforms.mjs'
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
    assert.ok(handles.every(h => h && h.length <= 40 && h === h.toLowerCase()))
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
  assert.match(ops, /monitor\?scope=ops&account=__all__/)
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
