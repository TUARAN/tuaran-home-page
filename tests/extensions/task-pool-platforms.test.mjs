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
  assert.equal(get('juejin', 'pinLike').enabled, false)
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
  storage.xhsiaTasks = { enabled: { comment: false } }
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
