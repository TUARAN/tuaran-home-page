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
    runtime: { onMessage: { addListener(fn) { listeners.push(fn) } }, getManifest: () => ({ version: '5.53.3' }) }
  }
  const ctx = vm.createContext({
    chrome: ctxChrome, URL, AbortSignal, console, setTimeout: () => {}, clearTimeout: () => {}, structuredClone,
    xrcChatCompletion: chat || undefined,
    crypto: globalThis.crypto
  })
  vm.runInContext(read('platformBoard.js'), ctx)
  vm.runInContext(read('actionTaxonomy.js') + read('platformReceipt.js') + read('feedPlatform.js'), ctx)
  const platform = core.PLATFORM
  vm.runInContext(read(`${platform}/core.js`), ctx)
  vm.runInContext(read(`${platform}/receipt.js`), ctx)
  vm.runInContext(read('platformScheduler.js') + read(`${platform}/background.js`), ctx)
  return { ctx, storage, tabs, updates, sent, listeners, onUpdated }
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
    assert.equal(core.normalizeSettings({ enabled: { like: false } }).enabled.like, false)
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

test('知乎背景任务复用页签、切到信息流、预留并完成收到计数', async () => {
  const f = backgroundFixture(zhihuCore, {
    tabs: [{ id: 3, url: 'https://www.zhihu.com/people/someone' }],
    settings: { username: 'writer', enabled: { like: true, comment: true, follow: true } }
  })
  const kicked = await f.ctx.kickZhihuScheduler({ prefer: 'like', adoptTabId: 3 })
  assert.equal(kicked.ok, true)
  assert.equal(kicked.task, 'like')
  assert.equal(JSON.stringify(f.updates), JSON.stringify([[3, { url: 'https://www.zhihu.com/', active: false }]]))
  assert.equal(f.storage.zhiaScheduler.activeTask, 'like')
  assert.match(read('platformScheduler.js'), /chrome\.tabs\.update\(tabId, \{ url/)
  assert.doesNotMatch(read('zhihu/background.js'), /chrome\.tabs\.create/)
  const noTabs = backgroundFixture(zhihuCore, { tabs: [], settings: { username: 'writer' } })
  const waiting = await noTabs.ctx.kickZhihuScheduler({ prefer: 'comment' })
  assert.equal(waiting.waiting, 'site-closed')
  await assert.rejects(noTabs.ctx.runZhihuTaskNow('comment'), /请先打开知乎页面/)

  await f.ctx.updateZhihuTaskActivity({ task: 'like', running: true })
  await assert.rejects(f.ctx.reserveZhihuFeed({ task: 'like', account: 'other', targetId: 'question:1' }), /账号不一致/)
  await assert.rejects(f.ctx.reserveZhihuFeed({ task: 'like', account: 'writer', targetId: '  ' }), /目标内容无效/)
  const reserved = await f.ctx.reserveZhihuFeed({ task: 'like', account: 'writer', targetId: 'question:1' })
  assert.equal(reserved.ok, true)
  assert.equal(f.storage.zhiaState.like.needsReview, true)
  assert.equal(f.storage.zhiaState.like.pending.targetId, 'question:1')
  assert.equal(f.storage.zhiaState.feedSeen.writer.like[0], 'question:1')
  // 冷却时间从预留时刻开始，异步写入完成时可能已跨过毫秒边界。
  const { pending, nextAt } = f.storage.zhiaState.like
  assert.ok(Number.isFinite(pending.at) && pending.at > 0)
  assert.ok(nextAt >= pending.at + 10 * 60000)
  await assert.rejects(f.ctx.reserveZhihuFeed({ task: 'like', account: 'writer', targetId: 'question:2' }), /待核对/)
  const completed = await f.ctx.completeZhihuTaskCycle({
    task: 'like', username: 'writer', targetId: 'question:1', result: 'success', eventId: 'zhihu-like-0001', occurredAt: Date.now()
  })
  assert.equal(completed.ok, true)
  assert.equal(f.storage.zhiaState.like.needsReview, false)
  assert.equal(f.storage.zhiaState.like.daily.count, 1)
  assert.equal(f.storage.zhiaState.like.total, 1)
  assert.equal(f.storage.zhiaState.like.pending, undefined)
  assert.equal(f.storage.zhiaState.like.history.days[zhihuCore.dayKey()].success, 1)
  const duplicate = await f.ctx.completeZhihuTaskCycle({
    task: 'like', username: 'writer', targetId: 'question:1', result: 'success', eventId: 'zhihu-like-0001', occurredAt: Date.now()
  })
  assert.equal(duplicate.ok, true)
  assert.equal(f.storage.zhiaState.like.daily.count, 1)
  assert.equal(f.storage.zhiaSettings.username, 'writer')
})

test('今日头条预留、失败重试与每日上限生效', async () => {
  const core = toutiaoCore
  const account = 'tt-writer'
  const f = backgroundFixture(core, {
    tabs: [{ id: 5, url: 'https://www.toutiao.com/' }],
    settings: { username: account, enabled: { like: true, comment: true, follow: true } },
    state: { like: { daily: { day: core.dayKey(), count: 9 } } }
  })
  await f.ctx.updateToutiaoTaskActivity({ task: 'like', running: true })
  await f.ctx.reserveToutiaoFeed({ task: 'like', account, targetId: 'article:123' })
  const completed = await f.ctx.completeToutiaoTaskCycle({
    task: 'like', username: account, targetId: 'article:123', result: 'success', eventId: 'toutiao-like-0001', occurredAt: Date.now()
  })
  assert.equal(completed.ok, true)
  assert.equal(f.storage.tiaState.like.daily.count, 10)
  await assert.rejects(f.ctx.runToutiaoTaskNow('like'), /今日已达上限/)

  await f.ctx.updateToutiaoTaskActivity({ task: 'comment', running: true })
  await f.ctx.reserveToutiaoFeed({ task: 'comment', account, targetId: 'article:456' })
  const failed = await f.ctx.completeToutiaoTaskCycle({
    task: 'comment', username: account, targetId: 'article:456', result: 'failed', error: '未提交：测试',
    errorCode: 'auth', nextAt: Date.now() + 1000, eventId: 'toutiao-comment-0001'
  })
  assert.equal(failed.ok, true)
  assert.equal(f.storage.tiaState.comment.daily.count, 0)
  assert.equal(f.storage.tiaState.comment.needsReview, false)
  assert.ok(f.storage.tiaState.comment.nextAt > Date.now())

  await f.ctx.updateToutiaoTaskActivity({ task: 'follow', running: true })
  await assert.rejects(f.ctx.reserveToutiaoFeed({ task: 'follow', account, targetId: account }), /不能关注自己/)
  const follow = await f.ctx.reserveToutiaoFeed({ task: 'follow', account, targetId: 'author-1' })
  assert.equal(follow.ok, true)
  await f.ctx.completeToutiaoTaskCycle({ task: 'follow', username: account, targetId: 'author-1', result: 'success', eventId: 'toutiao-follow-0001' })
  assert.equal(f.storage.tiaState.follow.daily.count, 1)
  assert.equal(f.storage.tiaState.follow.total, 1)
})

test('评论生成走当前平台模型并拒绝空泛或原文复述', async () => {
  let calls = 0
  const f = backgroundFixture(toutiaoCore, {
    chat: async () => {
      calls++
      return { content: JSON.stringify(calls === 1 ? { comment: '这个排查顺序很实用，先看日志再改配置能少走弯路。' } : { approve: true }) }
    }
  })
  const result = await f.ctx.generateToutiaoComment({
    title: '一次线上故障排查记录', text: '先看网关日志，再逐步缩小到配置变更，最后回滚。', account: 'writer', displayName: '测试'
  })
  assert.equal(result.ok, true)
  assert.match(result.comment, /排查顺序/)
  assert.equal(calls, 2)
  const bad = backgroundFixture(toutiaoCore, {
    chat: async () => ({ content: JSON.stringify({ comment: '写得太好了，支持一下！' }) })
  })
  await assert.rejects(bad.ctx.generateToutiaoComment({ title: '标题', text: '一段足够长的正文内容用于测试' }), /没有合适的评论|空泛|具体回应/)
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
