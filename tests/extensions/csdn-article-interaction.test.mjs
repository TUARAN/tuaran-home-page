import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'

const require = createRequire(import.meta.url)
const root = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)
const read = file => readFileSync(new URL(file, root), 'utf8')
const core = require('../../tools/x-reply-clipboard-extension/csdn/core.js')
const receipt = require('../../tools/x-reply-clipboard-extension/csdn/receipt.js')
const platformBoard = require('../../tools/x-reply-clipboard-extension/platformBoard.js')

function backgroundFixture({ tabs = [{ id: 1, url: 'https://blog.csdn.net/' }], settings = {}, state = {}, scheduler = {} } = {}) {
  const storage = { csdniaSettings: structuredClone(settings), csdniaState: structuredClone(state), csdniaScheduler: structuredClone(scheduler) }
  const updates = []
  const sent = []
  const listeners = []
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
      async sendMessage(id, message) { sent.push([id, message]); return { ok: true } },
      onRemoved: { addListener() {} },
      onUpdated: { addListener(fn) { onUpdated = fn } }
    },
    alarms: { create() {}, onAlarm: { addListener() {} } },
    runtime: { onMessage: { addListener(fn) { listeners.push(fn) } }, getManifest: () => ({ version: '5.46.0' }) }
  }
  const ctx = vm.createContext({ chrome: ctxChrome, URL, AbortSignal, console, setTimeout: () => {}, clearTimeout: () => {}, structuredClone })
  vm.runInContext(read('platformBoard.js'), ctx)
  vm.runInContext(read('actionTaxonomy.js') + read('csdn/core.js'), ctx)
  vm.runInContext(read('platformScheduler.js') + read('csdn/background.js'), ctx)
  return { ctx, storage, tabs, updates, sent, onUpdated }
}

test('CSDN 首页互动均可参与排班，点赞评论 50 次、关注 5 人上限', () => {
  const tasks = core.TASKS
  assert.deepEqual(tasks.map((task) => task.label), ['群发粉丝私信', '点赞文章', '评论文章', '关注博主'])
  assert.deepEqual(core.FEED_TASKS.map((task) => task.receipt), ['article-like', 'article-comment', 'follow-blogger'])
  const defaults = core.defaultSettings()
  for (const task of tasks) assert.equal(defaults.enabled[task.id], true)
  assert.equal(defaults.pace[core.ARTICLE_LIKE_TASK], 'medium')
  assert.equal(defaults.pace[core.ARTICLE_COMMENT_TASK], 'medium')
  const migrated = core.normalizeSettings({ enabled: { broadcast: false }, username: 'writer', broadcastNeedsPreparation: true })
  assert.equal(migrated.enabled[core.ARTICLE_LIKE_TASK], true)
  assert.equal(migrated.enabled[core.ARTICLE_COMMENT_TASK], true)
  assert.equal(core.normalizeSettings({ enabled: { [core.ARTICLE_LIKE_TASK]: false } }).enabled[core.ARTICLE_LIKE_TASK], true)
  assert.equal(core.normalizeSettings({ pace: { [core.ARTICLE_LIKE_TASK]: 'turbo' } }).pace[core.ARTICLE_LIKE_TASK], 'turbo')
  assert.equal(core.normalizeSettings({ pace: { [core.ARTICLE_LIKE_TASK]: 'fast' } }).pace[core.ARTICLE_COMMENT_TASK], 'medium')
  assert.equal(core.dailyLimit(core.ARTICLE_LIKE_TASK), 50)
  assert.equal(core.dailyLimit(core.ARTICLE_COMMENT_TASK), 50)
  assert.equal(core.dailyLimit(core.FOLLOW_TASK), 5)
  assert.equal(core.dailyLimit(core.TASK_ID), Infinity)
  const now = Date.parse('2026-12-23T15:59:00Z')
  assert.equal(core.dayKey(now), '2026-12-23')
  assert.equal(core.dayKey(now + 60000), '2026-12-24')
  const state = core.normalizeState({ [core.ARTICLE_LIKE_TASK]: { daily: { day: '2026-12-23', count: 49 } }, [core.FOLLOW_TASK]: { daily: { day: '2026-12-23', count: 4 } } })
  const nowFollow = Date.parse('2026-12-23T04:00:00Z')
  assert.equal(core.nextFeedAt(migrated, core.FOLLOW_TASK, nowFollow, () => 0), nowFollow + 30 * 60000)
  assert.equal(core.shouldRun(core.FOLLOW_TASK, migrated, state, nowFollow), true)
  state[core.FOLLOW_TASK].daily.count = 5
  assert.equal(core.shouldRun(core.FOLLOW_TASK, migrated, state, nowFollow), false)
  assert.equal(core.dailyCount(core.ARTICLE_LIKE_TASK, state, now), 49)
  assert.equal(core.shouldRun(core.ARTICLE_LIKE_TASK, migrated, state, now), true)
  state[core.ARTICLE_LIKE_TASK].daily.count = 50
  assert.equal(core.shouldRun(core.ARTICLE_LIKE_TASK, migrated, state, now), false)
  assert.equal(core.nextDueTask({ settings: migrated, state, now, prefer: core.ARTICLE_LIKE_TASK }), core.ARTICLE_COMMENT_TASK)
  assert.equal(core.shouldRun(core.ARTICLE_LIKE_TASK, migrated, state, now + 60000), true)
  for (const pace of ['slow', 'medium', 'fast', 'turbo']) {
    const min = core.PROFILES[pace][0] * 60000
    const max = core.PROFILES[pace][1] * 60000
    for (const random of [0, 0.999999]) {
      const ms = core.intervalMs(pace, () => random)
      assert.ok(ms >= min && ms <= max)
    }
  }
  assert.equal(core.intervalMs('unknown', () => 0), 25 * 60000)
})

test('CSDN 文章互动回执接受新任务并保留白名单', async () => {
  for (const task of ['article-like', 'article-comment', 'follow-blogger']) {
    assert.equal(receipt.normalizeEvent({ id: 'event-csdn-0004', task, result: 'success', targetId: '123', accountHandle: '@writer' }).task, task)
  }
  assert.equal(receipt.normalizeEvent({ id: 'event-csdn-0005', task: 'note-post', result: 'success' }), null)
  const { COMMUNITY_ACTION_TASKS, COMMUNITY_ACTION_PLATFORMS, normalizeCommunityActionReport } = await import('../../lib/community/communityActions.js')
  assert.deepEqual(COMMUNITY_ACTION_TASKS.filter((item) => item.platform === 'csdn').map((item) => item.task), ['fan-broadcast', 'article-like', 'article-comment', 'follow-blogger'])
  assert.ok(COMMUNITY_ACTION_PLATFORMS.includes('csdn'))
  const now = Date.parse('2026-12-23T03:00:00.000Z')
  const report = normalizeCommunityActionReport({
    deviceId: 'device-csdn-0001', platform: 'csdn', extensionVersion: '5.46.0', accountHandle: 'writer',
    events: ['article-like', 'article-comment', 'follow-blogger'].map((task, index) => ({ id: 'event-csdn-000' + index, task, result: 'success', targetId: '123', occurredAt: now }))
  }, now)
  assert.equal(report.ok, true)
  assert.deepEqual(report.events.map((event) => event.task), ['article-like', 'article-comment', 'follow-blogger'])
})

test('CSDN 文章任务复用已打开页签并切到首页，不新建标签页', async () => {
  const f = backgroundFixture({
    tabs: [{ id: 1, url: 'https://mp.csdn.net/mp_blog/manage/article' }],
    settings: { username: 'writer', enabled: { broadcast: false, 'article-like': true, 'article-comment': true } }
  })
  const result = await f.ctx.kickCsdnScheduler({ prefer: core.ARTICLE_LIKE_TASK, adoptTabId: 1 })
  assert.equal(result.ok, true)
  assert.equal(result.task, core.ARTICLE_LIKE_TASK)
  assert.equal(JSON.stringify(f.updates), JSON.stringify([[1, { url: 'https://blog.csdn.net/', active: false }]]))
  assert.equal(f.storage.csdniaScheduler.activeTask, core.ARTICLE_LIKE_TASK)
  assert.equal(f.storage.csdniaScheduler.tabId, 1)
  assert.match(read('platformScheduler.js'), /chrome\.tabs\.update\(tabId, \{ url/)
  for (const file of ['platformScheduler.js', 'csdn/background.js']) assert.doesNotMatch(read(file), /chrome\.tabs\.create/)
  const noTabs = backgroundFixture({ tabs: [], settings: { username: 'writer' } })
  const waiting = await noTabs.ctx.kickCsdnScheduler({ prefer: core.ARTICLE_COMMENT_TASK })
  assert.equal(waiting.waiting, 'site-closed')
  await assert.rejects(noTabs.ctx.runCsdnTaskNow(core.ARTICLE_COMMENT_TASK), /请先打开 CSDN 页面/)
})

test('CSDN 点赞与评论任务预留提交、原子完成和每日上限计数', async () => {
  const account = 'writer'
  const f = backgroundFixture({
    settings: { username: account, enabled: { broadcast: false, 'article-like': true, 'article-comment': true }, pace: { 'article-like': 'fast', 'article-comment': 'medium' } },
    state: { 'article-like': { daily: { day: core.dayKey(), count: 49 } } }
  })
  await f.ctx.updateCsdnTaskActivity({ task: core.ARTICLE_LIKE_TASK, running: true })
  await assert.rejects(f.ctx.reserveCsdnFeed({ task: core.ARTICLE_LIKE_TASK, account: 'other', targetId: '123' }), /账号不一致/)
  await assert.rejects(f.ctx.reserveCsdnFeed({ task: core.ARTICLE_LIKE_TASK, account, targetId: 'abc' }), /目标文章无效/)
  const reserved = await f.ctx.reserveCsdnFeed({ task: core.ARTICLE_LIKE_TASK, account, targetId: '123' })
  assert.equal(reserved.ok, true)
  assert.equal(f.storage.csdniaState['article-like'].needsReview, true)
  assert.equal(f.storage.csdniaState['article-like'].pending.targetId, '123')
  assert.equal(f.storage.csdniaState.feedSeen[account]['article-like'][0], '123')
  const reservedAt = f.storage.csdniaState['article-like'].nextAt
  const reservedDelay = reservedAt - f.storage.csdniaState['article-like'].pending.at
  assert.ok(reservedDelay >= 12 * 60000 && reservedDelay <= 18 * 60000)
  await assert.rejects(f.ctx.reserveCsdnFeed({ task: core.ARTICLE_LIKE_TASK, account, targetId: '124' }), /待核对/)
  const completed = await f.ctx.completeCsdnTaskCycle({
    task: core.ARTICLE_LIKE_TASK, username: account, targetId: '123', result: 'success', eventId: 'like-event-0001', occurredAt: Date.now()
  })
  assert.equal(completed.ok, true)
  assert.equal(f.storage.csdniaState['article-like'].needsReview, false)
  assert.equal(f.storage.csdniaState['article-like'].daily.count, 50)
  assert.equal(f.storage.csdniaState['article-like'].total, 1)
  assert.equal(f.storage.csdniaSettings.enabled['article-like'], true)
  assert.equal(f.storage.csdniaState['article-like'].pending, undefined)
  assert.equal(f.storage.csdniaState['article-like'].history.days[core.dayKey()].success, 1)
  // Duplicate completion is idempotent.
  const duplicate = await f.ctx.completeCsdnTaskCycle({
    task: core.ARTICLE_LIKE_TASK, username: account, targetId: '123', result: 'success', eventId: 'like-event-0001', occurredAt: Date.now()
  })
  assert.equal(duplicate.ok, true)
  assert.equal(f.storage.csdniaState['article-like'].daily.count, 50)
  await assert.rejects(f.ctx.runCsdnTaskNow(core.ARTICLE_LIKE_TASK), /今日已达上限/)
  assert.equal(core.shouldRun(core.ARTICLE_LIKE_TASK, f.storage.csdniaSettings, f.storage.csdniaState), false)
  // The other feed task is independent and failed reservations do not consume its quota.
  await f.ctx.updateCsdnTaskActivity({ task: core.ARTICLE_COMMENT_TASK, running: true })
  await f.ctx.reserveCsdnFeed({ task: core.ARTICLE_COMMENT_TASK, account, targetId: '456' })
  const failed = await f.ctx.completeCsdnTaskCycle({
    task: core.ARTICLE_COMMENT_TASK, username: account, targetId: '456', result: 'failed', error: '未提交：测试',
    errorCode: 'auth', nextAt: Date.now() + 1000, eventId: 'comment-event-0001'
  })
  assert.equal(failed.ok, true)
  assert.equal(f.storage.csdniaState['article-comment'].daily.count, 0)
  assert.equal(f.storage.csdniaState['article-comment'].needsReview, false)
  assert.ok(f.storage.csdniaState['article-comment'].nextAt > Date.now())
  assert.equal(f.storage.csdniaState['article-comment'].history.days[core.dayKey()].failed, 1)
})

test('CSDN 关注任务校验博主、30 分钟一次、每日 5 人上限与核对回执', async () => {
  const f = backgroundFixture({
    settings: { username: 'writer', enabled: { broadcast: false, 'article-like': false, 'article-comment': false, follow: true } },
    state: { follow: { daily: { day: core.dayKey(), count: 4 } } }
  })
  await f.ctx.updateCsdnTaskActivity({ task: core.FOLLOW_TASK, running: true })
  await assert.rejects(f.ctx.reserveCsdnFeed({ task: core.FOLLOW_TASK, account: 'other', targetId: 'other' }), /账号不一致/)
  await assert.rejects(f.ctx.reserveCsdnFeed({ task: core.FOLLOW_TASK, account: 'writer', targetId: 'writer' }), /不能关注自己/)
  await assert.rejects(f.ctx.reserveCsdnFeed({ task: core.FOLLOW_TASK, account: 'writer', targetId: 'bad name' }), /目标博主无效/)
  const reserved = await f.ctx.reserveCsdnFeed({ task: core.FOLLOW_TASK, account: 'writer', targetId: 'other' })
  assert.equal(reserved.ok, true)
  assert.equal(f.storage.csdniaState.follow.needsReview, true)
  assert.equal(f.storage.csdniaState.follow.pending.targetId, 'other')
  assert.equal(f.storage.csdniaState.feedSeen.writer.follow[0], 'other')
  const nextAt = f.storage.csdniaState.follow.nextAt
  assert.ok(nextAt >= Date.now() + 29 * 60000 && nextAt <= Date.now() + 31 * 60000)
  await assert.rejects(f.ctx.reserveCsdnFeed({ task: core.FOLLOW_TASK, account: 'writer', targetId: 'another' }), /待核对/)
  const completed = await f.ctx.completeCsdnTaskCycle({
    task: core.FOLLOW_TASK, username: 'writer', targetId: 'other', result: 'success', eventId: 'follow-event-0001', occurredAt: Date.now()
  })
  assert.equal(completed.ok, true)
  assert.equal(f.storage.csdniaState.follow.daily.count, 5)
  assert.equal(f.storage.csdniaState.follow.needsReview, false)
  assert.equal(f.storage.csdniaState.follow.total, 1)
  assert.equal(f.storage.csdniaState.follow.history.days[core.dayKey()].success, 1)
  assert.equal(f.storage.csdniaState.follow.pending, undefined)
  await assert.rejects(f.ctx.runCsdnTaskNow(core.FOLLOW_TASK), /今日已达上限/)
})

test('CSDN 关注失败保留预占冷却，人工核对不提前放行，平台限流则延长等待', async () => {
  const task = core.FOLLOW_TASK
  const account = 'writer'
  for (const result of ['failed', 'limited']) {
    const f = backgroundFixture({ settings: { username: account } })
    await f.ctx.updateCsdnTaskActivity({ task, running: true })
    const reserved = await f.ctx.reserveCsdnFeed({ task, account, targetId: 'other' })
    const retryAt = core.retryAt(Date.now(), 'network')
    assert.ok(retryAt < reserved.nextAt)
    await f.ctx.completeCsdnTaskCycle({
      task, username: account, targetId: 'other', result, needsReview: true, nextAt: retryAt,
      eventId: 'follow-failed-0001', occurredAt: Date.now()
    })
    const item = f.storage.csdniaState.follow
    if (result === 'limited') assert.equal(item.nextAt, core.retryAt(item.lastRunAt, 'limited'))
    else assert.equal(item.nextAt, reserved.nextAt)
    assert.equal(item.needsReview, true)
    assert.equal((await f.ctx.reviewCsdnTask(task, account, { reviewKey: core.reviewKey(item) })).ok, true)
    assert.equal(f.storage.csdniaState.follow.nextAt, item.nextAt)
    await assert.rejects(f.ctx.runCsdnTaskNow(task), /冷却/)
  }
})

test('CSDN 切换账号暂停全部排班，恢复不会解除待核对，更换账号不能代为解除', async () => {
  // Load with a captured listener to exercise the background message handler.
  const f2 = backgroundFixture({
    settings: { username: 'writer', enabled: { broadcast: true, 'article-like': true, 'article-comment': true } },
    state: { 'article-like': { needsReview: true, nextAt: 999 } }
  })
  const storage = f2.storage
  let handler
  const ctxChrome = {
    storage: { local: {
      async get(keys = []) { return Object.fromEntries((Array.isArray(keys) ? keys : [keys]).map((key) => [key, structuredClone(storage[key])])) },
      async set(patch) { Object.assign(storage, structuredClone(patch)) }
    } },
    tabs: { onRemoved: { addListener() {} }, onUpdated: { addListener() {} } },
    alarms: { onAlarm: { addListener() {} }, create() {} },
    runtime: { onMessage: { addListener(fn) { handler = fn } }, getManifest: () => ({ version: '5.46.0' }) }
  }
  const ctx = vm.createContext({ chrome: ctxChrome, URL, AbortSignal, console, setTimeout: () => {}, clearTimeout: () => {}, structuredClone })
  vm.runInContext(read('platformBoard.js'), ctx)
  vm.runInContext(read('actionTaxonomy.js') + read('csdn/core.js'), ctx)
  vm.runInContext(read('platformScheduler.js') + read('csdn/background.js'), ctx)
  const reply = await new Promise((resolve) => handler({ type: 'csdnia-pause-previous', previous: 'writer' }, {}, resolve))
  assert.equal(reply.ok, true)
  for (const task of core.TASKS) assert.equal(storage.csdniaSettings.enabled[task.id], false)
  assert.equal(storage.csdniaState['article-like'].needsReview, true)
  await ctx.setCsdnSchedule(true, 'writer')
  assert.equal(storage.csdniaSettings.enabled[core.ARTICLE_LIKE_TASK], true)
  assert.equal(storage.csdniaState['article-like'].needsReview, true)
  await assert.rejects(ctx.reviewCsdnTask(core.ARTICLE_LIKE_TASK, 'other'), /核对/)
  await ctx.reviewCsdnTask(core.ARTICLE_LIKE_TASK, 'writer')
  assert.equal(storage.csdniaState['article-like'].needsReview, false)
  assert.equal(storage.csdniaState['article-like'].nextAt, 999)
  await assert.rejects(ctx.setCsdnSchedule(true, 'other'), /核对/)
})

test('CSDN 评论结合标题摘要生成，拒绝空泛、提问和复述', async () => {
  const f = backgroundFixture()
  let calls = []
  f.ctx.xrcChatCompletion = async ({ messages }) => {
    calls.push(messages)
    const input = JSON.parse(messages[1].content)
    return { content: input.comment ? JSON.stringify({ approve: true }) : JSON.stringify({ comment: '索引和查询条件一起核对，能少走不少弯路。' }) }
  }
  const result = await f.ctx.generateCsdnComment({ title: 'SQL 索引优化实践', text: '文章解释联合索引的最左前缀原则和覆盖索引，并讨论排序与分页。' })
  assert.equal(result.ok, true)
  assert.match(result.comment, /索引/)
  assert.equal(calls.length, 2)
  assert.match(calls[0][0].content, /CSDN/)
  assert.equal(JSON.parse(calls[0][1].content).title, 'SQL 索引优化实践')
  let reviewCalls = 0
  f.ctx.xrcChatCompletion = async ({ messages }) => {
    const input = JSON.parse(messages[1].content)
    if (input.comment) {
      reviewCalls++
      return { content: JSON.stringify({ approve: true }) }
    }
    return { content: JSON.stringify({ comment: '联合索引的顺序要和查询条件对得上。' }) }
  }
  const reviewed = await f.ctx.generateCsdnComment({ title: 'SQL 索引优化实践', text: '文章解释联合索引的最左前缀原则和覆盖索引，并讨论排序与分页。' })
  assert.equal(reviewed.ok, true)
  assert.equal(reviewCalls, 1)
  for (const bad of [
    { comment: '这篇文章写得怎么样？' },
    { comment: '感谢分享！' },
    { comment: '这篇文章解释联合索引的最左前缀原则和覆盖索引。' },
    { comment: 'x'.repeat(41) },
    { content: 'not-json' }
  ]) {
    f.ctx.xrcChatCompletion = async ({ messages }) => {
      const input = JSON.parse(messages[1].content)
      if (input.comment) return { content: JSON.stringify({ approve: true }) }
      return { content: bad.content || JSON.stringify({ comment: bad.comment }) }
    }
    await assert.rejects(f.ctx.generateCsdnComment({ title: 'SQL 索引优化实践', text: '文章解释联合索引的最左前缀原则和覆盖索引，并讨论排序与分页。' }), /本轮跳过|审核|模型/)
  }
})

test('CSDN 内容脚本点赞与评论调用站内接口并处理核对与去重', async () => {
  const reports = []
  const requests = []
  const runtime = []
  const rows = [{
    id: '152077604', author: 'other', title: 'Python 数据科学基础', summary: 'NumPy、Pandas 和 Matplotlib 的入门说明。'
  }]
  const following = new Set()
  let fetchResponse = { ok: true, status: 200, text: async () => JSON.stringify({ code: 200, msg: 'success' }) }
  let generate = { ok: true, comment: '三套库的分工写得很清楚，先打好数据处理的底子更有帮助。' }
  const source = read('csdn/content.js')
    .replace('  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });\n  else start();', '  globalThis.runArticleTask = runArticleTask; globalThis.runBroadcast = runBroadcast;')
  const storage = { csdniaSettings: { username: 'writer', enabled: { broadcast: false, 'article-like': true, 'article-comment': true, follow: true }, pace: { 'article-like': 'medium', 'article-comment': 'medium' } }, csdniaState: {} }
  const articleNode = {
    closest: () => null,
    querySelector(selector) {
      if (selector.includes('article-title')) return { href: `https://blog.csdn.net/other/article/details/${rows[0].id}`, textContent: rows[0].title }
      if (selector.includes('article-desc')) return { textContent: rows[0].summary }
      return null
    }
  }
  const ctx = vm.createContext({
    console, URL, AbortSignal, URLSearchParams,
    crypto: { randomUUID: () => 'csdn-feed-event-0001' },
    document: {
      cookie: 'UserName=writer', readyState: 'complete', addEventListener() {},
      body: { append() {} },
      querySelectorAll(selector) { return selector === '.article-item-box' ? [articleNode] : [] },
      querySelector() { return null; }
    },
    location: { origin: 'https://blog.csdn.net', pathname: '/', href: 'https://blog.csdn.net/', assign(url) { this.href = url; } },
    chrome: {
      runtime: {
        getManifest: () => ({ version: '5.46.0' }),
        onMessage: { addListener() {} },
        sendMessage(message, done) {
          runtime.push(message)
          if (message.type === 'csdnia-task-state') done({ ok: true, settings: core.normalizeSettings(storage.csdniaSettings), state: core.normalizeState(storage.csdniaState), scheduler: {} })
          else if (message.type === 'csdnia-generate-comment') done(generate)
          else if (message.type === 'csdnia-feed-reserve') done({ ok: true, targetId: message.targetId })
          else if (message.type === 'csdnia-task-cycle-complete') done({ ok: true })
          else done({ ok: true })
        }
      },
      storage: { local: { get: async () => structuredClone(storage), set: async (patch) => Object.assign(storage, structuredClone(patch)) }, onChanged: { addListener() {} } }
    },
    fetch: async (url, options) => {
      requests.push({ url, options })
      if (String(url).includes('/community-actions/')) return { ok: true, json: async () => ({ ok: true }) }
      if (String(url).includes('getFollowOffsetList')) return { ok: true, json: async () => ({ code: 200, data: { list: Array.from(following, (username) => ({ username })) } }) }
      if (String(url).includes('/fans/v1/api/follow')) {
        following.add(JSON.parse(options.body).follow)
        return { ok: true, json: async () => ({ code: 200, msg: 'success' }) }
      }
      return fetchResponse
    },
    receipt: { report: (event) => reports.push(event) },
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    PlatformBoard: platformBoard,
    XrcPanelShell: {
      chat: () => ({ thread: { append() {}, scrollTop: 0 }, chips: { append() {} } }),
      navigation: () => ({ querySelectorAll: () => [] }),
      bindFrame() {}, liveMessage() {}, createActivity: null, onReopen() {}
    }
  })
  ctx.CsdnInteractionCore = core
  ctx.CsdnCommunityReceipt = { report: (event) => reports.push(event), heartbeat() {} }
  vm.runInContext(source, ctx)
  ctx.CsdnInteractionCore = core
  // The script has already started; runArticle exposes the functions after replacement.
  assert.equal(typeof ctx.runArticleTask, 'function')
  const like = await ctx.runArticleTask(core.ARTICLE_LIKE_TASK, { manual: true })
  assert.equal(like.ok, true)
  const likeCall = requests.find((item) => item.url.includes('/phoenix/web/v1/article/like'))
  assert.ok(likeCall)
  assert.equal(likeCall.options.method, 'POST')
  assert.equal(likeCall.options.credentials, 'include')
  assert.match(likeCall.options.body, /articleId=152077604/)
  assert.ok(runtime.some((m) => m.type === 'csdnia-task-activity' && m.task === core.ARTICLE_LIKE_TASK && m.running === true))
  assert.ok(runtime.some((m) => m.type === 'csdnia-feed-reserve' && m.targetId === '152077604'))
  assert.ok(runtime.some((m) => m.type === 'csdnia-task-cycle-complete' && m.result === 'success'))
  assert.equal(reports.at(-1).task, 'article-like')
  assert.equal(reports.at(-1).result, 'success')
  const comment = await ctx.runArticleTask(core.ARTICLE_COMMENT_TASK, { manual: true })
  assert.equal(comment.ok, true)
  const commentCall = requests.find((item) => item.url.includes('/phoenix/web/v1/comment/submit'))
  assert.ok(commentCall)
  assert.match(commentCall.options.body, /articleId=152077604/)
  assert.match(commentCall.options.body, /content=/)
  assert.ok(runtime.some((m) => m.type === 'csdnia-generate-comment'))
  assert.equal(reports.at(-1).task, 'article-comment')
  const follow = await ctx.runArticleTask(core.FOLLOW_TASK, { manual: true })
  assert.equal(follow.ok, true)
  const followListCall = requests.find((item) => item.url.includes('getFollowOffsetList'))
  assert.ok(followListCall)
  assert.match(followListCall.url, /username=writer/)
  const followCall = requests.find((item) => item.url.includes('/fans/v1/api/follow'))
  assert.ok(followCall)
  assert.equal(followCall.options.method, 'POST')
  assert.equal(followCall.options.credentials, 'include')
  assert.deepEqual(JSON.parse(followCall.options.body), { username: 'writer', follow: 'other', source: 'ME', fromType: 'pc', detailSourceName: '个人主页' })
  assert.ok(following.has('other'))
  assert.ok(runtime.some((m) => m.type === 'csdnia-task-activity' && m.task === core.FOLLOW_TASK && m.running === true))
  assert.ok(runtime.some((m) => m.type === 'csdnia-feed-reserve' && m.task === core.FOLLOW_TASK && m.targetId === 'other'))
  assert.ok(runtime.some((m) => m.type === 'csdnia-task-cycle-complete' && m.task === core.FOLLOW_TASK && m.result === 'success'))
  assert.equal(reports.at(-1).task, 'follow-blogger')
  assert.equal(reports.at(-1).result, 'success')
  // API error with a definite response is failed without review.
  fetchResponse = { ok: true, status: 200, text: async () => JSON.stringify({ code: 400, msg: '请先登录' }) }
  const failed = await ctx.runArticleTask(core.ARTICLE_LIKE_TASK, { manual: true })
  assert.equal(failed.ok, false)
  assert.ok(runtime.some((m) => m.type === 'csdnia-task-cycle-complete' && m.result === 'failed' && m.needsReview === false))
  // Network error after reservation must wait for review rather than retry immediately.
  fetchResponse = Promise.reject(new Error('offline'))
  const uncertain = await ctx.runArticleTask(core.ARTICLE_LIKE_TASK, { manual: true })
  assert.equal(uncertain.ok, false)
  assert.ok(runtime.some((m) => m.type === 'csdnia-task-cycle-complete' && m.result === 'failed' && m.needsReview === true))
  // Already liked is a skip rather than a failed submission.
  fetchResponse = { ok: true, status: 200, text: async () => JSON.stringify({ code: 400, msg: '您已经点赞过了' }) }
  const skipped = await ctx.runArticleTask(core.ARTICLE_LIKE_TASK, { manual: true })
  assert.equal(skipped.ok, true)
  assert.ok(runtime.some((m) => m.type === 'csdnia-task-cycle-complete' && m.result === 'skipped'))
})
