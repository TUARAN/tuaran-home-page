import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { followups } from '../lib/admin/taskPool/followups.mjs'
import { seed } from '../lib/admin/taskPool/seed.mjs'
import { valid, schedule, effort } from '../lib/admin/taskPool/plan.mjs'
import { handlePool } from '../lib/admin/taskPool/store.mjs'
import { snapshot } from '../scripts/task-pool/quota.mjs'
const now = Date.now()
const windowFor = (left, hrs = 12) => ({ left, at: now, reset: now + hrs * 3600000 })
test('储备任务唯一、有验收要求且默认不执行', () => {
  const data = seed()
  assert.equal(data.tasks.length, 36)
  assert.ok(valid(data))
  assert.equal(schedule(data, [windowFor(100)], now, true).queue.length, 0)
  data.tasks.push(data.tasks[0])
  assert.equal(valid(data), false)
})
test('最低窗口、保留线与累计预算', () => {
  const d = seed()
  for (let left = 0; left <= 100; left++) {
    const a = schedule(d, [windowFor(100), windowFor(left)], now)
    assert.ok(a.queue.reduce((s, t) => s + effort[t.size], 0) <= Math.max(0, left - 20))
    if (left <= 20) assert.equal(a.queue.length, 0)
  }
})
test('高余量保留大任务优先，低余量临近重置先排小任务', () => {
  const d = seed()
  assert.equal(schedule(d, [windowFor(94)], now).queue[0].size, '中')
  assert.equal(schedule(d, [windowFor(94, 1)], now).queue[0].size, '中')
  assert.equal(schedule(d, [windowFor(79, 4)], now).queue[0].size, '小')
  assert.deepEqual(schedule(d, [windowFor(100, 0)], now).queue, [])
})
test('手动余量、过期、缺失、非授权和其他模型不会触发无人值守', () => {
  const d = seed()
  d.tasks[0].auto = true
  d.manual.Codex = windowFor(98)
  assert.ok(schedule(d, [], now).queue.length)
  for (const live of [[], [windowFor(20)], [{ ...windowFor(90), at: now - 16 * 60000 }]]) {
    assert.deepEqual(schedule(d, live, now, true).queue, [])
  }
  assert.deepEqual(schedule(d, [windowFor(97)], now, true).queue, [d.tasks[0]])
  d.tasks[0].model = 'Claude'
  assert.equal(valid(d), false)
  assert.equal(schedule(d, [windowFor(97)], now, true).queue.length, 0)
})
test('日志仅提取有效额度窗口', () => {
  const r = {
    limit_id: 'codex',
    primary: { used_percent: 2.2, resets_at: 1900000000, window_minutes: 300 },
    secondary: null,
  }
  const e = { timestamp: new Date(now).toISOString(), payload: { type: 'token_count', rate_limits: r } }
  assert.deepEqual(snapshot(e), [{ left: 97, reset: 1900000000000, at: now, minutes: 300 }])
  r.primary.used_percent = -1
  assert.deepEqual(snapshot(e), [])
})
test('站长权限、同源、持久化、输入约束与版本冲突', async () => {
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE site_settings(key TEXT PRIMARY KEY,value TEXT,updated_at INTEGER,updated_by TEXT)')
  const deps = {
    getOwnerOrReject: () => ({ ok: true, user: { login: 'test' } }),
    getD1: () => ({
      prepare(sql) {
        const stmt = db.prepare(sql)
        return {
          bind: (...args) => ({ first: () => stmt.get(...args), run: () => ({ meta: stmt.run(...args) }) }),
        }
      },
    }),
  }
  const url = 'https://test.invalid'
  const post = (body, origin = url) =>
    handlePool(
      new Request(url, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
      deps,
    )
  const read = () => handlePool(new Request(url), deps)
  const denied = await handlePool(new Request(url), {
    getOwnerOrReject: () => ({ ok: false, response: new Response(null, { status: 403 }) }),
  })
  assert.equal(denied.status, 403)
  const d = await (await read()).json()
  assert.equal((await post(d, 'https://other.invalid')).status, 403)
  assert.equal((await post({ ...d, reserve: 0 })).status, 400)
  d.tasks[0].title = '修改任务'
  assert.equal((await post(d)).status, 200)
  assert.equal((await post(d)).status, 409)
  const saved = await (await read()).json()
  assert.equal(saved.revision, 1)
  assert.equal(saved.tasks[0].title, '修改任务')
  db.close()
})

test('开发预览不访问线上数据', async () => {
  const response = await handlePool(new Request('http://localhost'), {
    getOwnerOrReject: () => ({ ok: true, localPreview: true }),
    getD1: () => {
      throw Error('预览不能连接 D1')
    },
  })
  const body = await response.json()
  assert.equal(body.preview, true)
  assert.ok(valid(body))
})

test('计划开始日之前不参与调度', () => {
  const d = seed()
  d.tasks = [{ ...d.tasks[0], day: '2026-12-28', auto: true }]
  const at = Date.parse('2026-12-27T15:59:00Z')
  const w = { left: 90, reset: at + 3600000, at }
  assert.equal(schedule(d, [w], at, true).queue.length, 0)
  assert.equal(schedule(d, [w], at + 60000, true).queue.length, 1)
  d.tasks[0].day = '2026-02-30'
  assert.equal(valid(d), false)
})

test('设备只写额度，拒绝无授权、额外字段和旧快照回滚', async () => {
  const { writeQuota, readQuota } = await import('../lib/admin/taskPool/onlineQuota.mjs')
  const { createHash, randomBytes } = await import('node:crypto')
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE site_settings(key TEXT PRIMARY KEY,value TEXT,updated_at INTEGER,updated_by TEXT)')
  const key = randomBytes(32).toString('hex')
  db.prepare('INSERT INTO site_settings(key,value) VALUES(?,?)').run(
    'private.tony-quota.writer-sha256',
    createHash('sha256').update(key).digest('hex'),
  )
  const getD1 = () => ({
    prepare(sql) {
      const stmt = db.prepare(sql)
      return { bind: (...args) => ({ first: () => stmt.get(...args), run: () => stmt.run(...args) }) }
    },
  })
  const send = async (w, token = key) =>
    (
      await writeQuota(
        new Request('https://example.org', {
          method: 'PUT',
          headers: { authorization: 'Bearer ' + token },
          body: JSON.stringify([w]),
        }),
        getD1,
      )
    ).status
  const w = { ...windowFor(77), minutes: 10080 }
  assert.equal(await send(w, '0'.repeat(64)), 403)
  assert.equal(await send({ ...w, content: 'x' }), 400)
  assert.equal(await send(w), 204)
  assert.equal(await send({ ...w, at: w.at - 10000, left: 34 }), 204)
  assert.deepEqual(await readQuota(getD1()), [w])
  db.close()
})

test('四小时边界、并列最低窗口、重置后恢复及单项上限', () => {
  const d = seed(now)
  const large = { ...d.tasks[0], id: 'large', size: '大' }
  d.tasks = [large, { ...d.tasks[0], size: '小' }]
  for (const left of [80, 88, 100]) {
    assert.equal(schedule(d, [windowFor(left, 1)], now).queue[0].id, 'large')
  }
  const low = windowFor(79)
  const soon = windowFor(79, 4)
  assert.deepEqual(schedule(d, [low, { ...soon, reset: soon.reset + 1 }], now).queue, [d.tasks[1]])
  for (const windows of [[low, soon], [soon, low]]) {
    assert.deepEqual(schedule(d, windows, now).queue, [d.tasks[1], large])
  }
  assert.deepEqual(schedule(d, [windowFor(100, 0), low], now).queue, [])
  assert.deepEqual(schedule(d, [windowFor(100), low], now).queue, [d.tasks[1]])
  d.tasks[1].priority = 3
  large.priority = 2
  assert.equal(schedule(d, [windowFor(100)], now).queue[0].size, '小')
})

test('从报告生成有验收要求的开发储备，不复制正文、不循环、不自动授权', () => {
  const d = seed(now)
  assert.deepEqual(followups(d), [])
  for (const t of d.tasks) Object.assign(t, { stage: '待验收', result: '私密正文' })
  const original = structuredClone(d)
  const cards = followups(d, now)
  assert.deepEqual(d, original)
  assert.equal(cards.length, 8)
  assert.ok(cards.every(t => t.size === '大' && t.stage === '已准备' && !t.auto && t.goal.includes('测试结果')))
  assert.ok(!JSON.stringify(cards).includes('私密正文'))
  const next = { ...d, tasks: [...d.tasks, ...cards] }
  assert.ok(valid(next))
  assert.deepEqual(followups(next), [])
  assert.deepEqual(schedule(next, [windowFor(88)], now, true).queue, [])
  assert.equal(schedule(next, [windowFor(88)], now).queue.length, 4)
  d.tasks[1].title = '已改作他用'
  assert.equal(followups(d).length, 7)
  d.tasks.push({ ...cards[1], id: 'custom' })
  assert.equal(followups(d).length, 6)
  d.tasks = Array.from({ length: 500 }, (_, i) => d.tasks[i] || { ...d.tasks[0], id: 'extra-' + i })
  assert.deepEqual(followups(d), [])
})

test('交付清单直接读正文，只下载待验收，不把储备或失败算作产出', async () => {
  const { deliveries, deliveryText, deliveryPanel } = await import('../lib/admin/taskPool/panel.mjs')
  const tasks = [
    { id: 'a', title: '<草稿>', stage: '待验收', result: '</pre><script>alert(1)</script>' },
    { id: 'b', title: '代码', stage: '待验收', result: 'https://github.com/TUARAN/tuaran-home-page/pull/1343' },
    { id: 'c', title: '未执行', stage: '已准备', auto: false },
    { id: 'd', title: '失败', stage: '暂停', result: '私人错误信息' },
    { id: 'e', title: '空卡', stage: '待验收', result: ' ' },
  ]
  const summary = deliveries(tasks)
  assert.equal(summary.review.length, 2)
  assert.equal(summary.linked.length, 1)
  assert.equal(summary.reports.length, 1)
  assert.equal(summary.authorized, 0)
  assert.equal(summary.ready.length, 1)
  assert.match(deliveryText(tasks), /<草稿>/)
  assert.doesNotMatch(deliveryText(tasks), /私人错误信息|未执行|空卡/)
  assert.doesNotMatch(deliveryPanel(tasks), /<script>|私人错误信息/)
  assert.match(deliveryPanel(tasks), /&lt;script&gt;/)
  assert.doesNotMatch(deliveryPanel([]), /download-results/)
})
