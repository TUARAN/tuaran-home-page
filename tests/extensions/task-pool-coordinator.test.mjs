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
      sources[0].tasks.forEach(card => { card.paused = true })
      change(sources)
      return '{"index":2}'
    } })
    await coordinator.tick()
    assert.equal(events.length, 1)
  }
})

test('多平台同时唤醒合并为一轮，执行器拒绝后不再尝试其他任务', async () => {
  const { coordinator, events, sources } = setup({ answer: () => '{"index":0}', dispatch: () => ({ ok: false }) })
  sources[0].tasks[0].nextAt = Date.now() + 60000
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
  assert.deepEqual([...new Set(pool.cards.map(card => card.platform))], ['x', 'juejin', 'xhs', 'csdn', 'zhihu', 'toutiao'])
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
  assert.equal(data.xrcPoolWaitSince.xhs.dispatched.comment, data.xrcPoolDecision.at)
  assert.equal((await ctx.readUnifiedTaskPool()).cards.find(c => c.platform === 'xhs' && c.taskId === 'comment').lastRunAt, 0)
  const tools = ctx.agentHarnessTools()
  assert.equal((await tools['taskPool.next'].run()).next, null)
  assert.equal((await tools['taskPool.snapshot'].run()).eligible.length, 0)
})

test('完整 worker 选中旧版未勾选的 X 私信，复用指定工作页并保留唯一执行位', async () => {
  const { ctx, tabs, dispatched, data, send } = worker()
  const plan = await ctx.readTaskSchedule()
  const tab = { id: 3, platform: 'x', account: 'Alice', url: 'https://x.com/home' }
  tabs.push(tab)
  Object.assign(plan, { enabled: true, workTabId: tab.id, accountHandle: tab.account, strategyVersion: 4,
    dailyPlan: { startHour: 0, endHour: 24 } })
  plan.items.notifications = { resumeAt: Date.now() + 60000 }
  plan.rules['reply-dm'].enabled = false
  data.xrcAgentProfilesV1 = { accounts: { alice: { persona: { goal: '优先私信' } } } }
  data.xrcTaskSchedule = structuredClone(plan)
  data.xrcPluginRuntime = { tasks: { likes: {} } }
  const before = structuredClone(data)
  const { pool } = await send('xrc-task-pool-snapshot')
  assert.deepEqual(data, before, '查看卡片不应迁移旧状态或生成额度')
  assert.equal(pool.cards.find(c => c.taskId === 'reply-dm').eligibleReason, '')
  assert.equal(pool.cards.find(c => c.taskId === 'reply-dm').strategyWeight, 4)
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

test('模型只收到策略与权重，等待期间换策略后按新分数回退', async () => {
  const { coordinator, events, sources } = setup({ answer: (rows, sources) => {
    assert.equal(rows[2][7], '群发优先')
    assert.equal(rows[2][8], 4)
    sources[1].persona.goal = '减少群发'
    return '{"index":2}'
  } })
  sources[1].persona = { goal: '优先群发 这段不能给模型', role: '私密内容' }
  const { decision } = await coordinator.tick()
  assert.doesNotMatch(events[0][2], /这段不能给模型|私密内容|privateName|otherName/)
  assert.equal(decision.source, 'fallback')
  assert.equal(decision.key, 'x:privateName:notifications')
  assert.equal(events.filter(([event]) => event === 'dispatch').length, 1)
})

test('完整 worker 只读取当前平台和账号的目标，切号后按新账号重新计算', async () => {
  const { data, send, tabs } = worker()
  data.xrcPlatformProfilesV1 = {
    xhs: { abcdef123: { persona: { goal: '优先写文章，只在本地' } }, abcdef124: { persona: { goal: '优先评论' } } },
    juejin: { 12345678: { persona: { goal: '减少点赞' } } },
  }
  const { pool } = await send('xrc-task-pool-snapshot')
  const weight = (platform, task) => pool.cards.find(c => c.platform === platform && c.taskId === task).strategyWeight
  assert.equal(weight('xhs', 'poster'), 4)
  assert.equal(weight('xhs', 'comment'), 0)
  assert.equal(weight('juejin', 'pinLike'), -4)
  assert.doesNotMatch(JSON.stringify(pool), /只在本地/)
  tabs[0].account = 'abcdef124'
  const next = await send('xrc-task-pool-snapshot')
  assert.equal(next.pool.cards.find(c => c.platform === 'xhs' && c.taskId === 'comment').strategyWeight, 4)
})

test('后台休眠后会话缓存仅恢复同账号的近期摘要，无需启动一次派发', async () => {
  const saved = {}
  const session = { set: async patch => Object.assign(saved, structuredClone(patch)), get: async () => saved }
  const a = worker()
  a.ctx.chrome.storage.session = session
  a.data.xrcPlatformProfilesV1 = { xhs: { abcdef123: { persona: { goal: '优先评论 隐私文字' } } } }
  const { pool } = await a.send('xrc-task-pool-snapshot')
  await a.ctx.XrcTaskPool.remember(pool, true)
  assert.doesNotMatch(JSON.stringify(saved), /隐私文字|strategyReason/)
  const b = worker()
  b.ctx.chrome.storage.session = session
  const report = b.ctx.XrcTaskPool.heartbeatReport
  assert.equal((await report('xhs', 'abcdef123')).strategy, '对话优先')
  assert.equal(await report('xhs', 'newaccount'), null)
  assert.equal(await report('xhs', 'abcdef123', pool.generatedAt + 120001), null)
  assert.deepEqual(b.dispatched, [])
})

test('真实 worker 的两种心跳都能携带全量候选，且不会互传账号策略或触发派发', async () => {
  const { data, ctx, tabs, send, dispatched } = worker()
  data.xrcCommunityReport = { deviceId: 'test-device-x', secret: 'fixture', queue: [] }
  data.xrcAgentProfilesV1 = { accounts: { alice: { persona: { goal: '优先私信 只在本地保存' } } } }
  data.xrcPlatformProfilesV1 = { xhs: { abcdef123: { persona: { goal: '优先写文章' } } } }
  tabs.push({ id: 3, platform: 'x', account: 'Alice', url: 'https://x.com/home' })
  data.xrcTaskSchedule = { ...await ctx.readTaskSchedule(), enabled: true, workTabId: 3, accountHandle: 'Alice', strategyVersion: 4 }
  const bodies = []
  ctx.fetch = async (_url, { body }) => {
    bodies.push(JSON.parse(body))
    return { ok: true, json: async () => ({}) }
  }
  await send('xrc-task-pool-snapshot')
  await ctx.XrcCommunityReceipt.heartbeatFromBackground('Alice', { force: true })
  await ctx.XhsCommunityReceipt.heartbeatFromBackground('abcdef123')
  const heartbeats = bodies.filter(body => !body.dailyReport)
  assert.equal(heartbeats.length, 2)
  const [x, xhs] = heartbeats
  assert.equal(x.runtime.tasks.length, 22)
  assert.equal(x.pool.tasks.length, 22)
  assert.equal(x.pool.strategy, '私信优先')
  assert.equal(xhs.pool.tasks.length, 3)
  assert.equal(xhs.pool.strategy, '创作优先')
  assert.doesNotMatch(JSON.stringify(bodies), /只在本地保存/)
  assert.doesNotMatch(JSON.stringify(xhs), /alice|私信优先/i)
  assert.deepEqual(dispatched, [])
})

async function workerWithXStart({ age = 3600000, enabled = true, probe = null, account = 'Alice' } = {}) {
  const w = worker()
  const { ctx, tabs, data } = w
  const now = Date.parse('2027-01-02T15:00:00+08:00')
  vm.runInContext(`Date.now = () => ${now}`, ctx)
  tabs.push({ id: 3, platform: 'x', account, url: 'https://x.com/home' })
  const plan = await ctx.readTaskSchedule()
  data.xrcTaskSchedule = structuredClone({ ...plan, enabled, workTabId: 3, accountHandle: 'Alice', strategyVersion: 4 })
  data.xrcPluginRuntime = { flow: { phase: 'running' }, tasks: {
    timeline: { tabId: 3, phase: 'starting', startedAt: now - age, updatedAt: now - 1000 }
  } }
  const send = ctx.chrome.tabs.sendMessage.bind(ctx.chrome.tabs)
  ctx.chrome.tabs.sendMessage = async (id, message) => {
    if (message.type === 'xrc-task-state-probe') return typeof probe === 'function' ? probe(w) : probe
    return send(id, message)
  }
  ctx.callPlannerProvider = async (_provider, _system, user) => {
    const selected = JSON.parse(user).find(row => row[1] === 'xhs' && row[2] === 'comment')
    return JSON.stringify({ index: selected[0] })
  }
  return { ...w, now }
}

test('已放弃的启动不被每分钟的空探测续期，下一平台获得唯一执行位', async () => {
  for (const options of [
    {}, { probe: { ok: true, mode: 'timeline', idle: true, phase: '' } },
    { probe: { ok: true, mode: 'notifications', phase: 'idle' } },
    { probe: { ok: true, booting: true } }, { enabled: false }, { account: '' }
  ]) {
    const { ctx, data, dispatched, now } = await workerWithXStart(options)
    const item = { resumeAt: now + 600000, reason: '等待平台冷却', autoStartRecoveredAt: now - 5000 }
    data.xrcTaskSchedule.items.timeline = item
    const result = await ctx.XrcProfileCoordinator.tick()
    assert.equal(result.decision?.platform, 'xhs', JSON.stringify(options))
    assert.equal(data.xrcPluginRuntime.tasks.timeline, undefined)
    assert.equal(data.xrcTaskSchedule.enabled, options.enabled !== false)
    assert.equal(data.xrcTaskSchedule.items.timeline.resumeAt, item.resumeAt)
    assert.equal(data.xrcTaskSchedule.items.timeline.autoStartRecoveredAt, item.autoStartRecoveredAt)
    await ctx.XrcProfileCoordinator.tick()
    assert.deepEqual(dispatched, [[1, 'comment']])
  }
})

test('启动宽限期、页内活跃回报和探测期间的新心跳都保留执行位', async () => {
  for (const options of [
    { age: 89000 },
    ...['starting', 'running', 'stopping'].map(phase => ({ probe: { ok: true, mode: 'timeline', phase } })),
    { probe: async ({ ctx }) => {
      await ctx.updatePluginRuntime({ mode: 'timeline', active: true, phase: 'running' }, { tab: { id: 3 } })
      return null
    } }
  ]) {
    const { ctx, data, dispatched } = await workerWithXStart(options)
    const result = await ctx.XrcProfileCoordinator.tick()
    assert.equal(result.skipped, 'occupied', JSON.stringify(options))
    assert.equal(data.xrcPluginRuntime.tasks.timeline.phase, typeof options.probe === 'function' ? 'running' : options.probe?.phase || 'starting')
    assert.deepEqual(dispatched, [])
  }
})

test('旧版恢复请求回归普通候选，不清空失败原因、自动恢复次数或真正的手动请求', async () => {
  const { ctx, data, now } = await workerWithXStart()
  const plan = data.xrcTaskSchedule
  plan.manualFocusMode = 'timeline'
  plan.manualStartTabId = 3
  plan.items.timeline = {
    autoStartRecoveredAt: now - 1000, manualRequestedAt: now - 1000,
    reason: '已自动重新请求启动当前任务', lastStartError: '执行页没有回报启动结果'
  }
  const fixed = await ctx.readTaskSchedule()
  assert.equal(fixed.manualFocusMode, '')
  assert.equal(fixed.items.timeline.manualRequestedAt, 0)
  assert.equal(fixed.items.timeline.lastStartError, plan.items.timeline.lastStartError)
  assert.equal(await ctx.recoverExhaustedStart(fixed, 'timeline', now), false)
  data.xrcTaskSchedule.manualFocusMode = 'timeline'
  Object.assign(data.xrcTaskSchedule.items.timeline, { autoStartRecoveredAt: 0, manualRequestedAt: now })
  assert.equal((await ctx.readTaskSchedule()).manualFocusMode, 'timeline')
})

test('协调器频繁收到唤醒时只补建缺失的闹钟', async () => {
  const { ctx, registered } = worker()
  const created = []
  ctx.chrome.alarms.get = async name => registered.has(name) ? { name, periodInMinutes: 1 } : undefined
  ctx.chrome.alarms.create = name => { registered.add(name); created.push(name) }
  ctx.XrcProfileCoordinator = { tick: async () => {} }
  await ctx.tickTaskSchedule()
  assert.deepEqual(created, [])
  registered.delete('xrc-profile-pool')
  await ctx.tickTaskSchedule()
  assert.deepEqual(created, ['xrc-profile-pool'])
})

test('启动失败交回普通候选并重新累计等待时间，不能抢焦点、清空冷却或产生动作记录', async () => {
  const { ctx, data, now } = await workerWithXStart()
  const plan = data.xrcTaskSchedule
  const lastRunAt = now - 86400000
  plan.current = 'timeline'
  plan.items.timeline = { lastRunAt, resumeAt: now + 60000 }
  let activations = 0
  ctx.chrome.tabs.update = async () => { activations++ }
  assert.equal(await ctx.recoverExhaustedStart(plan, 'timeline', now), true)
  assert.equal(activations, 0)
  assert.equal(plan.manualFocusMode, '')
  assert.equal(plan.items.timeline.manualRequestedAt, 0)
  const next = (await ctx.readUnifiedTaskPool(now)).cards.find(c => c.taskId === 'timeline')
  assert.equal(next.waitSince, now)
  assert.equal(next.score, next.priority + next.strategyWeight)
  assert.equal(next.lastRunAt, lastRunAt)
  assert.ok(next.nextAt >= now + 60000)
})

test('页内拒绝启动后，重试等待不会占住下一次跨站派发', async () => {
  const probe = { ok: true, mode: 'notifications', phase: '', idle: true, owned: true }
  const { ctx, data, dispatched, now } = await workerWithXStart({ probe })
  delete data.xrcPluginRuntime
  const send = ctx.chrome.tabs.sendMessage
  let refused = 0
  ctx.chrome.tabs.sendMessage = async (id, message) => {
    if (message.type === 'xrc-task-start') {
      refused++
      return { ok: false, error: '上一轮评论任务仍在停止，请稍后重试' }
    }
    return send(id, message)
  }
  const next = ctx.callPlannerProvider
  ctx.callPlannerProvider = async (_provider, _system, user) =>
    JSON.stringify({ index: JSON.parse(user).find(row => row[2] === 'notifications')[0] })
  assert.equal((await ctx.XrcProfileCoordinator.tick()).decision?.platform, 'x')
  assert.equal(data.xrcTaskSchedule.current, 'notifications')
  assert.equal(data.xrcPluginRuntime.tasks.notifications.phase, 'starting')
  ctx.callPlannerProvider = next
  vm.runInContext(`Date.now = () => ${now + 120000}`, ctx)
  await ctx.XrcProfileCoordinator.tick()
  assert.equal(refused, 1)
  assert.equal(data.xrcTaskSchedule.current, '')
  assert.match(data.xrcTaskSchedule.items.notifications.lastStartError, /上一轮评论任务/)
  assert.equal(data.xrcPluginRuntime.tasks.notifications, undefined)
  assert.deepEqual(dispatched, [[1, 'comment']])
})

test('单项启动耗尽后不再关闭整个 X 账号赖以核对的长期执行页', async () => {
  const { ctx, now, data } = await workerWithXStart()
  delete data.xrcPluginRuntime
  const plan = data.xrcTaskSchedule
  plan.items['likes-posts'] = { blocked: true, blockedAccount: 'Alice', reason: '已重启 3 次，跳过这项任务',
    lastStartError: '执行页没有回报启动结果', resumeAt: now + 600000, reloadAttempts: 3 }
  const closed = []
  ctx.chrome.tabs.remove = async id => closed.push(id)
  assert.equal(await ctx.selfHealStartFailure(plan, now), true)
  assert.deepEqual(closed, [])
  assert.equal(data.xrcTaskSchedule.workTabId, 3)
  const item = data.xrcTaskSchedule.items['likes-posts']
  assert.equal(item.resumeAt, now + 600000)
  assert.equal(item.blocked, false)
  assert.equal(item.lastDispatchAt, now)
  assert.equal(item.selfHeal.count, 1)
})

test('过期的重试倒计时不能清掉其他执行位、风险等待、待核对或人工暂停', async () => {
  const { ctx, data, now } = await workerWithXStart()
  const plan = data.xrcTaskSchedule
  const pending = { blocked: true, reason: '启动未确认', autoReviveAt: now - 1 }
  plan.current = 'poster'
  plan.items.timeline = pending
  assert.equal(await ctx.autoReviveDue(plan, now), false)
  assert.equal(plan.current, 'poster')
  plan.current = ''
  for (const guard of [{ limitedStreak: 1 }, { manualStopped: true }, { reason: '启动未确认，结果待核对' },
    { blockedAccount: 'Bob' }, { reason: '启动未确认，遇到风险' }, { resumeAt: now + 3600000 }]) {
    plan.items.timeline = { ...pending, ...guard }
    assert.equal(await ctx.autoReviveDue(plan, now), false)
    assert.equal(plan.items.timeline.blocked, true)
  }
  plan.items.timeline = pending
  assert.equal(await ctx.autoReviveDue(plan, now), true)
  assert.equal(plan.manualFocusMode, '')
  assert.equal(plan.items.timeline.manualRequestedAt, 0)
  data.xrcTaskSchedule.items.poster = { resumeAt: now + 3600000 }
  assert.equal((await ctx.markManualTaskStart('poster', null)).ok, false)
  assert.equal(data.xrcTaskSchedule.items.poster.resumeAt, now + 3600000)
})

test('缺少 startedAt 的旧记录只借用一次探测前的时间，新一轮启动重新计时', async () => {
  const { ctx, data, now, dispatched } = await workerWithXStart()
  delete data.xrcPluginRuntime.tasks.timeline.startedAt
  for (const elapsed of [0, 60000]) {
    vm.runInContext(`Date.now = () => ${now + elapsed}`, ctx)
    assert.equal((await ctx.XrcProfileCoordinator.tick()).skipped, 'occupied')
    assert.equal(data.xrcPluginRuntime.tasks.timeline.startedAt, now - 1000)
  }
  vm.runInContext(`Date.now = () => ${now + 90000}`, ctx)
  await ctx.seedRuntimeOccupancy('timeline', 3)
  assert.equal((await ctx.XrcProfileCoordinator.tick()).skipped, 'occupied')
  assert.equal(data.xrcPluginRuntime.tasks.timeline.startedAt, now + 90000)
  vm.runInContext(`Date.now = () => ${now + 180000}`, ctx)
  await ctx.XrcProfileCoordinator.tick()
  assert.deepEqual(dispatched, [[1, 'comment']])
})

test('当前启动就算运行记录很旧，也只由 X 执行器负责恢复', async () => {
  const { ctx, data, now, dispatched } = await workerWithXStart({ probe: { ok: true, booting: true } })
  Object.assign(data.xrcTaskSchedule, { current: 'timeline', startedAt: now - 1000 })
  assert.equal((await ctx.XrcProfileCoordinator.tick()).skipped, 'occupied')
  assert.equal(data.xrcTaskSchedule.current, 'timeline')
  assert.equal(data.xrcPluginRuntime.tasks.timeline.phase, 'starting')
  assert.deepEqual(dispatched, [])
})

test('X 只在回复通过硬约束时优先处理，不抢走模型选中的其他平台任务', async () => {
  const { coordinator, events, sources } = setup({ answer: () => '{"index":1}' })
  assert.equal((await coordinator.tick()).decision.source, 'priority')
  assert.equal(events[1][1], 'x:privateName:notifications')
  sources[0].tasks[0].blocked = true
  assert.equal((await coordinator.tick()).decision.platform, 'csdn')
})

test('本机诊断记录候选、模型异常和拒绝阶段，不保存账号、页面、密钥或私信', async () => {
  const traces = []
  const cards = [
    { taskId: 'poster-mutual', quota: '0/24 · 互关帖 0/6', timing: { mutualNextAt: 0, extra: 'secret' } },
    { taskId: 'reply-dm', blocked: true, reason: '账号不匹配 secret-from-page', lastResult: 'secret-from-chat' },
    { taskId: 'poster', holdReason: '今日额度暂时读不到', quota: 'secret-from-quota' },
    { taskId: 'poster-en', holdReason: '当前账号未使用此语言的发帖任务' },
    { taskId: 'poster-premium', nextAt: Date.now() + 60000, timing: { windowAt: Date.now() + 60000 } },
    { taskId: 'poster-x', nextAt: Date.now() + 60000, timing: { riskCooldownUntil: Date.now() + 60000 } }
  ]
  const coordinator = create({
    poolApi, snapshot: async () => poolApi.buildPool([{ platform: 'x', account: 'secret-account', tasks: cards }]),
    maintain: async () => {}, select: async (_, onFailure) => { onFailure('timeout'); return null },
    dispatch: async () => ({ ok: false, error: '执行页已变化 https://secret.example/path' }),
    diagnose: trace => traces.push(trace)
  })
  assert.equal((await coordinator.tick()).ok, false)
  const [trace] = traces
  assert.equal(trace.candidates, 1)
  assert.equal(trace.tasks[0].quota, '0/24 · 互关帖 0/6')
  assert.equal(trace.tasks[1].holdReason, 'account')
  assert.equal(trace.tasks[2].holdReason, 'quota-unknown')
  assert.deepEqual(trace.tasks[0].timing, { mutualNextAt: 0 })
  assert.deepEqual(trace.tasks.slice(3).map(t => t.holdReason), ['language', 'window', 'risk'])
  assert.equal(trace.harness, 'timeout')
  assert.equal(trace.source, 'fallback')
  assert.equal(trace.failure, 'page')
  assert.equal(trace.outcome, 'rejected')
  assert.doesNotMatch(JSON.stringify(trace), /secret|https:/)
  cards[0].active = true
  await coordinator.tick()
  assert.equal(traces[1].outcome, 'occupied')
  assert.equal(traces[1].candidates, 0)
  assert.equal(traces[1].harness, 'not-called')
})

test('真实 worker 可派发互关帖和普通帖，确认发帖后互关帖等到下一时段', async () => {
  for (const mode of ['poster-mutual', 'poster', 'poster-x']) {
    const { ctx, data, now, tabs } = await workerWithXStart()
    delete data.xrcPluginRuntime
    const send = ctx.chrome.tabs.sendMessage
    ctx.chrome.tabs.sendMessage = async (id, message) => {
      if (message.type !== 'xrc-task-start') return send(id, message)
      assert.equal(id, tabs[2].id)
      assert.equal(message.mode, mode)
      assert.equal(message.accountHandle, 'Alice')
      return { ok: true, phase: 'running' }
    }
    data.xrcTaskSchedule.items.notifications = { resumeAt: now + 60000 }
    ctx.callPlannerProvider = async (_provider, _system, user) => {
      const rows = JSON.parse(user)
      return JSON.stringify({ index: rows.find(row => row[2] === mode)[0] })
    }
    const result = await ctx.XrcProfileCoordinator.tick()
    assert.equal(result.decision?.key, 'x:Alice:' + mode, JSON.stringify(result))
    assert.equal(data.xrcTaskSchedule.current, mode)
    assert.equal(data.xrcTaskSchedule.items[mode].lastDispatchAt, now)
    if (mode !== 'poster-x') {
      const kind = mode === 'poster-mutual' ? 'mutual' : 'normal'
      const verify = () => ctx.verifyPostSubmission(kind, { tab: tabs[2] })
      assert.equal((await verify()).accountHandle, 'Alice')
      assert.equal((await ctx.verifyPostSubmission(kind, { tab: { ...tabs[2], id: 88 } })).ok, false)
      tabs[2].account = 'Bob'
      assert.equal((await verify()).ok, false)
      tabs[2].account = 'Alice'
      const key = kind === 'mutual' ? 'xrcPosterPublishListMutual' : 'xrcPosterPublishList'
      data[key] = { needsReview: true }
      assert.equal((await verify()).ok, false)
      data[key] = { riskCooldownUntil: now + 60000 }
      assert.equal((await verify()).ok, false)
      delete data[key]
    }
    assert.equal(data.xrcTaskSchedule.workTabId, tabs[2].id)
    assert.equal(data.xrcPoolDiagnostics.selected, 'x/' + mode)
    assert.equal(data.xrcPoolDiagnostics.tasks.length, 43)
    assert.equal(data.xrcPoolDiagnostics.history.length, 1)
    assert.doesNotMatch(JSON.stringify(data.xrcPoolDiagnostics), /Alice|abcdef123/)
    await ctx.noteScheduledAction({ task: 'tweet-post', result: 'success' })
    const item = data.xrcTaskSchedule.items[mode]
    assert.equal(item.confirmedActions, 1)
    if (mode === 'poster-mutual') {
      assert.equal(item.mutualDaily.count, 1)
      assert.equal(item.mutualNextAt, now + 3600000)
    }
  }
})

test('从私信页轮换到评论回复时复用已登记的前台执行页', async () => {
  const { ctx, data, tabs } = await workerWithXStart()
  delete data.xrcPluginRuntime
  data.xrcCreatedExecTabs = [3]
  tabs[2].active = true
  tabs[2].url = 'https://x.com/i/chat'
  const result = await ctx.focusScheduledTask('notifications', null, { start: true, accountHandle: 'Alice' })
  assert.equal(result.tabId, 3)
  assert.equal(result.reused, true)
  assert.equal(data.xrcTaskSchedule.workTabId, 3)
  assert.match(tabs[2].url, /^https:\/\/x\.com\/notifications/)
})

test('互关帖重载确认期不冒充实际冷却，页面加载完仍须复核账号与真实间隔', async () => {
  const { ctx, data, tabs, now } = await workerWithXStart()
  delete data.xrcPluginRuntime
  const plan = data.xrcTaskSchedule
  plan.current = 'poster-mutual'
  plan.items[plan.current] = { lastStartError: '执行页没有回报启动结果' }
  await ctx.XrcPoolX.source(now, { reconcile: true })
  await ctx.countUnconfirmedRestart(plan, plan.current, 'Alice')
  assert.equal(plan.items[plan.current].bootUntil, now + 60000)
  const check = () => ctx.verifyPostSubmission('mutual', { tab: tabs[2] })
  tabs[2].status = 'loading'
  assert.equal((await check()).reason, 'loading')
  tabs[2].status = 'complete'
  assert.equal((await check()).ok, true)
  data.xrcTaskSchedule.items[plan.current].resumeAt = now + 30000
  assert.equal((await check()).ok, false)
})

async function readbackFixture(kind = 'mutual', legacy = false) {
  const { ctx, data, tabs, now } = await workerWithXStart()
  delete data.xrcPluginRuntime
  const mode = kind === 'normal' ? 'poster' : 'poster-' + kind
  const key = 'xrcPosterPublishList' + (kind === 'normal' ? '' : kind[0].toUpperCase() + kind.slice(1))
  const submittedAt = now - 18000
  const statusId = String(BigInt(now - 9000 - 1288834974657) << 22n)
  data.xrcTaskSchedule.current = 'notifications'
  data.xrcTaskSchedule.items[mode] = { lastDispatchAt: submittedAt - 1000 }
  data[key] = { running: false, postKind: kind, needsReview: true, currentPost: '原稿',
    currentSourceId: 'source1', items: [{ id: 'source1', text: '原稿' }, { id: 'source2', text: '下一条' }],
    ...legacy ? {} : { submittedAt, submissionAccount: 'Alice' } }
  const previous = { id: 'unconfirmed-01', errorCode: 'send-unconfirmed', task: 'tweet-post',
    postKind: kind, result: 'failed', accountHandle: 'Alice', occurredAt: now - 6000 }
  data.xrcCommunityReport = { accountHandle: 'Alice', deviceId: 'abc12345', queue: [
    { ...previous, id: 'unrelated-123', postKind: 'unrelated' }, ...legacy ? [previous] : []
  ] }
  tabs.push({ id: 4, platform: 'x', account: 'Alice', url: 'https://x.com/Alice' })
  const response = { ok: true, statusId, accountHandle: 'Alice' }
  const send = ctx.chrome.tabs.sendMessage
  ctx.chrome.tabs.sendMessage = async (id, message) => {
    if (message.type !== 'xrc-post-readback') return send(id, message)
    assert.equal(message.text, '原稿')
    return id === 4 ? response : { ok: false }
  }
  return { ctx, data, tabs, response, mode, key, now, reconcile: () => ctx.XrcPoolX.reconcilePublished() }
}

test('发帖提示缺失时按本人主页的唯一状态核对，按真实时间补记，重启后不重复计数', async () => {
  for (const [kind, legacy] of [['mutual', true], ['normal', true], ['en', false], ['premium', false]]) {
    const { data, now, key, mode, reconcile } = await readbackFixture(kind, legacy)
    await reconcile()
    await reconcile()
    const row = data.xrcDailyReports.find(item => item.accountHandle === 'alice')
    assert.equal(row.counts.posts, 1)
    assert.equal(row.taskCounts[mode], 1)
    assert.equal(row.confirmedTimesByTask[mode][0], now - 9000)
    assert.equal(data.xrcTaskSchedule.items[mode].confirmedActions, 1)
    assert.equal(data.xrcTaskSchedule.current, 'notifications')
    assert.equal(data.xrcPosterHistoryV2.published.length, 1)
    assert.equal(data[key].needsReview, false)
    assert.equal(data[key].items[0].id, 'source2')
    assert.equal(data.xrcCommunityReport.queue.length, 2)
    assert.equal(data.xrcCommunityReport.queue[0].id, 'unrelated-123')
    assert.equal(data.xrcCommunityReport.queue[1].result, 'success')
    if (kind === 'mutual') {
      assert.equal(data.xrcTaskSchedule.items[mode].mutualDaily.count, 1)
      assert.equal(data.xrcTaskSchedule.items[mode].mutualNextAt, now + 3600000)
    } else assert.ok(data[key].nextPostAt > now)
  }
})

test('错号、未证明、旧帖、改稿、正在发送或不唯一的历史尝试不补记、不重发', async () => {
  for (const change of [
    f => { f.response.accountHandle = 'Bob' },
    f => { f.response.statusId = '1234567890123456789' },
    f => { f.response.ok = false },
    f => { f.tabs[2].account = 'Bob' },
    f => { f.data[f.key].running = true },
    f => { f.data[f.key].currentPost = '已修改' },
    f => { f.data.xrcCommunityReport.queue.push({ ...f.data.xrcCommunityReport.queue[1], id: 'ambiguous-01' }) },
    f => { f.data.xrcCommunityReport.queue[1].accountHandle = 'Bob' }
  ]) {
    const f = await readbackFixture('mutual', true)
    change(f)
    await f.reconcile()
    assert.equal(f.data[f.key].needsReview, true)
    assert.equal(f.data.xrcCommunityReport.queue.some(e => e.result === 'success'), false)
    assert.equal(f.data.xrcTaskSchedule.items[f.mode].confirmedActions, undefined)
  }
})

test('工作台发帖复核仅接受当前同账号、同执行页的单次授权', async () => {
  const { ctx, data, tabs, now } = await workerWithXStart()
  delete data.xrcPluginRuntime
  await ctx.XrcPoolX.source(now, { reconcile: true })
  const verify = (kind = 'normal', tab = tabs[2]) => ctx.verifyPostSubmission(kind, { tab }, true)
  assert.equal((await verify()).ok, false)
  ctx.runWorkbenchSchedule.pending = { tabId: tabs[2].id, handle: 'Alice' }
  assert.equal((await verify('mutual')).ok, false)
  assert.equal((await verify('normal', { ...tabs[2], id: 88 })).ok, false)
  tabs[2].account = 'Bob'
  assert.equal((await verify()).ok, false)
  tabs[2].account = 'Alice'
  data.xrcPosterPublishList = { nextPostAt: now + 5000 }
  assert.equal((await verify()).ok, false)
  delete data.xrcPosterPublishList
  data.xrcTaskSchedule.current = 'timeline'
  assert.equal((await verify()).ok, false)
  data.xrcTaskSchedule.current = ''
  assert.equal((await verify()).ok, true)
  assert.equal((await verify()).ok, false)
})

test('首次可用但从未运行的非 X 任务有独立等待起点，换账号重新计时', async () => {
  const { ctx, tabs, data } = worker()
  const now = Date.now()
  const inspect = async at => (await ctx.readUnifiedTaskPool(at, { reconcile: true })).cards.find(c => c.platform === 'juejin' && c.taskId === 'pin')
  const first = await inspect(now)
  assert.equal(first.enabledAt, now)
  const waiting = await inspect(now + 3600000)
  assert.equal(waiting.score, first.score + 2)
  tabs[1].account = '87654321'
  const second = await inspect(now + 3601000)
  assert.equal(second.score, first.score)
  assert.equal(data.xrcPoolWaitSince.juejin.account, tabs[1].account)
})

test('重载限插件登记的后台执行页，不碰登录、风控、前台、未登记页或暂停的平台', async () => {
  const { ctx, tabs, data } = await workerWithXStart()
  const reloaded = []
  ctx.chrome.tabs.reload = async id => reloaded.push(id)
  const work = tabs[2]
  work.status = 'complete'
  data.xrcCreatedExecTabs = []
  await ctx.reconnectExecutionPages()
  data.xrcCreatedExecTabs.push(3)
  for (const path of ['account/access', 'i/flow/login', 'compose/post', 'i/chat']) {
    work.url = 'https://x.com/' + path
    await ctx.reconnectExecutionPages()
  }
  work.url = 'https://x.com/home'
  work.active = true
  await ctx.reconnectExecutionPages()
  assert.deepEqual(reloaded, [])
  work.active = false
  data.jjiaScheduler = { tabId: 2 }
  data.jjiaSettings = { scheduleEnabled: false }
  await ctx.reconnectExecutionPages()
  assert.deepEqual(reloaded, [3])
})

test('更新时仅重连后台窗口中已登记且与本账号近期最后访问记录一致的中断页', async () => {
  const { ctx, tabs, data, now } = await workerWithXStart()
  const reloaded = []
  ctx.chrome.tabs.reload = async id => reloaded.push(id)
  ctx.chrome.windows = { getLastFocused: async () => ({ id: 11 }) }
  const work = tabs[2]
  Object.assign(work, { active: true, windowId: 12, status: 'complete', url: 'https://x.com/author' })
  data.xrcCreatedExecTabs = [3]
  data.xrcTaskSchedule.items.kol = { turnStartedAt: now - 90000 }
  const record = { active: true, createdAt: now - 60000, visited: ['author'] }
  data.xrcKolCycle = { byAccount: { other: record } }
  await ctx.reconnectExecutionPages()
  data.xrcKolCycle.byAccount.alice = { ...record, createdAt: now - 3600000 }
  await ctx.reconnectExecutionPages()
  data.xrcKolCycle.byAccount.alice = record
  work.windowId = 11
  await ctx.reconnectExecutionPages()
  work.windowId = 12
  work.url = 'https://x.com/someone_else'
  await ctx.reconnectExecutionPages()
  assert.deepEqual(reloaded, [])
  work.url = 'https://x.com/author'
  await ctx.reconnectExecutionPages()
  assert.deepEqual(reloaded, [3])
})

test('X 已登记执行页失联时不借用另一页的登录态，也不误记成登出', async () => {
  const { ctx, tabs, now } = await workerWithXStart()
  tabs.push({ id: 4, platform: 'x', active: true, account: 'Alice', url: 'https://x.com/home' })
  const work = tabs[2]
  const inspect = async () => (await ctx.XrcPoolX.source(now)).tasks[0]
  for (const state of ['discarded', 'frozen']) {
    work[state] = true
    const card = await inspect()
    assert.equal(card.pageStatus, state)
    assert.equal(card.pageReady, false)
    work[state] = false
  }
  work.account = undefined
  assert.equal((await inspect()).pageStatus, 'unresponsive')
  work.account = ''
  assert.equal((await inspect()).pageStatus, 'login')
  work.account = 'Other'
  assert.equal((await inspect()).pageStatus, 'mismatch')
  work.account = 'Alice'
  assert.equal((await inspect()).pageStatus, 'ready')
})
