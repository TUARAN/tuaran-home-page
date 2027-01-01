import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const dir = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)
const require = createRequire(import.meta.url)
const poolApi = require('../../tools/x-reply-clipboard-extension/taskPool.js')
const planner = require('../../tools/x-reply-clipboard-extension/agentPlanner.js')
const create = require('../../tools/x-reply-clipboard-extension/profileCoordinator.js')

function setup({ answer, dispatch, pendingManual } = {}) {
  const events = []
  const sources = [
    { platform: 'x', account: 'privateName', tasks: [
      { taskId: 'notifications', priority: 10, alwaysFirst: true },
      { taskId: 'mutual-unfollow', priority: 3 },
      { taskId: 'reply-dm', nextAt: Date.now() + 60000 }
    ] },
    { platform: 'csdn', account: 'otherName', tasks: [{ taskId: 'broadcast', priority: 5 }] }
  ]
  const coordinator = create({
    poolApi, pendingManual, maintain: async () => {},
    snapshot: async () => poolApi.buildPool(sources),
    select: cards => planner.choosePoolTask(cards, async (provider, system, user, options) => {
      const rows = JSON.parse(user)
      events.push(['select', rows.map(row => row[2]), user])
      return answer(rows, sources, options)
    }, { timeoutMs: 30 }),
    dispatch: async card => {
      events.push(['dispatch', card.key])
      return dispatch ? dispatch(card) : { ok: true }
    },
    record: async decision => events.push(['record', decision.source])
  })
  return { coordinator, events, sources }
}

test('Harness 只能选择候选序号，允许取关与群发，候选不携带账号或冷却中的任务', async () => {
  const { coordinator, events } = setup({ answer: () => '{"index":2}' })
  const result = await coordinator.tick()
  assert.deepEqual(events[0][1], ['notifications', 'mutual-unfollow', 'broadcast'])
  assert.doesNotMatch(events[0][2], /privateName|otherName/)
  assert.equal(result.decision.key, 'csdn:otherName:broadcast')
  assert.equal(result.decision.source, 'harness')
})

test('超时取消请求、模型失败、越界与夹带写指令均只按本地优先级派发一次', async () => {
  let signal
  for (const answer of [
    () => { throw new Error('unavailable') }, () => '{"index":9}', () => '{"index":2,"tool":"start"}',
    () => '{"index":"2"}', () => 'bad response',
    (_rows, _sources, options) => { signal = options.signal; return new Promise(() => {}) }
  ]) {
    const { coordinator, events } = setup({ answer })
    const { decision } = await coordinator.tick()
    assert.equal(decision.key, 'x:privateName:notifications')
    assert.equal(decision.source, 'fallback')
    assert.equal(events.filter(([kind]) => kind === 'dispatch').length, 1)
  }
  assert.ok(signal.aborted)
})

test('模型返回期间换号、达到上限或出现新占用，旧候选不能执行', async () => {
  for (const change of [
    sources => { sources[1].account = 'changed' },
    sources => { sources[1].tasks[0].quotaReached = true },
    sources => { sources[0].tasks[2].active = true }
  ]) {
    const { coordinator, events } = setup({ answer: (_rows, sources) => {
      sources[0].tasks.forEach(card => { card.enabled = false })
      change(sources)
      return '{"index":2}'
    } })
    await coordinator.tick()
    assert.equal(events.length, 1)
  }
})

test('多平台同时唤醒合并为一轮，执行器拒绝后不再尝试其他任务', async () => {
  const { coordinator, events } = setup({ answer: () => '{"index":1}', dispatch: () => ({ ok: false }) })
  await Promise.all(Array.from({ length: 15 }, () => coordinator.tick()))
  assert.deepEqual(events.map(([kind]) => kind), ['select', 'dispatch'])
  assert.equal(events[1][1], 'x:privateName:mutual-unfollow')
})

test('手动执行与自动执行共用串行队列，不能跨平台抢占', async () => {
  const { coordinator, events, sources } = setup({ answer: () => '{"index":2}', dispatch: () => {
    sources[1].tasks[0].active = true
    return { ok: true }
  } })
  const [, manual] = await Promise.all([coordinator.tick(), coordinator.manual('x', () => assert.fail('slot busy'))])
  assert.equal(manual.ok, false)
  await coordinator.tick()
  assert.equal(events.filter(([kind]) => kind === 'select').length, 1)
})

// Run the same classic service worker as Chrome, with actual adapters, storage,
// alarms and message listeners. Only browser tabs and model I/O are simulated.
function worker() {
  const listeners = [], alarms = [], dispatched = [], registered = new Set()
  const read = file => readFileSync(new URL(file, dir), 'utf8')
  const data = { xhsiaTasks: { enabled: { comment: true, private: false, poster: false } } }
  const local = {
    async get(keys) {
      return structuredClone(Object.fromEntries((Array.isArray(keys) ? keys : [keys]).filter(k => k in data).map(k => [k, data[k]])))
    },
    async set(patch) { Object.assign(data, structuredClone(patch)) },
    async remove(key) { delete data[key] }
  }
  const event = { addListener() {} }
  const tabs = [
    { id: 1, url: 'https://www.xiaohongshu.com/explore', platform: 'xhs', account: 'abcdef123' },
    { id: 2, url: 'https://juejin.cn/user/center/signin', platform: 'juejin', account: '12345678' }
  ]
  const chrome = {
    runtime: { onMessage: { addListener: fn => listeners.push(fn) }, onInstalled: event, onStartup: event },
    alarms: { onAlarm: { addListener: fn => alarms.push(fn) }, create(name) { registered.add(name) }, clear(name) { registered.delete(name) } },
    storage: { local, onChanged: event },
    tabs: {
      onRemoved: event, onUpdated: event,
      async get(id) { return tabs.find(t => t.id === id) },
      async query({ url }) { return tabs.filter(t => url.some(pattern => t.url.startsWith(pattern.split('*')[0]) && !pattern.includes('://*.'))) },
      async update(id, changes) { return Object.assign(await this.get(id), changes) },
      async sendMessage(id, message) {
        const tab = await this.get(id)
        if (message.type === 'xrc-session-account') return { accountHandle: tab.account }
        if (message.type === 'xrc-pool-probe') return { platform: tab.platform, account: tab.account }
        if (/run-task|run-now|feed-run/.test(message.type)) dispatched.push([id, message.task])
        return { ok: true }
      }
    }
  }
  const ctx = vm.createContext({ chrome, console, URL, AbortController, setTimeout, clearTimeout,
    importScripts: (...files) => files.forEach(run) })
  function run(filename) { vm.runInContext(read(filename), ctx, { filename }) }
  run(JSON.parse(read('manifest.json')).background.service_worker)
  const send = type => new Promise((resolve, reject) => {
    for (const listener of listeners) if (listener({ type }, {}, resolve) === true) return
    reject(new Error('Missing listener ' + type))
  })
  return { data, tabs, ctx, registered, send, dispatched, alarm: () => alarms.forEach(fn => fn({ name: 'xrc-profile-pool' })) }
}

test('完整 worker 在 X 关闭时仍由 Profile 闹钟跨站选中小红书，站内旧队列不重复派发', async () => {
  const { ctx, registered, send, alarm, dispatched, data } = worker()
  assert.ok(registered.has('xrc-profile-pool'))
  const { pool } = await send('xrc-task-pool-snapshot')
  assert.deepEqual([...new Set(pool.cards.map(card => card.platform))], ['x', 'juejin', 'xhs', 'csdn'])
  assert.ok(pool.cards.some(card => card.platform === 'juejin' && !card.eligibleReason))
  assert.ok(pool.cards.some(card => card.platform === 'xhs' && !card.eligibleReason))
  assert.ok(pool.cards.filter(card => card.platform === 'x').every(card => card.eligibleReason))
  let calls = 0
  ctx.callPlannerProvider = async (_provider, _system, user) => {
    calls++
    const chosen = JSON.parse(user).find(row => row[1] === 'xhs' && row[2] === 'comment')
    return JSON.stringify({ index: chosen[0] })
  }
  alarm()
  const schedulers = Array.from(ctx.createPlatformScheduler.platforms.values(), entry => entry.scheduler)
  await Promise.all(schedulers.map(s => s.serialize(() => s.kick())))
  await ctx.XrcProfileCoordinator.tick()
  await ctx.XrcProfileCoordinator.tick()
  assert.equal(calls, 1)
  assert.deepEqual(dispatched, [[1, 'comment']])
  assert.equal(data.xhsiaScheduler.poolAccount, 'abcdef123')
  assert.equal(data.xrcPoolDecision.source, 'harness')
  const tools = ctx.agentHarnessTools()
  assert.equal((await tools['taskPool.next'].run()).next, null)
  assert.equal((await tools['taskPool.snapshot'].run()).eligible.length, 0)
})

test('完整 worker 选中已勾选的 X 私信，复用指定工作页并保留唯一执行位', async () => {
  const { ctx, tabs, dispatched, data, send } = worker()
  const plan = await ctx.readTaskSchedule()
  const tab = { id: 3, platform: 'x', account: 'Alice', url: 'https://x.com/home' }
  tabs.push(tab)
  Object.assign(plan, { enabled: true, workTabId: tab.id, accountHandle: tab.account, strategyVersion: 4,
    dailyPlan: { startHour: 0, endHour: 24 } })
  plan.rules['reply-dm'].enabled = true
  data.xrcTaskSchedule = structuredClone(plan)
  data.xrcPluginRuntime = { tasks: { likes: {} } }
  const before = structuredClone(data)
  const { pool } = await send('xrc-task-pool-snapshot')
  assert.deepEqual(data, before, '查看卡片不应迁移旧状态或生成额度')
  assert.equal(pool.cards.find(c => c.taskId === 'reply-dm').eligibleReason, '')
  ctx.callPlannerProvider = async (_provider, _system, user) => {
    const row = JSON.parse(user).find(row => row[2] === 'reply-dm')
    return JSON.stringify({ index: row[0] })
  }
  const result = await ctx.XrcProfileCoordinator.tick()
  assert.equal(result.ok, true, result.reason)
  assert.equal(result.decision.source, 'harness')
  assert.equal(data.xrcTaskSchedule.current, 'reply-dm')
  assert.equal(data.xrcTaskSchedule.workTabId, tab.id)
  assert.equal(new URL(tab.url).pathname, '/i/chat')
  assert.match(tab.url, /xrcAssistant=reply-dm/)
  assert.equal(data.xrcPluginRuntime.tasks['reply-dm'].phase, 'starting')
  assert.deepEqual(dispatched, [])
  const manual = await ctx.XrcProfileCoordinator.manual('csdn', () => assert.fail('执行位已被 X 占用'))
  assert.equal(manual.ok, false)
})

test('自动更新等待其他站释放执行位，X 排班已关闭也能在空闲时更新', async () => {
  const { ctx, data, dispatched } = worker()
  let updates = 0
  ctx.XrcLocalDevUpdate.status = async () => ({ phase: 'waiting' })
  ctx.XrcLocalDevUpdate.applyNow = async () => { updates++; return { ok: true } }
  data.xhsiaScheduler = { tabId: 1, activeTask: 'comment', poolAccount: 'abcdef123', dispatchedAt: Date.now() }
  assert.equal((await ctx.XrcProfileCoordinator.tick()).skipped, 'occupied')
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(updates, 0)
  delete data.xhsiaScheduler
  assert.equal((await ctx.XrcProfileCoordinator.tick()).skipped, 'maintenance')
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(updates, 1)
  assert.deepEqual(dispatched, [])
})

test('确认退出 X 后，旧任务让出执行位，原排班和风险等待保留', async () => {
  const { ctx, data, tabs, dispatched } = worker()
  const plan = await ctx.readTaskSchedule()
  const resumeAt = Date.now() + 3600000
  tabs.push({ id: 3, platform: 'x', account: '', url: 'https://x.com/i/flow/login' })
  data.xrcTaskSchedule = { ...plan, enabled: true, workTabId: 3, accountHandle: 'Alice', strategyVersion: 4,
    current: 'timeline', items: { notifications: { reason: '限制冷却', resumeAt } } }
  ctx.callPlannerProvider = async (_provider, _system, user) => {
    const candidates = JSON.parse(user)
    const row = candidates.find(row => row[1] === 'xhs' && row[2] === 'comment')
    return JSON.stringify({ index: row[0] })
  }
  await ctx.XrcProfileCoordinator.tick()
  assert.deepEqual(dispatched, [[1, 'comment']])
  assert.equal(data.xrcTaskSchedule.current, '')
  assert.equal(data.xrcTaskSchedule.enabled, true)
  assert.equal(data.xrcTaskSchedule.items.notifications.resumeAt, resumeAt)
})

test('X 执行器最后一次检查拒绝选择后新增的点赞冷却', async () => {
  const { ctx, data, tabs, send } = worker()
  const plan = await ctx.readTaskSchedule()
  tabs.push({ id: 3, platform: 'x', account: 'Alice', url: 'https://x.com/home' })
  data.xrcTaskSchedule = { ...plan, enabled: true, workTabId: 3, accountHandle: 'Alice', strategyVersion: 4 }
  data.xrcTaskSchedule.rules['likes-posts'].enabled = true
  const { pool } = await send('xrc-task-pool-snapshot')
  const card = pool.cards.find(card => card.taskId === 'likes-posts')
  assert.equal(card.eligibleReason, '')
  data['xrcAutoLikeCooldownV2:alice'] = { until: Date.now() + 600000 }
  const result = await ctx.dispatchProfileCard(card)
  assert.equal(result.ok, false)
  assert.equal(result.reason, '冷却中')
  assert.equal(data.xrcTaskSchedule.current, '')
})
