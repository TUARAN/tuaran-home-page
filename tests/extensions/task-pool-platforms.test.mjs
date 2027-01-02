import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const dir = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)
const read = file => readFileSync(new URL(file, dir), 'utf8')

function fixture() {
  const clock = { now: Date.parse('2026-12-29T12:00:00Z') }
  const tabs = [
    { id: 1, url: 'https://juejin.cn/' },
    { id: 2, url: 'https://www.xiaohongshu.com/explore' },
    { id: 3, url: 'https://blog.csdn.net/' }
  ]
  const identities = {
    1: { platform: 'juejin', account: '120002' },
    2: { platform: 'xhs', account: 'a22b44' },
    3: { platform: 'csdn', account: 'Writer_3' }
  }
  const storage = { csdniaSettings: { username: 'writer_3' } }
  const sent = [], updates = [], alarms = [], cleared = [], listeners = [], updated = []
  const chrome = {
    runtime: { onMessage: { addListener(handler) { listeners.push(handler) } } },
    alarms: {
      clear(name) { cleared.push(name) },
      create(name) { alarms.push(name) },
      onAlarm: { addListener() {} }
    },
    storage: { local: {
      async get(keys) {
        return structuredClone(Object.fromEntries([].concat(keys).map(key => [key, storage[key]])))
      },
      async set(patch) { Object.assign(storage, structuredClone(patch)) }
    } },
    tabs: {
      onRemoved: { addListener() {} },
      onUpdated: { addListener(handler) { updated.push(handler) } },
      async query() { return structuredClone(tabs) },
      async get(id) { return structuredClone(tabs.find(item => item.id === id)) },
      async update(id, patch) {
        updates.push({ id, ...patch })
        return Object.assign(tabs.find(item => item.id === id), patch)
      },
      async sendMessage(id, message) {
        if (message.type === 'xrc-pool-probe') return identities[id]
        if (message.type === 'csdnia-pool-quota') return { account: identities[id].account, remaining: identities[id].remaining }
        if (message.type.endsWith('-activity-probe')) return identities[id]?.activity
        sent.push({ id, ...message })
        return { ok: true }
      }
    }
  }
  const ctx = vm.createContext({ chrome, clock, URL, console, structuredClone, clearTimeout,
    setTimeout(fn, ms) { return setTimeout(fn, ms).unref() },
    JuejinCommunityReceipt: { install() {} }
  })
  vm.runInContext('Date.now = () => clock.now', ctx)
  for (const file of [
    'actionTaxonomy.js', 'taskPool.js', 'platformScheduler.js', 'juejin/core.js', 'juejin/background.js',
    'xhs/tasks.js', 'xhs/background.js', 'csdn/core.js', 'csdn/background.js', 'taskPoolPlatforms.js', 'profileCoordinator.js'
  ]) vm.runInContext(read(file), ctx, { filename: file })
  const api = ctx.XrcPoolPlatforms
  const pool = async () => ctx.XrcTaskPool.buildPool(await api.sources(clock.now), { now: clock.now })
  const card = async (platform, task) => (await pool()).cards.find(item => item.platform === platform && item.taskId === task)
  const message = (id, data, documentId = 'doc') => new Promise((resolve, reject) => {
    const tab = tabs.find(item => item.id === id)
    for (const listener of listeners) {
      if (listener(data, { tab, url: tab.url, documentId }, resolve) === true) return
    }
    reject(new Error('Missing listener ' + data.type))
  })
  ctx.XrcProfileCoordinator = ctx.createProfileCoordinator({
    snapshot: pool, poolApi: ctx.XrcTaskPool, dispatch: api.dispatch, maintain: async () => {},
    select: async () => null, record: async () => {}
  })
  return { api, ctx, card, pool, message, clock, tabs, storage, identities, sent, updates, alarms, cleared, updated }
}

test('三站卡片复用平台清单、实时身份、动作和独立的到期与限额规则', async () => {
  const { pool, storage, ctx, clock } = fixture()
  const day = ctx.JuejinInteractionCore.dayKey(clock.now)
  storage.jjiaSettings = { enabled: { pinLike: false } }
  storage.jjiaState = {
    checkinDay: day, makeupSweepDay: day, pinPending: { sourceId: 'pending' },
    articleDaily: { day, count: 1 }, articleLikeNextAt: clock.now + 60000, pinCommentNeedsReview: true
  }
  storage.csdniaState = { follow: { daily: { day, count: 5 } }, broadcast: { needsReview: true } }
  storage.xhsiaTaskState = { poster: { nextAt: clock.now + 1, lastRunAt: clock.now - 1, lastResult: 'published' } }
  const { cards } = await pool()
  const get = (platform, taskId) => cards.find(card => card.platform === platform && card.taskId === taskId)
  assert.equal(cards.length, ctx.JuejinInteractionCore.TASKS.length + ctx.CsdnInteractionCore.TASKS.length + ctx.XhsInteractionTasks.TASKS.length)
  assert.equal(get('juejin', 'checkin').quotaReached, true)
  assert.equal(get('juejin', 'article').quota, '1/1')
  assert.equal(get('juejin', 'articleLike').frequency, '间隔至少 10 分钟')
  assert.equal(get('csdn', 'follow').frequency, '间隔至少 30 分钟')
  assert.equal(get('xhs', 'comment').frequency, '中档')
  assert.equal(get('juejin', 'pinLike').eligibleReason, '')
  assert.equal(get('juejin', 'articleLike').eligibleReason, '冷却中')
  assert.equal(get('juejin', 'pinComment').blocked, true)
  assert.match(get('juejin', 'pin').reason, /核对/)
  assert.equal(get('xhs', 'poster').lastResult, 'published')
  assert.equal(get('xhs', 'poster').nextAt, clock.now + 1)
  assert.equal(get('xhs', 'comment').action, '对话')
  assert.equal(get('xhs', 'comment').priority, 8)
  assert.equal(get('csdn', 'follow').quotaReached, true)
  assert.equal(get('csdn', 'article-like').account, 'Writer_3')
  assert.equal(get('csdn', 'article-like').eligibleReason, '')
  assert.match(get('csdn', 'broadcast').reason, /核对/)
})

const sites = [
  { platform: 'juejin', tab: 1, task: 'articleLike', settings: 'jjiaSettings', scheduler: 'jjiaScheduler', toggle: 'jjia-schedule-set', run: 'jjia-open-task' },
  { platform: 'xhs', tab: 2, task: 'comment', settings: 'xhsiaTasks', scheduler: 'xhsiaScheduler', toggle: 'xhsia-schedule-set', run: 'xhsia-task-run-now' },
  { platform: 'csdn', tab: 3, task: 'article-like', settings: 'csdniaSettings', scheduler: 'csdniaScheduler', toggle: 'csdnia-schedule-set', run: 'csdnia-task-run-now' }
]

// 恢复排班时只观察开关变化；具体派发由用例显式选择，以免协调器先占用其他平台。
function manualFixture() {
  const f = fixture()
  f.ctx.XrcProfileCoordinator = { request() {}, manual(_, work) { return work() } }
  return f
}

test('三站忽略旧单项关闭，保留整站暂停并复核旧选择，恢复后所有任务重新参与排班', async () => {
  for (const site of sites) {
    const { api, ctx, storage, card, pool, message, sent } = manualFixture()
    const { settings, platform, task, tab, toggle } = site
    storage[settings] = { ...storage[settings], enabled: { [task]: false } }
    const choice = await card(platform, task)
    assert.equal(choice.eligibleReason, '')
    const all = async () => (await pool()).cards.filter(item => item.platform === platform)
    storage[settings].enabled = Object.fromEntries((await all()).map(item => [item.taskId, false]))
    assert.ok((await all()).every(item => item.enabled && item.holdReason === '平台排班已暂停'))
    assert.equal((await api.dispatch(choice)).ok, false)
    assert.equal((await message(tab, { type: toggle, enabled: true, login: 'writer_3' })).ok, true)
    assert.ok((await all()).every(item => item.enabled && !item.holdReason))
    assert.equal((await card(platform, task)).eligibleReason, '')
    assert.equal((await message(tab, { type: toggle, enabled: false })).ok, true)
    storage[settings].enabled[task] = true
    assert.equal((await api.dispatch(choice)).ok, false)
    assert.deepEqual(sent, [])
    assert.equal((await message(tab, { type: toggle, enabled: true, login: 'writer_3' })).ok, true)
    assert.ok(Object.values(storage[settings].enabled).every(Boolean))
    assert.equal((await api.dispatch(choice)).ok, true)
    assert.equal(storage[site.scheduler].activeTask, task)
    assert.equal((await message(tab, { type: toggle, enabled: false })).ok, true)
    assert.equal(storage[site.scheduler].activeTask, '')
    assert.equal(ctx.XrcTaskPool.eligibleTasks(await pool()).some(item => item.platform === platform), false)
  }
})

test('三站暂停后立即执行仅授权单次，不隐式恢复自动排班，手动派发不被再次暂停误清', async () => {
  for (const { settings, scheduler, task, tab, toggle, run } of sites) {
    const { storage, message, sent } = manualFixture()
    assert.equal((await message(tab, { type: toggle, enabled: false })).ok, true)
    assert.equal((await message(tab, { type: run, task })).ok, true)
    assert.equal(storage[scheduler].manual, true)
    assert.equal(storage[scheduler].activeTask, task)
    assert.equal(sent.at(-1).manual, true)
    assert.equal(storage[settings].scheduleEnabled, false)
    assert.ok(Object.values(storage[settings].enabled).every(value => !value))
    await message(tab, { type: toggle, enabled: false })
    assert.equal(storage[scheduler].activeTask, task)
    assert.equal((await message(tab, { type: run, task })).ok, false)
  }
})

test('手动操作必须由发起页和原执行页分别确认同一账号，不能借其他标签页的登录态', async () => {
  for (const site of sites) {
    const { storage, tabs, identities, message, sent } = manualFixture()
    const { tab, scheduler, task, run, platform } = site
    const original = identities[tab]
    const other = { platform, account: platform === 'juejin' ? '883344' : 'otherid' }
    const working = { ...tabs.find(item => item.id === tab), id: 4 }
    tabs.push(working, { ...working, id: 5 })
    storage[scheduler] = { tabId: 4, workingTask: task }
    identities[5] = original
    const request = () => message(tab, { type: run, task })
    for (const [sender, target] of [[original, other], [other, original], [undefined, original], [original, undefined],
      [original, { ...original, risk: '操作受限' }]]) {
      identities[tab] = sender
      identities[4] = target
      assert.equal((await request()).ok, false)
    }
    identities[4] = original
    working.discarded = true
    assert.equal((await request()).ok, false)
    assert.deepEqual(sent, [])
    working.discarded = false
    tabs.splice(tabs.indexOf(working), 1)
    assert.equal((await request()).ok, false)
    tabs.push(working)
    assert.equal((await request()).ok, true)
    assert.equal(sent.at(-1).id, 4)
    assert.equal(storage[scheduler].poolAccount, original.account)
    assert.equal(storage[scheduler].workingTask, task)
    if (platform === 'xhs') {
      const start = { type: 'xhsia-task-activity', task, running: true }
      assert.equal((await message(4, { ...start, account: other.account })).ok, false)
      assert.equal((await message(4, { ...start, account: original.account })).ok, true)
    }
  }
})

test('三站手动派发后保留长期执行页，仅开启排班时恢复原页，其他同站页面不接替', async () => {
  for (const { tab, scheduler, task, run, settings, toggle, platform } of sites) {
    const { ctx, api, storage, clock, tabs, identities, message, sent } = manualFixture()
    const reloads = []
    ctx.chrome.tabs.reload = async id => reloads.push(id)
    const working = tabs.find(item => item.id === tab)
    tabs.push({ ...working, id: 4 })
    identities[4] = identities[tab]
    await message(tab, { type: toggle, enabled: false })
    assert.equal((await message(tab, { type: run, task })).ok, true)
    assert.equal(storage[scheduler].workingTask, task)
    assert.equal(storage[settings].scheduleEnabled, false)
    if (platform === 'csdn') {
      const account = identities[tab].account
      assert.equal((await message(tab, { type: 'csdnia-task-activity', task, account, running: true })).ok, true)
      assert.equal((await message(tab, { type: 'csdnia-feed-reserve', task, account, targetId: '123' })).ok, true)
      assert.equal(storage[settings].scheduleEnabled, false)
      await message(tab, { type: 'csdnia-task-activity', task, running: false })
    } else if (platform === 'xhs') {
      const start = { type: 'xhsia-task-activity', task, account: identities[tab].account, running: true }
      assert.equal((await message(tab, start)).ok, true)
      assert.equal((await message(tab, { type: 'xhsia-task-cycle-complete', task, result: 'done' })).ok, true)
    } else {
      // 未认领的手动派发超时后，也保留已核验的原页。
      clock.now += 120001
    }
    working.discarded = true
    const inspect = async () => (await api.sources(clock.now, { reconcile: true })).find(item => item.platform === platform)
    assert.equal((await inspect()).pageStatus, 'discarded')
    assert.deepEqual(reloads, [])
    await message(tab, { type: toggle, enabled: true, login: 'writer_3' })
    assert.equal((await inspect()).pageStatus, 'discarded')
    assert.deepEqual(reloads, [tab])
    assert.equal(sent.length, 1)
    assert.equal(storage[scheduler].tabId, tab)
  }
})

test('掘金确认只解除同账号同一笔记录，保留其他任务、每日额度和冷却，不释放写作占位', async () => {
  const { ctx, message, storage, clock } = fixture()
  const core = ctx.JuejinInteractionCore
  const daily = { day: core.dayKey(clock.now), count: 4 }
  storage.jjiaState = {
    articleLikeNeedsReview: true, articleLikeReviewAccount: '120002', articleLikeDaily: daily, articleLikeNextAt: clock.now + 50000,
    pinPending: { marker: '旧版未确认' }, articlePending: { phase: 'claim', claimId: 'active', createdAt: clock.now }
  }
  const review = task => ({ type: 'jjia-review-task', task, account: '120002', reviewKey: core.reviewKey(task, storage.jjiaState) })
  const current = review('articleLike')
  assert.equal((await message(1, { type: 'jjia-open-task', task: 'articleLike' })).ok, false)
  assert.equal((await message(1, { ...current, account: '99999' })).ok, false)
  assert.equal((await message(1, { ...current, reviewKey: 'stale' })).ok, false)
  assert.equal((await message(1, current)).ok, true)
  assert.equal(storage.jjiaState.articleLikeNeedsReview, false)
  assert.equal(storage.jjiaState.articleLikeNextAt, clock.now + 50000)
  assert.deepEqual(storage.jjiaState.articleLikeDaily, daily)
  assert.equal((await message(1, current)).ok, false)
  assert.equal(storage.jjiaState.pinPending.marker, '旧版未确认')
  assert.equal((await message(1, review('pin'))).ok, true)
  assert.equal(storage.jjiaState.pinPending, '')
  assert.equal((await message(1, review('article'))).ok, false)
  assert.equal(storage.jjiaState.articlePending.claimId, 'active')
})

test('CSDN 群发成功或待核对时，恢复排班不能重复发送，重新准备仍受冷却与额度限制', async () => {
  const { ctx, storage, clock, card, message, identities, api } = manualFixture()
  const core = ctx.CsdnInteractionCore
  identities[3].remaining = 1
  const original = await card('csdn', 'broadcast')
  const login = 'writer_3'
  storage.csdniaState = { broadcast: { lastResult: 'success', lastRunAt: clock.now - 1000 } }
  for (const enabled of [false, true]) {
    assert.equal((await message(3, { type: 'csdnia-schedule-set', enabled, login })).ok, true)
    assert.equal(storage.csdniaSettings.broadcastNeedsPreparation, true)
    assert.equal((await api.dispatch(original)).ok, false)
  }
  const submit = (prepare, patch) => message(3, {
    type: 'csdnia-review-task', task: 'broadcast', login, prepare, audience: 'all', content: core.DEFAULT_CONTENT,
    reviewKey: core.reviewKey(core.normalizeState(storage.csdniaState).broadcast), ...patch
  })
  assert.equal((await submit(true, { content: '其他文案' })).ok, false)
  assert.equal((await submit(true)).ok, true)
  assert.equal((await card('csdn', 'broadcast')).eligibleReason, '')
  storage.csdniaState.broadcast = { lastResult: 'failed', needsReview: true, reviewAccount: login, nextAt: clock.now + 1000 }
  assert.equal((await submit(true)).ok, false)
  assert.equal((await submit(false, { reviewKey: 'stale' })).ok, false)
  storage.csdniaSettings.username = 'other'
  assert.equal((await submit(false, { login: 'other' })).ok, false)
  storage.csdniaSettings.username = login
  assert.equal((await submit(false)).ok, true)
  assert.match((await card('csdn', 'broadcast')).reason, /准备/)
  assert.equal((await submit(true)).ok, true)
  assert.equal((await card('csdn', 'broadcast')).eligibleReason, '冷却中')
  clock.now += 1001
  identities[3].remaining = 0
  assert.equal((await api.dispatch(original)).ok, false)
  identities[3].remaining = 1
  assert.equal((await api.dispatch(original)).ok, true)
})

test('小红书冷却记录含中文限流提示时也不能通过手动执行绕过', async () => {
  const { clock, storage, message, sent } = fixture()
  storage.xhsiaTaskState = { comment: { lastResult: '小红书提示操作过于频繁', nextAt: clock.now + 900000 } }
  assert.match((await message(2, { type: 'xhsia-task-run-now', task: 'comment' })).error, /冷却/)
  assert.equal(storage.xhsiaTaskState.comment.nextAt, clock.now + 900000)
  assert.deepEqual(sent, [])
})

test('CSDN 另一页完成群发后，旧确认卡不能启动新一轮；切号也不能解除旧账号待核对状态', async () => {
  const { ctx, storage, clock, message } = manualFixture()
  const core = ctx.CsdnInteractionCore
  const claim = { type: 'csdnia-task-activity', task: 'broadcast', running: true, manual: true, account: 'writer_3',
    reviewKey: core.reviewKey(core.normalizeState().broadcast) }
  storage.csdniaState = { broadcast: { lastRunAt: clock.now, lastResult: 'success', total: 4, preparedAfterSuccess: true } }
  assert.equal((await message(3, claim)).ok, false)
  assert.equal(storage.csdniaScheduler?.running, undefined)
  storage.csdniaState.broadcast = { lastRunAt: clock.now, lastResult: 'failed', needsReview: true }
  await message(3, { type: 'csdnia-pause-previous', previous: 'writer_3' })
  assert.equal(storage.csdniaState.broadcast.reviewAccount, 'writer_3')
  storage.csdniaSettings.username = 'other'
  const review = { type: 'csdnia-review-task', task: 'broadcast', login: 'other', reviewKey: core.reviewKey(storage.csdniaState.broadcast) }
  assert.equal((await message(3, review)).ok, false)
  assert.equal(storage.csdniaState.broadcast.needsReview, true)
})

test('页面缺失、探测无响应、错误身份、未登录或风险提示均不派发', async () => {
  const { identities, card, tabs, api, sent, updates } = fixture()
  const choice = await card('juejin', 'articleLike')
  for (const reply of [undefined, { platform: 'csdn', account: choice.account }, { platform: 'juejin', account: '' },
    { platform: 'juejin', account: 'abc' }, { platform: 'juejin', account: '9876' }]) {
    identities[1] = reply
    assert.equal((await api.dispatch(choice)).ok, false)
  }
  identities[2].risk = '操作过于频繁'
  assert.equal((await card('xhs', 'comment')).blocked, true)
  identities[3].account = 'other'
  assert.equal((await card('csdn', 'article-like')).accountMatched, false)
  tabs.splice(0)
  assert.equal((await card('juejin', 'articleLike')).pageReady, false)
  assert.deepEqual(sent, [])
  assert.deepEqual(updates, [])
})

test('精确复核 key、账号和到期任务，首选项过期时不改排班也不派发备选项', async () => {
  const { storage, api, card, sent, updates, clock } = fixture()
  const choice = await card('xhs', 'comment')
  for (const tampered of [{ key: '' }, { key: 'xhs:a22b44:poster' }, { account: '' }, { taskId: 'poster' }]) {
    assert.equal((await api.dispatch({ ...choice, ...tampered })).ok, false)
  }
  storage.xhsiaTaskState = { comment: { nextAt: clock.now + 50000 } }
  assert.equal((await api.dispatch(choice)).ok, false)
  assert.equal(storage.xhsiaTaskState.comment.nextAt, clock.now + 50000)
  storage.xhsiaTaskState = {}
  storage.xhsiaTasks = { scheduleEnabled: false, enabled: { comment: false } }
  assert.equal((await api.dispatch(choice)).ok, false)
  assert.equal(storage.xhsiaTasks.enabled.comment, false)
  assert.deepEqual(sent, [])
  assert.deepEqual(updates, [])
})

test('群发须已绑定、已确认额度且没有待核对记录，禁止占用手动确认流程', async () => {
  const { storage, identities, card, api, sent } = fixture()
  assert.equal((await card('csdn', 'broadcast')).blocked, true)
  identities[3].remaining = 0
  assert.equal((await card('csdn', 'broadcast')).quotaReached, true)
  identities[3].remaining = 2
  const choice = await card('csdn', 'broadcast')
  assert.equal(choice.quota, '剩余 2 次')
  identities[3].confirming = true
  assert.equal((await api.dispatch(choice)).ok, false)
  identities[3].confirming = false
  storage.csdniaSettings.username = ''
  assert.equal((await api.dispatch(choice)).ok, false)
  storage.csdniaSettings.username = 'writer_3'
  storage.csdniaState = { broadcast: { needsReview: true } }
  assert.equal((await api.dispatch(choice)).ok, false)
  storage.csdniaState = {}
  identities[3].remaining = 0
  assert.equal((await api.dispatch(choice)).ok, false)
  identities[3].remaining = 1
  assert.equal((await api.dispatch(choice)).ok, true)
  assert.deepEqual(sent, [{ id: 3, type: 'csdnia-run-task', task: 'broadcast' }])
})

test('派发进入站内串行队列，换页中继续占用，拒绝其他页签和新账号认领以及过期回报', async () => {
  const { storage, card, pool, message, api, ctx, updated, sent, updates } = fixture()
  const choice = await card('xhs', 'poster')
  const pair = await Promise.all([api.dispatch(choice), api.dispatch(choice)])
  assert.equal(pair.filter(result => result.ok).length, 1)
  assert.equal((await card('xhs', 'poster')).active, true)
  assert.equal((await card('xhs', 'poster')).phase, 'starting')
  assert.equal(ctx.XrcTaskPool.eligibleTasks(await pool()).length, 0)
  assert.equal(updates.length, 1)
  assert.equal(sent.length, 0)
  for (const fn of updated) fn(2, { status: 'complete' })
  await pool()
  assert.deepEqual(sent, [{ id: 2, type: 'xhsia-run-task', task: 'poster' }])
  const start = { type: 'xhsia-task-activity', task: 'poster', running: true, account: choice.account }
  assert.equal((await message(1, start)).ok, false)
  assert.equal((await message(2, { ...start, account: 'other' })).ok, false)
  assert.equal((await message(2, start)).ok, true)
  assert.equal((await message(2, start)).ok, false)
  await message(2, { ...start, running: false }, 'old')
  assert.equal(storage.xhsiaScheduler.running, true)
  assert.equal((await message(3, { type: 'csdnia-task-run-now', task: 'follow' })).ok, false)
  await message(2, { ...start, running: false })
  assert.equal(storage.xhsiaScheduler.running, false)
})

test('非空闲平台执行中保持锁，页面关闭、派发过期或已结束后恢复调度', async () => {
  const { storage, card, clock, identities, tabs } = fixture()
  storage.jjiaScheduler = { activeTask: 'pin', tabId: 1, dispatchedAt: clock.now - 120001 }
  assert.equal((await card('juejin', 'pin')).active, false)
  storage.jjiaScheduler = { activeTask: 'checkin', running: true, tabId: 1, activeAt: clock.now - 700000 }
  identities[1].activity = { task: 'checkin', running: true }
  assert.equal((await card('juejin', 'checkin')).active, true)
  identities[1].activity.running = false
  clock.now += 121000
  assert.equal((await card('juejin', 'checkin')).active, false)
  storage.xhsiaScheduler = { activeTask: 'comment', running: true, tabId: 2, activeAt: clock.now }
  tabs.splice(1, 1)
  assert.equal((await card('xhs', 'comment')).active, false)
})

test('统一池清除三个旧分钟闹钟，站内 kick 只通知协调器，不能等待自己的队列', async () => {
  const { ctx, alarms, cleared, message, sent, updates } = fixture()
  assert.deepEqual(alarms, [])
  assert.deepEqual(cleared.sort(), ['csdnia-schedule', 'jjia-schedule', 'xhsia-schedule'])
  let kicks = 0
  ctx.XrcProfileCoordinator = { request() { kicks++; return new Promise(() => {}) } }
  for (const [id, name] of [[1, 'jjia'], [2, 'xhsia'], [3, 'csdnia']]) {
    assert.equal((await message(id, { type: name + '-scheduler-kick' })).ok, true)
  }
  assert.equal(kicks, 3)
  assert.deepEqual(sent, [])
  assert.deepEqual(updates, [])
})

test('看板只读快照不写锁，协调器可回收过期锁，早于派发的快照时间不会释放新锁', async () => {
  const { storage, api, clock, card } = fixture()
  storage.jjiaScheduler = { activeTask: 'articleLike', tabId: 1, dispatchedAt: clock.now - 200000 }
  const prior = structuredClone(storage)
  await api.sources(clock.now)
  assert.deepEqual(storage, prior)
  await api.sources(clock.now, { reconcile: true })
  assert.equal(storage.jjiaScheduler.activeTask, '')
  const choice = await card('juejin', 'articleLike')
  assert.equal((await api.dispatch(choice)).ok, true)
  await api.sources(clock.now - 1000, { reconcile: true })
  assert.equal(storage.jjiaScheduler.activeTask, 'articleLike')
})

test('小红书切换文档只允许同账号续跑，写入下一轮冷却时立即释放执行位', async () => {
  const { api, card, clock, message, storage } = fixture()
  const choice = await card('xhs', 'comment')
  assert.equal((await api.dispatch(choice)).ok, true)
  const start = { type: 'xhsia-task-activity', task: 'comment', running: true, account: choice.account }
  assert.equal((await message(2, { ...start, resume: true })).ok, false)
  assert.equal((await message(2, start)).ok, true)
  assert.equal((await message(2, { ...start, resume: true, account: 'other' }, 'next')).ok, false)
  assert.equal((await message(2, { ...start, resume: true }, 'next')).ok, true)
  const complete = { type: 'xhsia-task-cycle-complete', task: 'comment', nextAt: clock.now + 60000, result: '等待下轮' }
  assert.equal((await message(2, complete)).ok, false)
  assert.equal((await message(2, complete, 'next')).ok, true)
  assert.equal(storage.xhsiaScheduler.activeTask, '')
  assert.equal((await card('xhs', 'comment')).eligibleReason, '冷却中')
  assert.equal((await card('juejin', 'articleLike')).eligibleReason, '')
})

test('小红书只接受自己账号栏指向站内完整个人资料路径的链接', () => {
  const ctx = vm.createContext({ URL })
  vm.runInContext(read('xhs/note.js'), ctx)
  for (const hostname of ['www.xiaohongshu.com', 'creator.xiaohongshu.com']) {
    const identity = href => ctx.XhsInteractionNote.currentUserId({
      location: { hostname },
      querySelector: selector => selector.includes(hostname.startsWith('creator') ? '.user_avatar' : 'li.user')
        ? { closest: () => ({ getAttribute: () => href }) } : null
    })
    assert.equal(identity('/user/profile/aa0102?from=side'), 'aa0102')
    assert.equal(identity('https://wrong.example/user/profile/aa0102'), '')
    assert.equal(identity('/user/profile/aa0102-bad'), '')
    assert.equal(identity('/post/123'), '')
  }
})

test('页面探测只读取本人身份，派发前重读登录态和对应人群额度', async () => {
  const listeners = []
  const document = { readyState: 'loading', addEventListener() {}, cookie: 'UserName=live_writer' }
  let account = '102233'
  const requests = []
  const ctx = vm.createContext({
    document, location: { pathname: '/' }, AbortSignal,
    chrome: { runtime: { onMessage: { addListener(fn) { listeners.push(fn) } } } },
    JuejinFeed: { currentUser: async () => account },
    fetch: async (url, { method }) => {
      requests.push(method)
      return { ok: true, json: async () => ({ code: 200, data: { allFansRemain: 3, activeFansRemain: 1 } }) }
    }
  })
  for (const file of ['actionTaxonomy.js', 'juejin/core.js', 'juejin/content.js', 'csdn/core.js', 'csdn/content.js']) {
    vm.runInContext(read(file), ctx, { filename: file })
  }
  const ask = msg => new Promise(resolve => {
    for (const listener of listeners) {
      if (listener(msg, {}, resolve) === true) return
    }
  })
  const probe = platform => ask({ type: 'xrc-pool-probe', platform, fresh: true })
  assert.equal((await probe('juejin')).account, account)
  account = '100009'
  assert.equal((await probe('juejin')).account, account)
  assert.equal((await probe('csdn')).account, 'live_writer')
  const quota = { type: 'csdnia-pool-quota', account: 'live_writer', audience: 'active' }
  assert.equal((await ask(quota)).remaining, 1)
  assert.equal((await ask({ ...quota, audience: 'all' })).remaining, 3)
  assert.deepEqual(requests, ['GET', 'GET'])
  assert.equal((await ask({ ...quota, fresh: true })).remaining, 1)
  assert.deepEqual(requests, ['GET', 'GET', 'GET', 'GET'])
  document.cookie = ''
  assert.equal((await probe('csdn')).account, '')
})
