import test from 'node:test'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { normalizePoolReport, readOwnerTaskPool } from '../../lib/community/schedulePool.js'
import { COMMUNITY_ACTION_SECRET_HEADER, normalizeCommunityActionReport, recordCommunityActionReport, normalizeXRuntime } from '../../lib/community/communityActions.js'
import { X_EXTENSION_TASK_SHELF } from '../../lib/community/xExtensionTaskShelf.js'

const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
const now = Date.parse('2027-01-01T11:00:00+08:00')
const task = id => ({ id, state: 'ready', score: 9, weight: 4 })
const pool = id => ({ at: now, strategy: '创作优先', tasks: [task(id)] })
function fixture(t) {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  for (const migration of ['0109_community_actions', '0115_x_extension_runtime', '0117_community_action_daily_counts', '0174_zhihu_toutiao_community_actions', '0175_community_action_device_attention']) {
    sqlite.exec(read('migrations/' + migration + '.sql'))
  }
  const db = { prepare(sql) {
    const stmt = sqlite.prepare(sql)
    const query = (...values) => ({
      async run() { return { meta: { changes: stmt.run(...values).changes } } },
      async all() { return { results: stmt.all(...values) } },
      async first() { return stmt.get(...values) || null },
    })
    return { ...query(), bind: query }
  } }
  return { db, sqlite }
}

test('站长排班台只接收注册任务、合法策略和近期快照，过滤重复与私密字段', () => {
  const clean = pool('pin')
  const raw = { ...clean, role: '私密', tasks: [
    { ...task('pin'), text: '私信原文' }, task('pin'), task('broadcast'), task('__proto__'),
    { ...task('article'), score: 23 }, { ...task('follow'), weight: -10 },
  ] }
  assert.deepEqual(normalizePoolReport('juejin', raw, now), clean)
  const broadcast = { ...pool('broadcast'), strategy: '对话优先 · 减少群发' }
  assert.deepEqual(normalizePoolReport('csdn', broadcast, now), broadcast)
  const combined = { ...clean, strategy: '对话、连接优先 · 减少创作' }
  assert.deepEqual(normalizePoolReport('juejin', combined, now), combined)
  assert.equal(normalizePoolReport('xhs', raw, now), null)
  assert.equal(normalizePoolReport('juejin', { ...raw, strategy: '任意输入' }, now), null)
  assert.equal(normalizePoolReport('juejin', raw, now + 300001), null)
  assert.equal(normalizePoolReport('juejin', raw, now - 60001), null)
  const tasks = X_EXTENSION_TASK_SHELF.map(({ id }) => task(id))
  assert.equal(tasks.length, 22)
  assert.deepEqual(normalizePoolReport('x', { ...clean, tasks }, now).tasks, tasks)
  const runtime = normalizeXRuntime({ phase: 'idle', tasks: tasks.map(({ id }) => ({ mode: id, phase: 'idle' })) }, now)
  assert.equal(runtime.tasks.length, 22)
})

test('六个平台心跳同名账号互相隔离，换号、退出、过期与空数据不展示旧计划', async t => {
  const { db, sqlite } = fixture(t)
  const report = (platform, id) => ({
    platform, deviceId: 'local-device-' + platform, accountHandle: '@Alice', pool: pool(id),
    ...(platform === 'x' ? { runtime: { phase: 'idle', tasks: [] } } : {}),
  })
  assert.deepEqual(await readOwnerTaskPool(db, now), [])
  for (const [platform, id] of Object.entries({ x: 'reply-dm', csdn: 'broadcast', juejin: 'pin', xhs: 'poster', zhihu: 'like', toutiao: 'comment' })) {
    assert.equal((await recordCommunityActionReport(db, report(platform, id), now)).ok, true)
  }
  const rows = await readOwnerTaskPool(db, now)
  assert.deepEqual(rows.map(r => r.platform).sort(), ['csdn', 'juejin', 'toutiao', 'x', 'xhs', 'zhihu'])
  assert.ok(rows.every(r => r.account === 'alice' && r.tasks.length === 1 && r.tasks[0].label && r.tasks[0].action))
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM x_extension_runtime WHERE flow_phase != 'profile-pool'").get().n, 1)
  await recordCommunityActionReport(db, { ...report('x', 'timeline'), accountHandle: 'Bob', pool: null }, now + 1)
  await recordCommunityActionReport(db, { ...report('juejin', 'pin'), accountHandle: 'Bob', pool: null }, now + 2)
  await recordCommunityActionReport(db, { ...report('csdn', 'broadcast'), accountHandle: '', attention: 'login' }, now + 3)
  assert.deepEqual((await readOwnerTaskPool(db, now + 4)).map(row => row.platform).sort(), ['toutiao', 'xhs', 'zhihu'])
  assert.deepEqual(await readOwnerTaskPool(db, now + 300001), [])
})

test('策略或任务状态变化立即更新，普通心跳省写入，缺少摘要的回执不会抹掉同账号快照', async t => {
  const { db, sqlite } = fixture(t)
  const report = { platform: 'x', accountHandle: 'Alice', deviceId: 'test-device', runtime: { phase: 'idle', tasks: [] } }
  const send = (time, snapshot) => recordCommunityActionReport(db, { ...report, pool: snapshot }, time)
  const updated = () => sqlite.prepare('SELECT reported_at FROM x_extension_runtime').get().reported_at
  await send(now, pool('timeline'))
  await send(now + 1, { ...pool('timeline'), at: now + 1 })
  assert.equal(updated(), now)
  await send(now + 2, { ...pool('timeline'), strategy: '减少对话', at: now + 2 })
  assert.equal(updated(), now + 2)
  await send(now + 3, { ...pool('timeline'), strategy: '减少对话', at: now + 3, tasks: [{ ...task('timeline'), state: 'blocked' }] })
  assert.equal(updated(), now + 3)
  await send(now + 120004)
  assert.equal(updated(), now + 120004)
  const [row] = await readOwnerTaskPool(db, now + 120004)
  assert.equal(row.strategy, '减少对话')
  assert.equal(row.tasks[0].state, 'blocked')
  assert.equal(row.at, now + 3)
})

test('排班 API 限站长，界面只提供展示筛选和远程操作，移除逐项排班写入', () => {
  const route = read('lib/x/workbench/routes/pool.js')
  assert.match(route, /!isOwnerUser[\s\S]*403[\s\S]*await readOwnerTaskPool/)
  assert.doesNotMatch(route, /allowAnonymousGet|function POST/)
  assert.match(read('app/api/x-workbench/[...path]/route.js'), /routes\/pool/)
  const poolView = read('app/(x)/x-workbench/ops/SchedulePool.jsx')
  assert.match(poolView, /call\('\/pool'/)
  assert.match(poolView, /按账号筛选/)
  assert.match(poolView, /按动作筛选/)
  assert.match(poolView, /row\.strategy/)
  assert.match(poolView, /task\.weight/)
  const remote = read('app/(x)/x-workbench/ops/PluginConsole.jsx')
  assert.doesNotMatch(poolView + remote, /toggleRule|pendingRules|type="checkbox"/)
})

test('匿名登录异常只更新已授权的同平台设备，正常心跳限频，恢复登录立即解除标记', async t => {
  const { db, sqlite } = fixture(t)
  const report = { deviceId: 'test-device', platform: 'zhihu', accountHandle: 'Alice', attention: '', pool: pool('like') }
  await recordCommunityActionReport(db, report, now)
  const device = () => sqlite.prepare('SELECT * FROM community_action_devices').get()
  await recordCommunityActionReport(db, report, now + 1)
  assert.equal(device().last_seen_at, now)
  const code = read('app/api/community-actions/report/route.js')
    .replace(/^import [\s\S]*? from '[^']+'$/gm, '').replaceAll('export ', '')
  const context = {
    getD1: () => db, Response, normalizeCommunityActionReport, COMMUNITY_ACTION_SECRET_HEADER,
    authorizeCommunitySecret: (_, key, options) => {
      assert.equal(options.bind, false)
      return { ok: true, kind: 'person', bound: true, invite: { deviceId: key } }
    },
    recordCommunityActionReport: (binding, body) => recordCommunityActionReport(binding, body, now + 2),
  }
  vm.runInNewContext(code, context)
  const logout = async (platform, key) => (await context.POST(new Request('https://2aran.com/api/community-actions/report', {
    method: 'POST', headers: { [COMMUNITY_ACTION_SECRET_HEADER]: key },
    body: JSON.stringify({ platform, attention: 'login', deviceId: report.deviceId }),
  }))).json()
  assert.equal((await logout('zhihu', 'other-device')).skipped, true)
  await logout('toutiao', report.deviceId)
  assert.equal(device().attention, '')
  await logout('zhihu', report.deviceId)
  assert.equal(device().attention, 'login')
  assert.equal(device().account_handle, 'alice')
  assert.deepEqual(await readOwnerTaskPool(db, now + 2), [])
  await recordCommunityActionReport(db, report, now + 3)
  assert.equal(device().attention, '')
  assert.equal(device().last_seen_at, now + 3)
})
