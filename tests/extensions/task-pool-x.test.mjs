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

test('X adapters expose every scheduled task, including opt-in DM with the same checkbox, priority and hard interval', async () => {
  const { plan, source, cards } = await fixture()
  const value = await source()
  assert.equal(value.platform, 'x')
  assert.equal(value.account, 'Alice')
  assert.deepEqual(Array.from(value.tasks, task => task.taskId).sort(), Object.keys(plan.rules).sort())
  assert.ok(value.tasks.every(task => task.action && task.label !== task.taskId))
  const initial = await cards()
  assert.equal(initial.notifications.alwaysFirst, true)
  assert.equal(initial['reply-dm'].action, '对话')
  assert.equal(initial['reply-dm'].priority, 8)
  assert.equal(initial['reply-dm'].enabled, false)
  assert.equal(initial['reply-dm'].eligibleReason, '未参与排班')
  plan.rules['reply-dm'] = { enabled: true, priority: 6, minGapMs: 0 }
  assert.equal((await cards())['reply-dm'].eligibleReason, '')
  plan.items['reply-dm'] = { lastRunAt: now - min, manualRequestedAt: now }
  const dm = (await cards())['reply-dm']
  assert.equal(dm.priority, 6)
  assert.equal(dm.nextAt, now + 9 * min)
  assert.equal(dm.eligibleReason, '冷却中')
  assert.equal((await cards(now + 9 * min))['reply-dm'].eligibleReason, '')
  assert.equal(plan.items['reply-dm'].manualRequestedAt, now)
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

test('Copied DM URLs, other accounts and unchecked automatic runs cannot begin a scan', async () => {
  for (const options of [{ isWorkTab: false }, { handle: 'Bob' }, { enabled: false }]) {
    const chat = chatFixture(options)
    await chat.begin()
    assert.equal((await chat.probe('xrc-task-start')).ok, false)
    assert.equal(chat.sent.some(m => m.type === 'xrc-runtime-task-state'), false)
  }
  const cooling = chatFixture()
  cooling.schedule.items = { 'reply-dm': { resumeAt: Date.now() + min } }
  await cooling.begin()
  assert.equal(cooling.sent.some(m => m.type === 'xrc-runtime-task-state'), false)
})

test('A checked or explicitly requested DM runs once, answers live identity probes and hands off to the worker', async () => {
  for (const options of [{}, { enabled: false, manual: true }]) {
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

test('The X library checkbox persists DM participation without clearing a saved wait or touching other rules', async () => {
  const content = src('content.js')
  const tasks = content.match(/  const FLOW_TASKS = Object\.freeze\(\[[\s\S]*?\n  \]\);/)[0]
  const save = content.match(/      const saveParticipation = async \(mode, enabled\) => \{[\s\S]*?const setParticipation = [\s\S]*?\n      \};/)[0]
  const taskSchedule = { rules: { timeline: { enabled: true }, 'reply-dm': { enabled: false, priority: 8, minGapMs: 10 * min } },
    items: { 'reply-dm': { resumeAt: now + min } } }
  const ctx = vm.createContext({
    taskSchedule, TASK_MODE_LABELS: { 'reply-dm': '回复私信' }, liveScheduleOccupant: () => '',
    ensureScheduleRuleDefaults: (_, rule) => rule, feedback() {}, renderPanel() {},
    sendExtensionMessage: async message => ({ rules: message.rules })
  })
  vm.runInContext(`${tasks} let participationSaving = false, participationQueue = Promise.resolve(); ${save}; globalThis.toggle = setParticipation`, ctx)
  for (const enabled of [true, false]) {
    await ctx.toggle('reply-dm', enabled)
    assert.equal(ctx.taskSchedule.rules['reply-dm'].enabled, enabled)
    assert.equal(ctx.taskSchedule.rules['reply-dm'].minGapMs, 10 * min)
    assert.equal(ctx.taskSchedule.items['reply-dm'].resumeAt, now + min)
    assert.equal(ctx.taskSchedule.rules.timeline.enabled, true)
  }
})
