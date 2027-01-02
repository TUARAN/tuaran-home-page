import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'

const require = createRequire(import.meta.url)
const root = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)
const read = (file) => readFileSync(new URL(file, root), 'utf8')
const zhihuCore = require('../../tools/x-reply-clipboard-extension/zhihu/core.js')
const zhihuReceipt = require('../../tools/x-reply-clipboard-extension/zhihu/receipt.js')
const toutiaoCore = require('../../tools/x-reply-clipboard-extension/toutiao/core.js')
const toutiaoReceipt = require('../../tools/x-reply-clipboard-extension/toutiao/receipt.js')

function backgroundFixture(core, { tabs = [], settings = {}, state = {}, scheduler = {}, chat = null } = {}) {
  const prefix = core.PREFIX
  const storage = {
    [core.SETTINGS_KEY]: structuredClone(settings),
    [core.STATE_KEY]: structuredClone(state),
    [core.SCHEDULER_KEY]: structuredClone(scheduler)
  }
  const updates = []
  const sent = []
  const listeners = []
  const alarms = [], cleared = [], requests = []
  const identities = new Map(tabs.map(tab => [tab.id, { platform: core.PLATFORM, account: settings.username || 'writer' }]))
  const fixture = { identities, alarms, cleared, requests, occupied: false }
  let onUpdated = () => {}
  const ctxChrome = {
    storage: { local: {
      async get(keys = []) {
        if (typeof keys === 'string') return { [keys]: structuredClone(storage[keys]) }
        return Object.fromEntries(keys.map((key) => [key, structuredClone(storage[key])]))
      },
      async set(patch) { Object.assign(storage, structuredClone(patch)) }
    } },
    tabs: {
      async query() { return tabs.map((tab) => ({ ...tab })) },
      async get(id) { return tabs.find((tab) => tab.id === id) || Promise.reject(new Error('missing')) },
      async update(id, patch) {
        updates.push([id, patch])
        const tab = tabs.find((item) => item.id === id)
        if (patch.url) tab.url = patch.url
        return { ...tab }
      },
      async sendMessage(id, message) {
        if (message.type === 'xrc-pool-probe') return identities.get(id)
        sent.push([id, message])
        return { ok: true }
      },
      onRemoved: { addListener() {} },
      onUpdated: { addListener(fn) { onUpdated = fn } }
    },
    alarms: { create(name) { alarms.push(name) }, clear(name) { cleared.push(name) }, onAlarm: { addListener() {} } },
    runtime: { onMessage: { addListener(fn) { listeners.push(fn) } }, getManifest: () => ({ version: '5.53.3' }) }
  }
  const ctx = vm.createContext({
    chrome: ctxChrome, URL, AbortSignal, console, setTimeout: () => {}, clearTimeout: () => {}, structuredClone,
    xrcChatCompletion: chat || undefined,
    crypto: globalThis.crypto
  })
  vm.runInContext(read('platformBoard.js') + read('taskPool.js'), ctx)
  vm.runInContext(read('actionTaxonomy.js') + read('platformReceipt.js') + read('feedPlatform.js'), ctx)
  const platform = core.PLATFORM
  vm.runInContext(read(`${platform}/core.js`), ctx)
  vm.runInContext(read(`${platform}/receipt.js`), ctx)
  vm.runInContext(read('platformScheduler.js') + read(`${platform}/background.js`), ctx)
  vm.runInContext(read('taskPoolPlatforms.js') + read('profileCoordinator.js'), ctx)
  const api = ctx.XrcPoolPlatforms
  const pool = async () => {
    const sources = await api.sources()
    if (fixture.occupied) sources.push({ platform: 'x', account: 'bob', tasks: [{ id: 'timeline', active: true }] })
    return ctx.XrcTaskPool.buildPool(sources)
  }
  const coordinator = ctx.createProfileCoordinator({
    poolApi: ctx.XrcTaskPool, snapshot: pool, dispatch: api.dispatch,
    maintain: async () => {}, select: async () => null, record: async () => {}
  })
  ctx.XrcProfileCoordinator = { ...coordinator, request() { requests.push('profile') } }
  const message = (name, fields = {}, tabId = tabs[0]?.id, documentId = 'doc') => new Promise((resolve, reject) => {
    const tab = tabs.find(tab => tab.id === tabId)
    const data = { type: prefix + '-' + name, ...fields }
    for (const listener of listeners) {
      if (listener(data, { tab, url: tab?.url, documentId }, resolve) === true) return
    }
    reject(new Error('Missing listener ' + name))
  })
  const card = async task => (await pool()).cards.find(item => item.platform === platform && item.taskId === task)
  const dispatch = async task => api.dispatch(await card(task))
  return Object.assign(fixture, { ctx, storage, tabs, updates, sent, listeners, onUpdated, pool, card, dispatch, message })
}

test('知乎与今日头条默认三项任务、频率和上限对齐掘金基础档', () => {
  for (const [core, platform, label] of [[zhihuCore, 'zhihu', '知乎'], [toutiaoCore, 'toutiao', '今日头条']]) {
    assert.equal(core.PLATFORM, platform)
    assert.equal(core.PLATFORM_NAME, label)
    assert.deepEqual(core.TASKS.map((task) => task.id), ['like', 'comment', 'follow'])
    assert.deepEqual(core.TASKS.map((task) => task.receipt), [`${platform}-like`, `${platform}-comment`, `${platform}-follow`])
    assert.deepEqual(core.TASKS.map((task) => task.label), ['点赞内容', '评论内容', '关注作者'])
    assert.equal(core.TASKS[0].category, '表态')
    assert.equal(core.TASKS[1].category, '对话')
    assert.equal(core.TASKS[2].category, '连接')
    const defaults = core.defaultSettings()
    for (const task of core.TASKS) assert.equal(defaults.enabled[task.id], true)
    assert.equal(defaults.scheduleEnabled, true)
    assert.equal(core.normalizeSettings({ enabled: { like: false } }).enabled.like, true)
    assert.equal(core.normalizeSettings({ enabled: { like: false, comment: false, follow: false } }).scheduleEnabled, false)
    assert.equal(core.normalizeSettings({ scheduleEnabled: false }).enabled.like, false)
    assert.equal(core.normalizeSettings({ enabled: { like: false } }).enabled.comment, true)
    assert.equal(core.dailyLimit('like'), 10)
    assert.equal(core.dailyLimit('comment'), 10)
    assert.equal(core.dailyLimit('follow'), 5)
    assert.equal(core.intervalFor('like'), 10 * 60000)
    assert.equal(core.intervalFor('comment'), 10 * 60000)
    assert.equal(core.intervalFor('follow'), 30 * 60000)
    const now = Date.parse('2026-12-23T04:00:00Z')
    assert.equal(core.nextFeedAt(defaults, 'like', now), now + 10 * 60000)
    assert.equal(core.nextFeedAt(defaults, 'follow', now), now + 30 * 60000)
    assert.equal(core.retryAt(now, 'quota'), now + 6 * 60 * 60000)
    assert.equal(core.retryAt(now, 'failed'), now + 15 * 60000)
  }
})

test('资讯流平台状态支持每日额度、冷却、待核对和任务排序', () => {
  const core = zhihuCore
  const now = Date.parse('2026-12-23T04:00:00Z')
  const day = core.dayKey(now)
  const settings = core.normalizeSettings({ username: ' @writer ' })
  assert.equal(settings.username, 'writer')
  const state = core.normalizeState({
    like: { daily: { day, count: 9 } },
    comment: { daily: { day, count: 10 } },
    follow: { daily: { day, count: 4 }, nextAt: now + 1000 },
    feedSeen: { writer: { like: ['question:1'] } }
  })
  assert.equal(core.dailyCount('like', state, now), 9)
  assert.equal(core.shouldRun('like', settings, state, now), true)
  assert.equal(core.shouldRun('comment', settings, state, now), false)
  assert.equal(core.shouldRun('follow', settings, state, now), false)
  assert.equal(core.nextDueTask({ settings, state, now }), 'like')
  state.like.needsReview = true
  assert.equal(core.shouldRun('like', settings, state, now), false)
  assert.equal(core.nextDueTask({ settings, state, now }), '')
  state.like.needsReview = false
  state.follow.nextAt = now
  state.follow.daily.count = 4
  assert.equal(core.nextDueTask({ settings, state, now, prefer: 'follow' }), 'follow')
  assert.equal(core.nextDueTask({ settings: { enabled: { like: false, comment: false, follow: false } }, state, now }), '')
  assert.equal(state.feedSeen.writer.like[0], 'question:1')
})

test('知乎与今日头条回执、社区任务与平台白名单接通', async () => {
  assert.equal(zhihuReceipt.PLATFORM, 'zhihu')
  assert.equal(toutiaoReceipt.PLATFORM, 'toutiao')
  for (const task of ['zhihu-like', 'zhihu-comment', 'zhihu-follow']) {
    assert.equal(zhihuReceipt.normalizeEvent({ id: 'event-zhihu-0001', task, result: 'success', targetId: 'question:1' }).task, task)
  }
  for (const task of ['toutiao-like', 'toutiao-comment', 'toutiao-follow']) {
    assert.equal(toutiaoReceipt.normalizeEvent({ id: 'event-toutiao-0001', task, result: 'success', targetId: 'article:1' }).task, task)
  }
  assert.equal(zhihuReceipt.normalizeEvent({ id: 'event-zhihu-0002', task: 'article-like', result: 'success' }), null)
  const { COMMUNITY_ACTION_TASKS, COMMUNITY_ACTION_PLATFORMS, normalizeCommunityActionReport } = await import('../../lib/community/communityActions.js')
  for (const platform of ['zhihu', 'toutiao']) {
    assert.ok(COMMUNITY_ACTION_PLATFORMS.includes(platform))
    assert.deepEqual(COMMUNITY_ACTION_TASKS.filter((item) => item.platform === platform).map((item) => item.task), [`${platform}-like`, `${platform}-comment`, `${platform}-follow`])
  }
  const now = Date.parse('2026-12-23T03:00:00.000Z')
  const report = normalizeCommunityActionReport({
    deviceId: 'device-zhihu-0001', platform: 'zhihu', extensionVersion: '5.53.3', accountHandle: 'writer',
    events: [{ id: 'event-zhihu-0001', task: 'zhihu-like', result: 'success', targetId: 'question:1', occurredAt: now }]
  }, now)
  assert.equal(report.ok, true)
  assert.equal(report.events[0].task, 'zhihu-like')
})

for (const core of [zhihuCore, toutiaoCore]) {
  const { PLATFORM: platform, PREFIX: prefix, SCHEDULER_KEY: schedulerKey, STATE_KEY: stateKey, SETTINGS_KEY: settingsKey } = core
  const account = 'writer'
  const feed = { id: 3, url: core.FEED_URL }
  const home = { id: 7, url: core.FEED_URL + 'people/example' }
  const targetId = platform === 'zhihu' ? 'question:1' : 'article:123'
  const eventId = platform + '-like-0001'
  const claim = { task: 'like', running: true, account, eventId }
  const reserve = { task: 'like', account, eventId, targetId }
  const completion = { task: 'like', username: account, targetId, result: 'success', eventId }
  const fixture = (overrides = {}) => backgroundFixture(core, { tabs: [{ ...feed }], settings: { username: account }, ...overrides })

  test(platform + ' 只接受统一池派发，复用执行页并检查当前账号和文档', async () => {
    const f = fixture({ tabs: [{ ...feed }, { ...home }], scheduler: { tabId: home.id } })
    assert.deepEqual(f.alarms, [])
    assert.ok(f.cleared.includes(prefix + '-schedule'))
    assert.deepEqual(f.sent, [])
    assert.equal((await f.message('task-activity', claim)).ok, false)
    assert.equal((await f.dispatch('like')).ok, true)
    assert.equal(f.storage[schedulerKey].tabId, home.id)
    assert.equal(f.storage[schedulerKey].poolAccount, account)
    assert.deepEqual(structuredClone(f.updates), [[home.id, { url: core.FEED_URL, active: false }]])
    assert.deepEqual(f.sent, [])
    f.onUpdated(home.id, { status: 'complete' })
    await f.pool()
    assert.deepEqual(structuredClone(f.sent), [[home.id, { type: prefix + '-run-task', task: 'like' }]])
    assert.equal((await f.message('task-activity', claim, feed.id)).ok, false)
    assert.equal((await f.message('task-activity', { ...claim, account: 'other' }, home.id)).ok, false)
    assert.equal((await f.message('task-activity', claim, home.id)).ok, true)
    assert.equal((await f.message('task-activity', claim, home.id)).ok, false)
    assert.equal((await f.message('feed-reserve', reserve, home.id, 'stale')).ok, false)
    assert.equal((await f.message('feed-reserve', { ...reserve, account: 'other' }, home.id)).ok, false)
    assert.equal((await f.message('feed-reserve', { ...reserve, targetId: '  ' }, home.id)).ok, false)
    assert.equal((await f.message('task-cycle-complete', completion, home.id)).ok, false)
    assert.equal((await f.message('feed-reserve', reserve, home.id)).ok, true)
    const item = f.storage[stateKey].like
    assert.equal(item.needsReview, true)
    assert.equal(item.pending.targetId, targetId)
    assert.equal(item.nextAt, item.pending.at + 10 * 60000)
    assert.equal(f.storage[stateKey].feedSeen.writer.like[0], targetId)
    assert.match((await f.message('feed-reserve', reserve, home.id)).error, /待核对/)
    assert.equal((await f.message('task-cycle-complete', { ...completion, targetId: 'wrong' }, home.id)).ok, false)
    assert.equal((await f.message('task-activity', { ...claim, running: false, eventId: 'stale' }, home.id)).ok, false)
    assert.equal((await f.message('task-cycle-complete', completion, home.id, 'stale')).ok, false)
    assert.equal(f.storage[schedulerKey].running, true)
    assert.equal((await f.message('task-cycle-complete', completion, home.id)).ok, true)
    assert.equal((await f.message('task-cycle-complete', completion, home.id)).duplicate, true)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(f.storage[prefix + 'CommunityReport'].queue.length, 1)
    const saved = f.storage[stateKey].like
    assert.equal(saved.needsReview, false)
    assert.equal(saved.pending, undefined)
    assert.equal(saved.total, 1)
    assert.equal(saved.daily.count, 1)
    assert.equal(saved.history.days[core.dayKey()].success, 1)
    assert.equal(f.storage[schedulerKey].tabId, home.id)
    assert.equal(f.storage[schedulerKey].poolAccount, '')
    assert.equal(f.storage[schedulerKey].activeTask, '')
    assert.deepEqual(f.requests, ['profile'])
    assert.match((await f.message('task-run-now', { task: 'like', login: account })).error, /冷却/)
  })

  test(platform + ' 旧内容脚本、切号、风险、冷却、暂停和每日上限均不能自动派发', async () => {
    for (const identity of [undefined, { account: '' }, { account: 'other' }, { account: 'unknown' }, { account, risk: '安全验证' }]) {
      const f = fixture()
      const card = await f.card('like')
      f.identities.set(feed.id, identity && { ...identity, platform })
      assert.equal((await f.ctx.XrcPoolPlatforms.dispatch(card)).ok, false)
      assert.equal((await f.message('task-run-now', { task: 'like', login: account })).ok, false)
      assert.deepEqual(f.sent, [])
    }
    const f = fixture({ state: { like: { daily: { day: core.dayKey(), count: 10 } }, comment: { nextAt: Date.now() + 99999 },
      follow: { needsReview: true } } })
    assert.match((await f.card('like')).eligibleReason, /额度/)
    assert.match((await f.card('comment')).eligibleReason, /冷却/)
    assert.match((await f.card('follow')).eligibleReason, /核对/)
    assert.match((await f.message('task-run-now', { task: 'like', login: account })).error, /上限/)
    const g = fixture()
    assert.equal((await g.dispatch('like')).ok, true)
    g.storage[stateKey] = { like: { nextAt: Date.now() + 30000 } }
    assert.equal((await g.message('task-activity', claim)).ok, false)
    g.storage[stateKey] = {}
    assert.equal((await g.message('task-activity', claim)).ok, true)
    await g.message('schedule-set', { enabled: false })
    assert.match((await g.message('feed-reserve', reserve)).error, /暂停/)
    assert.equal((await g.message('task-cycle-complete', { ...completion, result: 'failed' })).ok, true)
    assert.equal(g.storage[stateKey].like.daily.count, 0)
    assert.equal(g.storage[settingsKey].scheduleEnabled, false)
  })

  test(platform + ' 已加载的旧脚本不能独立启动、伪造事件或以错误账号报告在线', async () => {
    const f = fixture()
    for (const command of ['scheduler-kick', 'task-resume', 'community-event', 'task-set']) {
      await assert.rejects(f.message(command), /Missing listener/)
    }
    const heartbeat = () => f.message('community-heartbeat', { accountHandle: account })
    f.identities.set(feed.id, undefined)
    assert.equal((await heartbeat()).ok, false)
    f.identities.set(feed.id, { platform, account: 'someone-else' })
    assert.equal((await heartbeat()).ok, false)
    assert.equal(f.storage[prefix + 'CommunityReport'], undefined)
    f.identities.set(feed.id, { platform, account })
    assert.equal((await heartbeat()).ok, true)
    assert.deepEqual(f.sent, [])
    const long = fixture({ settings: { username: 'a'.repeat(81) } })
    long.identities.set(feed.id, { platform, account: 'a'.repeat(80) })
    assert.equal((await long.card('follow')).accountMatched, false)
  })

  test(platform + ' 手动执行共用协调器，暂停时可单次操作，核对结果保留冷却', async () => {
    const f = fixture({ settings: { username: account, scheduleEnabled: false } })
    const run = () => f.message('task-run-now', { task: 'follow', login: account })
    assert.equal((await f.dispatch('follow')).ok, false)
    f.occupied = true
    assert.match((await run()).error, /其他平台/)
    f.occupied = false
    assert.equal((await run()).ok, true)
    assert.equal(f.storage[schedulerKey].manual, true)
    assert.equal((await run()).ok, false)
    assert.equal((await f.message('task-activity', { ...claim, task: 'follow' })).ok, true)
    const newTarget = { ...reserve, task: 'follow', targetId: 'author' }
    assert.match((await f.message('feed-reserve', { ...newTarget, targetId: account })).error, /不能关注自己/)
    assert.equal((await f.message('feed-reserve', newTarget)).ok, true)
    assert.equal((await f.message('task-cycle-complete', { ...newTarget, username: account, result: 'limited', needsReview: true })).ok, true)
    const item = f.storage[stateKey].follow
    assert.equal(item.daily.count, 0)
    assert.equal(item.needsReview, true)
    assert.ok(item.nextAt >= item.lastRunAt + core.LIMIT_RETRY_MS)
    assert.equal(f.storage[settingsKey].scheduleEnabled, false)
    assert.equal((await f.message('schedule-set', { enabled: true, login: account })).ok, true)
    assert.equal(f.storage[stateKey].follow.needsReview, true)
    const review = { task: 'follow', login: account, reviewKey: core.reviewKey(item) }
    assert.equal((await f.message('review-task', { ...review, login: 'other' })).ok, false)
    assert.equal((await f.message('review-task', { ...review, reviewKey: 'stale' })).ok, false)
    assert.equal((await f.message('review-task', review)).ok, true)
    assert.equal(f.storage[stateKey].follow.needsReview, false)
    assert.equal(f.storage[stateKey].follow.nextAt, item.nextAt)
    assert.match((await run()).error, /冷却/)
  })
}

test('评论生成走当前平台模型并拒绝空泛或原文复述', async () => {
  let calls = 0
  const f = backgroundFixture(toutiaoCore, {
    chat: async () => {
      calls++
      return { content: JSON.stringify(calls === 1 ? { comment: '这个排查顺序很实用，先看日志再改配置能少走弯路。' } : { approve: true }) }
    }
  })
  const result = await f.message('generate-comment', {
    title: '一次线上故障排查记录', text: '先看网关日志，再逐步缩小到配置变更，最后回滚。', account: 'writer', displayName: '测试'
  })
  assert.equal(result.ok, true)
  assert.match(result.comment, /排查顺序/)
  assert.equal(calls, 2)
  const bad = backgroundFixture(toutiaoCore, {
    chat: async () => ({ content: JSON.stringify({ comment: '写得太好了，支持一下！' }) })
  })
  assert.match((await bad.message('generate-comment', { title: '标题', text: '一段足够长的正文内容用于测试' })).error, /没有合适的评论|空泛|具体回应/)
})

test('知乎与今日头条页面脚本接入统一面板和任务动作', () => {
  const zhihu = read('zhihu/content.js')
  const toutiao = read('toutiao/content.js')
  const shared = read('feedPlatformContent.js')
  for (const source of [zhihu, toutiao]) {
    assert.match(source, /content\.mount\(core, \{/)
    assert.match(source, /cardTargetId/)
    assert.match(source, /likeButton/)
    assert.match(source, /followButton/)
    assert.match(source, /commentButton/)
    assert.match(source, /fillEditor/)
    assert.match(source, /submitEditor/)
  }
  assert.match(zhihu, /AppHeader-profileEntry/)
  assert.match(zhihu, /ContentItem-title/)
  assert.match(zhihu, /VoteButton/)
  assert.match(zhihu, /AuthorInfo/)
  assert.match(toutiao, /user\/token/)
  assert.match(toutiao, /article\/\(\\d\+\)|article\|group/)
  assert.match(shared, /shell\.navigation\(core\.PREFIX/)
  assert.match(shared, /PlatformBoard\.taskCards/)
  assert.match(shared, /task-cycle-complete/)
  assert.match(shared, /task-run-now/)
  assert.match(shared, /feed-reserve/)
  assert.match(shared, /generate-comment/)
  assert.match(read('feedPlatform.css'), /#zhia-panel/)
  assert.match(read('feedPlatform.css'), /#tia-panel/)
})

// 在两个隔离的 VM 中运行真实 worker 与内容脚本。模拟的只有 Chrome 消息、网页 DOM 和模型响应。
function pageFixture(core, task, mode = '') {
  const account = 'MS4wLjABAAAA_' + 'a'.repeat(35)
  const prefix = core.PREFIX
  let drafts = 0
  const f = backgroundFixture(core, {
    tabs: [{ id: 11, url: core.FEED_URL }], settings: { username: account },
    chat: async () => ({ content: JSON.stringify(++drafts === 1
      ? { comment: '排查中保留前后两份配置，恢复后还能做一次差异分析。' }
      : { approve: true }) })
  })
  const state = { account, clicks: [], risk: false, messages: [], posted: '' }
  const zhihu = core.PLATFORM === 'zhihu'
  const location = new URL(core.FEED_URL)
  const authorLink = name => ({ href: core.FEED_URL + (zhihu ? 'people/' : 'c/user/token/') + name + '/' })
  const author = authorLink('author')
  const article = { href: core.FEED_URL + (zhihu ? 'question/' : 'article/') + '123' }
  const header = {
    querySelectorAll(selector) {
      if (selector.includes('a[href')) return state.account ? [authorLink(state.account), ...(state.ambiguous ? [author] : [])] : []
      return []
    }
  }
  const like = {
    textContent: '赞', getAttribute: key => key === 'aria-pressed' && state.liked ? 'true' : '',
    click() { state.clicks.push('like'); state.liked = true }
  }
  const follow = { textContent: '关注', click() { state.clicks.push('follow'); this.textContent = '已关注' } }
  const comment = { textContent: '评论', click() { state.editing = true } }
  const editor = {
    tagName: 'textarea', value: '', isConnected: true,
    closest: selector => selector.includes('dialog') ? card : null
  }
  const submit = { textContent: '发布', click() {
    state.clicks.push('comment')
    editor.isConnected = false
    if (mode !== 'unconfirmed') state.posted = editor.value
  } }
  const card = {
    isConnected: true, contains: node => node === editor,
    querySelector(selector) {
      if (selector.includes('VoteButton') || selector.includes('like-btn')) return like
      if (selector.includes('AuthorInfo button') || selector.includes('follow-btn')) return follow
      if (selector.includes('title')) return { textContent: '一次线上网关故障的排查顺序与回滚记录' }
      return null
    },
    querySelectorAll(selector) {
      if (selector.includes('/people/') || selector.includes('/c/user/')) return [author]
      if (selector.includes('/question/') || selector.includes('/article/')) return [article]
      if (selector.includes('CommentContent') || selector.includes('comment-content')) {
        return state.posted ? [{ isConnected: true, contains: () => false, textContent: state.posted }] : []
      }
      if (selector.includes('submit')) return [submit]
      return selector.includes('button') ? [comment] : []
    }
  }
  let start, receive
  const document = {
    readyState: 'loading', cookie: 'uid_tt=untrusted-cookie', addEventListener(_, handler) { start = handler },
    querySelector(selector) {
      if (selector === '#js-initialData' && state.account) {
        return { textContent: JSON.stringify({ initialState: { currentUser: { urlToken: state.account } } }) }
      }
      if (selector.includes('[role=\'banner\']')) return header
      if (selector.includes('profileEntry img')) return { alt: '点击打开displayName的主页' }
      return null
    },
    querySelectorAll(selector) {
      if (selector.includes('role="alert"')) return state.risk ? [{ textContent: '操作过于频繁' }] : []
      if (selector.includes('textarea')) return state.editing ? [editor] : []
      if (selector.startsWith('.FeedItem') || selector.startsWith('.feed-card')) return [card]
      return selector.includes('/c/user/') ? [author] : []
    }
  }
  const chrome = {
    storage: f.ctx.chrome.storage,
    runtime: {
      onMessage: { addListener(handler) { receive = handler } },
      sendMessage(message, callback) {
        state.messages.push(message)
        f.message(message.type.slice(prefix.length + 1), message).then(result => {
          if (message.type.endsWith('-feed-reserve') && mode === 'switch') state.account = 'new-owner'
          if (message.type.endsWith('-feed-reserve') && mode === 'risk') state.risk = true
          callback(result)
        })
      }
    }
  }
  let time = Date.now()
  const ctx = vm.createContext({
    chrome, document, Event, location, URL, console, crypto: globalThis.crypto,
    now: () => time, setInterval() {}, setTimeout(fn, ms) { time += ms; queueMicrotask(fn) }
  })
  vm.runInContext('Date.now = now', ctx)
  for (const file of ['actionTaxonomy.js', 'platformReceipt.js', 'feedPlatform.js', 'feedPlatformContent.js',
    core.PLATFORM + '/core.js', core.PLATFORM + '/receipt.js', core.PLATFORM + '/content.js']) {
    vm.runInContext(read(file), ctx, { filename: file })
  }
  const probe = () => {
    let result
    receive({ type: 'xrc-pool-probe', platform: core.PLATFORM }, {}, answer => { result = answer })
    return result
  }
  const run = async () => {
    f.identities.set(11, probe())
    assert.equal((await f.dispatch(task)).ok, true)
    receive(f.sent.at(-1)[1], {}, () => {})
    await new Promise(resolve => setImmediate(resolve))
    return f.storage[prefix + 'CommunityReport']?.queue || []
  }
  return { ...f, state, probe, start, run, account }
}

for (const core of [zhihuCore, toutiaoCore]) {
  test(core.PLATFORM + ' 探测和心跳不把昵称、作者或未确认的 cookie 当作执行账号', async () => {
    const f = pageFixture(core, 'like')
    assert.equal(f.probe().account, f.account)
    if (core.PLATFORM === 'toutiao') {
      f.state.ambiguous = true
      assert.equal(f.probe().account, '')
      f.state.ambiguous = false
    }
    f.state.account = 'b'.repeat(81)
    assert.equal(f.probe().account, '')
    f.state.account = ''
    assert.equal(f.probe().account, '')
    await f.start()
    assert.deepEqual(f.state.messages, [])
    f.state.risk = true
    assert.match(f.probe().risk, /受限/)
  })

  test(core.PLATFORM + ' 点赞、评论和关注核对成功后才按实际目标和完整账号上报一次', async () => {
    for (const task of ['like', 'comment', 'follow']) {
      const f = pageFixture(core, task)
      const events = await f.run()
      assert.deepEqual(f.state.clicks, [task])
      assert.equal(events.length, 1)
      const event = events[0]
      assert.equal(event.task, core.PLATFORM + '-' + task)
      assert.equal(event.accountHandle, f.account)
      assert.equal(event.result, 'success')
      assert.equal(event.targetId, task === 'follow' ? 'author' : core.PLATFORM === 'zhihu' ? 'question:123' : 'article:123')
      assert.equal(event.id, f.storage[core.STATE_KEY][task].history.recent[0])
      assert.equal(f.storage[core.STATE_KEY][task].daily.count, 1)
      assert.equal(f.storage[core.SCHEDULER_KEY].running, false)
    }
  })

  test(core.PLATFORM + ' 预占后切号或出现风险会中止，编辑器消失不能作成功回执', async () => {
    for (const mode of ['switch', 'risk', 'unconfirmed']) {
      const f = pageFixture(core, 'comment', mode)
      const events = await f.run()
      assert.deepEqual(f.state.clicks, mode === 'unconfirmed' ? ['comment'] : [])
      assert.equal(events.length, 1)
      assert.equal(events[0].accountHandle, f.account)
      assert.equal(events[0].result, mode === 'risk' ? 'limited' : 'failed')
      const item = f.storage[core.STATE_KEY].comment
      assert.equal(item.daily.count, 0)
      assert.equal(item.needsReview, mode === 'unconfirmed')
    }
  })
}
