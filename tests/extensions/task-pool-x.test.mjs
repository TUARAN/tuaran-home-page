import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const src = file => readFileSync(new URL('../../tools/x-reply-clipboard-extension/' + file, import.meta.url), 'utf8')
const at = (time, day = '01') => Date.parse(`2027-01-${day}T${time}:00+08:00`)
const now = at('12:05')
const min = 60000

// Classic service worker scope, including the actual X rule migrations,
// time-window functions, due filter and task engine. No browser or network.
async function fixture() {
  const store = { xrcAccountHandle: 'cached' }
  const local = {
    async get(keys) {
      return structuredClone(Object.fromEntries([keys].flat().filter(key => key in store).map(key => [key, store[key]])))
    },
    async set(value) { Object.assign(store, structuredClone(value)) }
  }
  const session = { handle: 'Alice', tabs: [{ id: 2, url: 'https://x.com/home' }] }
  const budget = { ok: true, cap: 30, count: 4, reached: false }
  const receipt = {
    sessionHandle: async () => session.handle,
    commentDailyBudget: async () => budget, postDailyBudget: async () => budget, communityDailyBudget: async () => budget
  }
  const ctx = vm.createContext({
    URL, setTimeout, clearTimeout,
    chrome: { storage: { local }, tabs: { query: async () => session.tabs } }
  })
  for (const file of ['actionTaxonomy.js', 'interactionAgentPool.js', 'kolRoster.js', 'taskEngine.js', 'taskPool.js', 'taskPoolX.js', 'background.js']) {
    vm.runInContext(src(file), ctx, { filename: file })
  }
  ctx.XrcCommunityReceipt = receipt
  const plan = store.xrcTaskSchedule = await ctx.readTaskSchedule()
  Object.assign(plan, { enabled: true, enabledAt: now - min, workTabId: 2, accountHandle: '@alice', strategyVersion: 4 })
  const source = (time = now) => ctx.XrcPoolX.source(time)
  const cards = async (time = now) => {
    const pool = ctx.XrcTaskPool.buildPool([await source(time)], { now: time })
    return Object.fromEntries(pool.cards.map(card => [card.taskId, card]))
  }
  return { ctx, store, session, receipt, plan, source, cards }
}

test('All X tasks enter the pool despite legacy flags, with priority and the DM interval intact', async () => {
  const { plan, source, cards, ctx, store } = await fixture()
  for (const rule of Object.values(plan.rules)) rule.enabled = false
  const value = await source()
  assert.equal(value.tasks.length, 22)
  assert.ok(value.tasks.every(task => task.enabled))
  assert.equal(value.platform, 'x')
  assert.equal(value.account, 'Alice')
  assert.deepEqual(Array.from(value.tasks, task => task.taskId).sort(), Object.keys(plan.rules).sort())
  assert.ok(value.tasks.every(task => task.action && task.label !== task.taskId))
  const initial = await cards()
  assert.equal(initial.notifications.priority, 10)
  assert.equal(initial['reply-dm'].action, '对话')
  assert.equal(initial['reply-dm'].frequency, '间隔至少 10 分钟')
  assert.equal(initial['reply-dm'].priority, 8)
  assert.equal(initial['reply-dm'].eligibleReason, '')
  plan.rules['reply-dm'] = { enabled: false, priority: 6, minGapMs: 0 }
  assert.ok(ctx.dueTaskModes(plan, now).includes('reply-dm'))
  plan.items['reply-dm'] = { lastRunAt: now - min, manualRequestedAt: now }
  const dm = (await cards())['reply-dm']
  assert.equal(dm.priority, 6)
  assert.equal(dm.nextAt, now + 9 * min)
  assert.equal(dm.eligibleReason, '冷却中')
  assert.equal((await cards(now + 9 * min))['reply-dm'].eligibleReason, '')
  assert.equal(plan.items['reply-dm'].manualRequestedAt, now)
  assert.ok(Object.values(store.xrcTaskSchedule.rules).every(rule => !rule.enabled))
  await ctx.readTaskSchedule()
  assert.ok(Object.values(store.xrcTaskSchedule.rules).every(rule => rule.enabled))
  assert.equal(store.xrcTaskSchedule.rules['reply-dm'].priority, 6)
  assert.equal(store.xrcTaskSchedule.rules['reply-dm'].minGapMs, 10 * min)
})

test('X session must be live and match the plan, including the assigned tab and login challenge', async () => {
  const { session, cards, plan } = await fixture()
  session.handle = ''
  let { timeline } = await cards()
  assert.equal(timeline.account, '')
  assert.equal(timeline.accountMatched, false)
  session.handle = 'other'
  timeline = (await cards()).timeline
  assert.equal(timeline.account, 'other')
  assert.equal(timeline.eligibleReason, '账号不匹配')
  session.handle = 'alice'
  plan.accountHandle = ''
  assert.equal((await cards()).timeline.accountMatched, false)
  plan.accountHandle = 'alice'
  session.tabs[0].url = 'https://x.com/account/access'
  session.tabs.push({ id: 3, url: 'https://x.com/home' })
  assert.equal((await cards()).timeline.pageReady, false)
  session.tabs = [{ id: 3, url: 'https://x.com/home', discarded: true }]
  assert.equal((await cards()).timeline.eligibleReason, '平台页面不可用')
  session.tabs = []
  assert.equal((await cards()).timeline.pageReady, false)
})

test('X plan, manual focus, manual stops and risk waits are respected regardless of requested priority', async () => {
  const { plan, cards, store } = await fixture()
  plan.enabled = false
  plan.current = 'timeline'
  assert.match((await cards()).timeline.eligibleReason, /暂停/)
  plan.current = ''
  plan.enabled = true
  plan.manualFocusMode = 'timeline'
  plan.items.timeline = { manualRequestedAt: now }
  assert.match((await cards()).notifications.eligibleReason, /手动任务/)
  plan.manualFocusMode = ''
  plan.items.timeline = { manualRequestedAt: now, resumeAt: now + 16 * min, reason: 'X 提示疑似自动化' }
  plan.items.kol = { blocked: true, reason: '账号需核对' }
  plan.items.notifications = { manualStopped: true, reason: '已手动停止' }
  store['xrcAutoLikeCooldownV2:alice'] = { until: now + 25 * min }
  store.xrcTargetFollowDaily = { date: '2027-01-01', count: 2, cooldownUntil: now + min, riskCooldownUntil: now + 35 * min }
  store.xrcPosterPublishList = { nextPostAt: now + min, riskCooldownUntil: now + 15 * min }
  const state = await cards()
  assert.equal(state.timeline.nextAt, now + 16 * min)
  assert.match(state.timeline.reason, /疑似自动化/)
  assert.equal(state.kol.eligibleReason, '账号需核对')
  assert.equal(state.notifications.paused, true)
  assert.equal(state['likes-replies'].nextAt, now + 25 * min)
  assert.equal(state['mutual-searchFollow'].nextAt, now + 35 * min)
  assert.equal(state['mutual-followBack'].nextAt, now + 35 * min)
  assert.equal(state.poster.nextAt, now + 15 * min)
})

test('X quota reads use the current account, preserve shared limits and exclude DM from public replies', async () => {
  const { plan, cards, receipt, store } = await fixture()
  receipt.commentDailyBudget = async handle => ({ ok: true, count: 12, cap: 12, reached: handle === 'Alice' })
  receipt.communityDailyBudget = async () => { throw Error('offline') }
  plan.rules['reply-dm'].enabled = true
  plan.rules['community-share'].enabled = true
  plan.items['poster-mutual'] = { mutualDaily: { date: '2027-01-01', count: 6 } }
  plan.items['site-forward'] = { uncertainDate: '2027-01-01' }
  store.xrcTargetFollowDaily = { date: '2027-01-01', count: 400 }
  store.xrcPosterPremiumDaily = { date: '2027-01-01', count: plan.rules['poster-premium'].dailyQuota }
  const state = await cards()
  assert.equal(state.timeline.quota, '12/12')
  assert.equal(state.timeline.quotaReached, true)
  assert.equal(state.notifications.nextAt, at('00:00', '02'))
  assert.equal(state['reply-dm'].eligibleReason, '')
  assert.match(state['community-share'].eligibleReason, /额度暂时读不到/)
  assert.equal(state['mutual-followBack'].quotaReached, true)
  assert.equal(state['poster-premium'].nextAt, at('08:00', '02'))
  assert.equal(state['poster-mutual'].nextAt, at('08:00', '02'))
  assert.match(state['site-forward'].reason, /待核对/)
  assert.equal(state['site-forward'].nextAt, at('14:00', '02'))
})

test('X time windows combine fixed posting slots, consumed slots, daily targets and overnight plans', async () => {
  const { plan, cards } = await fixture()
  plan.items['community-copy'] = { copySlots: { noon: '2027-01-01' } }
  plan.rules['poster-premium'].enabled = true
  plan.rules['poster-premium'].dailyQuota = 1
  let state = await cards()
  assert.equal(state['community-copy'].nextAt, at('22:00'))
  assert.equal(state['site-forward'].nextAt, at('14:00'))
  assert.equal(state['poster-premium'].eligibleReason, '')
  plan.dailyPlan = { startHour: 21, endHour: 9, target: 2 }
  state = await cards()
  assert.equal(state.timeline.nextAt, at('21:00'))
  assert.match(state['poster-premium'].eligibleReason, /不重合/)
  assert.equal((await cards(at('23:00'))).timeline.eligibleReason, '')
  plan.dailyDone = { date: '2027-01-01', count: 2 }
  state = await cards(at('23:00'))
  assert.equal(state.timeline.quotaReached, true)
  assert.equal(state.timeline.nextAt, at('00:00', '02'))
  assert.equal((await cards(at('00:00', '02'))).timeline.eligibleReason, '')
})

test('The shared X slot stays occupied during boot, and stale paused rows release it after a yield', async () => {
  const { plan, store, cards, ctx } = await fixture()
  plan.current = 'reply-dm'
  let state = await cards()
  assert.equal(state['reply-dm'].active, true)
  assert.equal(state.timeline.eligibleReason, '平台执行位已占用')
  plan.current = ''
  store.xrcPluginRuntime = { tasks: { 'reply-dm': { tabId: 2, phase: 'paused', updatedAt: now } } }
  state = await cards()
  assert.equal(state['reply-dm'].active, false)
  assert.equal(state.timeline.eligibleReason, '')
  const engine = ctx.XrcTaskEngine.createTaskEngine()
  const dm = engine.yieldItem({ runFinished: true }, { mode: 'reply-dm', now, item: { resumeAt: now + 20 * min }, minGapMs: 10 * min })
  assert.equal(dm.item.resumeAt, now + 20 * min)
  const mutual = engine.yieldItem({ runFinished: true }, { mode: 'poster-mutual', now, item: { mutualNextAt: now + min } })
  assert.match(mutual.item.reason, /下一时段/)
})

function chatFixture({ search = '?xrcAssistant=reply-dm&xrcStart=1', isWorkTab = true, handle = 'Alice', enabled = true, manual = false } = {}) {
  const sent = [], events = {}, button = {}, output = {}
  const schedule = {
    enabled: true, current: 'reply-dm', accountHandle: 'Alice', workTabId: 2,
    manualFocusMode: manual ? 'reply-dm' : '', rules: { 'reply-dm': { enabled } }
  }
  const box = { querySelector: key => key === 'button' ? button : output }
  const ctx = vm.createContext({
    URLSearchParams, setTimeout, location: { search, pathname: '/i/chat' },
    navigator: { locks: { request: async (_, options, run) => run({}) } },
    document: {
      cookie: 'twid="u%3D12"', body: { append() {} }, readyState: 'loading',
      addEventListener: (key, fn) => { events[key] = fn },
      createElement: () => ({ isConnected: true, attachShadow: () => box }),
      querySelector: selector => selector.includes('AccountSwitcher') ? { textContent: '@' + handle } : {},
      querySelectorAll: () => []
    },
    chrome: {
      storage: { onChanged: { addListener(fn) { events.storage = fn } } },
      runtime: {
        onMessage: { addListener(fn) { events.message = fn } },
        sendMessage(message, respond) {
          sent.push(message)
          respond(message.type === 'xrc-runtime-get' ? { ok: true, schedule, isWorkTab } : { ok: true })
        }
      }
    }
  })
  vm.runInContext(src('directMessages.js'), ctx)
  ctx.XrcDirectMessages.mount()
  const probe = type => new Promise(resolve => events.message({ type, mode: 'reply-dm' }, {}, resolve))
  const begin = async () => {
    await events.DOMContentLoaded()
    await new Promise(resolve => setImmediate(resolve))
  }
  return { sent, schedule, events, button, probe, begin }
}

test('Copied DM URLs, other accounts, paused or blocked assignments cannot begin a scan', async () => {
  for (const [options, patch] of [[{ isWorkTab: false }], [{ handle: 'Bob' }], [{}, { enabled: false }],
    [{}, { items: { 'reply-dm': { manualStopped: true } } }], [{}, { items: { 'reply-dm': { blocked: true } } }]]) {
    const chat = chatFixture(options)
    Object.assign(chat.schedule, patch)
    await chat.begin()
    assert.equal((await chat.probe('xrc-task-start')).ok, false)
    assert.equal(chat.sent.some(m => m.type === 'xrc-runtime-task-state'), false)
  }
  const cooling = chatFixture()
  cooling.schedule.items = { 'reply-dm': { resumeAt: Date.now() + min } }
  await cooling.begin()
  assert.equal(cooling.sent.some(m => m.type === 'xrc-runtime-task-state'), false)
})

test('An assigned DM runs once even with legacy opt-out, answers live identity probes and hands off to the worker', async () => {
  for (const options of [{}, { enabled: false }, { enabled: false, manual: true }]) {
    const chat = chatFixture(options)
    assert.equal((await chat.probe('xrc-session-account')).accountHandle, 'Alice')
    await chat.begin()
    assert.deepEqual(chat.sent.filter(m => m.type === 'xrc-runtime-task-state').map(m => m.phase), ['running', 'stopped'])
    assert.equal(chat.sent.filter(m => m.type === 'xrc-reply-dm-finished').length, 1)
  }
})

test('A pending DM launch is cancelled by a stop, while the old manual entry only requests the shared slot', async () => {
  const chat = chatFixture()
  await chat.probe('xrc-task-suspend')
  await chat.begin()
  assert.equal(chat.sent.length, 0)
  const legacy = chatFixture({ search: '' })
  await legacy.button.onclick({ isTrusted: true })
  assert.deepEqual(legacy.sent.map(m => m.type), ['xrc-task-manual-start'])
  assert.equal(legacy.sent[0].mode, 'reply-dm')
  assert.equal((await legacy.probe('xrc-task-start')).needNavigate, true)
})

test('Legacy schedule-set toggles stay inert while valid Shanghai windows are applied to paused plans', async () => {
  const { ctx, plan, store } = await fixture()
  plan.enabled = false
  plan.rules.timeline.priority = 7
  plan.items.timeline = { manualStopped: true, reason: '已手动停止' }
  const before = structuredClone(plan)
  const patch = rules => ctx.executeRemoteCommand({ command: 'schedule-set', mode: JSON.stringify({ rules }) })
  assert.match(await patch({ timeline: { enabled: false }, kol: { window: 'unknown' } }), /已忽略/)
  assert.deepEqual(structuredClone(store.xrcTaskSchedule), before)
  await patch({ timeline: { enabled: false, window: 'peak' }, kol: { window: 'overnight' }, unknown: { window: 'day' } })
  const saved = store.xrcTaskSchedule
  assert.equal(saved.enabled, false)
  assert.equal(saved.rules.timeline.priority, 7)
  assert.equal(saved.rules.timeline.enabled, true)
  assert.equal(saved.items.timeline.manualStopped, true)
  assert.equal(saved.rules.unknown, undefined)
  const open = (mode, time) => ctx.taskWindowOpen(mode, saved.rules[mode], at(time))
  assert.equal(open('timeline', '08:00'), true)
  assert.equal(open('timeline', '10:00'), false)
  assert.equal(open('timeline', '18:00'), true)
  assert.equal(open('timeline', '20:00'), false)
  assert.equal(open('kol', '22:00'), true)
  assert.equal(open('kol', '05:59'), true)
  assert.equal(open('kol', '06:00'), false)
})

test('Premium migration keeps the evening slots and later window edits narrow fixed slots', async () => {
  const { ctx, plan, cards } = await fixture()
  delete plan.taskWindowVersion
  plan.rules['poster-premium'].window = 'day'
  plan.rules['poster-premium'].dailyQuota = 10
  assert.equal((await cards(at('20:00')))['poster-premium'].eligibleReason, '')
  assert.equal((await cards(at('21:30')))['poster-premium'].eligibleReason, '')
  assert.equal(plan.rules['poster-premium'].window, 'day')
  await ctx.applyRemoteScheduleConfig({ rules: { 'poster-premium': { window: 'day' } } })
  assert.equal((await cards(at('20:00')))['poster-premium'].nextAt, at('08:00', '02'))
  assert.equal((await cards(at('09:15')))['poster-premium'].nextAt, at('09:30'))
})

test('Manual stop survives global restart and late heartbeats, and resume preserves holds', async () => {
  const { ctx, plan, store } = await fixture()
  const until = Date.now() + 40 * min
  ctx.syncWorkbenchProfile = async () => {}
  plan.enabled = false
  plan.items.timeline = { resumeAt: until, reason: 'X 提示疑似自动化' }
  plan.items.kol = { blocked: true, reason: '账号待核对' }
  for (const mode of ['timeline', 'kol']) await ctx.markManualTaskStop(mode)
  await ctx.openAllTasks(null, '@alice', '', { tick: false })
  assert.equal(store.xrcTaskSchedule.enabled, true)
  const beat = mode => ctx.updatePluginRuntime({ active: true, phase: 'running', mode }, { tab: { id: 2 } })
  await beat('timeline')
  assert.equal(store.xrcPluginRuntime.tasks.timeline, undefined)
  await beat('notifications')
  for (const mode of ['timeline', 'kol']) {
    assert.equal(store.xrcTaskSchedule.items[mode].manualStopped, true)
    assert.equal((await ctx.resumeManualTask(mode)).ok, true)
    assert.equal(store.xrcTaskSchedule.items[mode].manualStopped, false)
  }
  const { timeline, kol } = store.xrcTaskSchedule.items
  assert.equal(timeline.resumeAt, until)
  assert.equal(timeline.reason, 'X 提示疑似自动化')
  assert.equal(kol.blocked, true)
  assert.equal(kol.reason, '账号待核对')
  assert.equal(store.xrcTaskSchedule.current, '')
  assert.equal((await ctx.resumeManualTask('unknown')).ok, false)
})

test('Resuming a task honors shared cooldowns received during its manual stop', async () => {
  const { ctx, plan, store } = await fixture()
  plan.enabled = false
  const until = Date.now() + 40 * min
  const modes = ['timeline', 'mutual-followBack']
  for (const mode of modes) await ctx.markManualTaskStop(mode)
  const stopped = store.xrcTaskSchedule
  ctx.applySharedReplyRisk(stopped, { streak: 1, resumeAt: until, reason: 'X 提示疑似自动化' })
  ctx.applySharedFollowWait(stopped, until, '共享关注冷却', 1)
  for (const mode of modes) {
    assert.equal((await ctx.resumeManualTask(mode)).ok, true)
    const item = store.xrcTaskSchedule.items[mode]
    assert.equal(item.manualStopped, false)
    assert.equal(item.resumeAt, until)
    assert.match(item.reason, /疑似自动化|共享关注冷却/)
  }
  assert.equal(store.xrcTaskSchedule.enabled, false)
})

test('Remote starts keep the global pause, account and risk checks and request the same coordinator slot', async () => {
  const { ctx, plan, session } = await fixture()
  const started = []
  ctx.markManualTaskStart = async (mode, sender) => { started.push([mode, sender]); return { ok: true, assigned: false } }
  const start = () => ctx.executeRemoteCommand({ command: 'task-start', mode: 'timeline' })
  plan.enabled = false
  await assert.rejects(start(), /请先恢复/)
  plan.enabled = true
  session.handle = 'Bob'
  await assert.rejects(start(), /登录账号/)
  session.handle = 'alice'
  plan.items.timeline = { blocked: true }
  await assert.rejects(start(), /受限/)
  plan.items.timeline = { resumeAt: Date.now() + min, reason: 'X 提示疑似自动化' }
  await assert.rejects(start(), /受限/)
  assert.deepEqual(started, [])
  plan.items.timeline = {}
  assert.match(await start(), /等待调度/)
  assert.deepEqual(started, [['timeline', null]])
})

test('A remote command can read a budget and acknowledge the poll without blocking the receipt queue', { timeout: 3000 }, async () => {
  const store = { xrcCommunityReport: { secret: 'test', deviceId: 'device-12345678', accountHandle: 'alice', queue: [] }, xrcDailyReports: [] }
  const requests = []
  const command = { id: 'run-1', command: 'task-start', mode: 'timeline' }
  const ctx = vm.createContext({
    chrome: { runtime: { getManifest: () => ({ version: 'test' }) }, storage: { local: {
      async get(key) { return { [key]: store[key] } },
      async set(value) { Object.assign(store, value) }
    } } },
    fetch: async (_url, options) => {
      requests.push(JSON.parse(options.body))
      return { ok: true, json: async () => ({ commands: requests.length === 1 ? [command] : [] }) }
    }
  })
  vm.runInContext(src('receipt.js'), ctx)
  const receipt = ctx.XrcCommunityReceipt
  receipt.setCommandHandler(async commands => {
    await receipt.commentDailyBudget('alice')
    return commands.map(({ id }) => ({ id, status: 'done' }))
  })
  await receipt.heartbeatFromBackground('alice', { force: true })
  assert.equal(requests.length, 2)
  assert.deepEqual(requests[1].commandResults, [{ id: 'run-1', status: 'done' }])
})

test('One-shot X starts use pool eligibility and release focus when hard gates reject them', async () => {
  for (const [mode, alter, reason] of [
    ['poster-en', () => {}, /语言/],
    ['timeline', ({ receipt }) => { receipt.commentDailyBudget = async () => null }, /额度暂时读不到/],
    ['poster', ({ receipt }) => { receipt.postDailyBudget = async () => ({ ok: true, count: 25, cap: 25, reached: true }) }, /额度已到/],
    ['likes-posts', ({ store }) => { store['xrcAutoLikeCooldownV2:alice'] = { until: now + min } }, /冷却/],
    ['site-forward', ({ plan }) => { plan.items['site-forward'].uncertainDate = '2027-01-01' }, /待核对/],
    ['reply-dm', ({ plan }) => { plan.items['reply-dm'].lastRunAt = now - min }, /冷却/],
    ['poster-premium', () => {}, /冷却/],
  ]) {
    const data = await fixture()
    const { plan, store, source, ctx, cards } = data
    ctx.Date = class extends Date { static now() { return now } }
    plan.manualFocusMode = mode
    plan.items[mode] = { manualRequestedAt: now }
    alter(data)
    const pool = ctx.XrcTaskPool.buildPool([await source()], { now })
    const selected = pool.cards.find(card => card.taskId === mode)
    assert.match(selected.eligibleReason, reason)
    assert.equal(await ctx.pendingManualCard(pool), null)
    assert.equal(store.xrcTaskSchedule.manualFocusMode, '')
    assert.equal(store.xrcTaskSchedule.items[mode].manualRequestedAt, 0)
    assert.doesNotMatch((await cards()).notifications.eligibleReason, /手动任务/)
  }
})

test('A manual X request waits for the shared slot and rechecks eligibility before dispatch', async () => {
  const { ctx, plan, source, receipt, store } = await fixture()
  ctx.Date = class extends Date { static now() { return now } }
  plan.manualFocusMode = 'timeline'
  plan.items.timeline = { manualRequestedAt: now }
  const pool = ctx.XrcTaskPool.buildPool([await source()], { now })
  const manual = await ctx.pendingManualCard(pool)
  assert.equal(manual.taskId, 'timeline')
  assert.equal(await ctx.pendingManualCard({ cards: [...pool.cards, { platform: 'csdn', active: true }] }), null)
  assert.equal(store.xrcTaskSchedule.manualFocusMode, 'timeline')
  receipt.commentDailyBudget = async () => ({ ok: false, uncertain: true })
  let dispatches = 0
  ctx.dispatchNextTask = async () => { dispatches++ }
  const result = await ctx.dispatchProfileCard(manual, { manual: true })
  assert.equal(result.ok, false)
  assert.equal(dispatches, 0)
  assert.equal(store.xrcTaskSchedule.manualFocusMode, '')
})

test('Requesting a manual run cannot erase a live block or shared risk deadline', async () => {
  const { ctx, plan, store } = await fixture()
  const until = Date.now() + min
  plan.items.poster = { limitedStreak: 1, resumeAt: until, reason: 'X 提示疑似自动化' }
  plan.items.timeline = { blocked: true, reason: '账号待核对' }
  plan.items['mutual-followBack'] = { resumeAt: until, reason: '共享关注冷却' }
  const before = structuredClone(plan)
  for (const mode of ['poster', 'timeline', 'mutual-followBack']) {
    assert.equal((await ctx.markManualTaskStart(mode, null)).ok, false)
    await assert.rejects(ctx.executeRemoteCommand({ command: 'task-start', mode }), /受限/)
  }
  assert.deepEqual(structuredClone(store.xrcTaskSchedule), before)
})

test('A capped one-shot request preserves blocks and longer waits on sibling tasks', async () => {
  for (const [mode, sibling, read] of [
    ['poster', 'poster-x', 'postDailyBudget'],
    ['community-share', 'community-copy', 'communityDailyBudget'],
    ['notifications', 'timeline', 'commentDailyBudget']
  ]) {
    const { ctx, receipt, plan, store } = await fixture()
    plan.enabled = false
    const until = Date.now() + 40 * min
    plan.items[sibling] = { blocked: true, manualStopped: true, resumeAt: until, reason: '已手动停止 · 账号待核对' }
    receipt[read] = async () => ({ ok: true, cap: 20, count: 20, reached: true, resumeAt: until - min })
    await ctx.markManualTaskStart(mode, null)
    assert.equal(store.xrcTaskSchedule.items[mode].manualRequestedAt, 0)
    assert.equal(store.xrcTaskSchedule.items[mode].resumeAt, until - min)
    const held = store.xrcTaskSchedule.items[sibling]
    assert.equal(held.blocked, true)
    assert.equal(held.manualStopped, true)
    assert.equal(held.resumeAt, until)
    assert.equal(held.reason, '已手动停止 · 账号待核对')
  }
})

test('X 预计候选和任务池共用人设权重与等待补偿，不复用其他账号的策略', async () => {
  const { ctx, plan, source } = await fixture()
  const pool = ctx.XrcTaskPool.buildPool([{ ...await source(), persona: { goal: '优先私信' } }], { now })
  await ctx.XrcTaskPool.remember(pool)
  plan.rules.timeline.priority = 9
  const first = accountHandle => ctx.dueTaskModes({ ...plan, accountHandle }, now)
    .find(mode => mode === 'timeline' || mode === 'reply-dm')
  assert.equal(first('ALICE'), 'reply-dm')
  assert.equal(first('Bob'), 'timeline')
  plan.items.timeline = { lastRunAt: now - 4 * 60 * min }
  assert.equal(first('ALICE'), 'timeline')
})
