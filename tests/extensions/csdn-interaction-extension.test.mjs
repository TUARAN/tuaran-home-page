import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'

import { COMMUNITY_ACTION_PLATFORMS, normalizeCommunityActionReport } from '../../lib/community/communityActions.js'

const require = createRequire(import.meta.url)
const core = require('../../tools/x-reply-clipboard-extension/csdn/core.js')
const receipt = require('../../tools/x-reply-clipboard-extension/csdn/receipt.js')
const extensionDir = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)

test('CSDN extracts only verified article rows and expands the account template', () => {
  const username = 'aifs2025'
  const owner = core.blogUrl(username)
  const link = id => owner + '/article/details/' + id
  const row = (id, href = link(id)) => `<div class="article-item-box csdn-tracking-statistics" data-articleid="${id}">
    <h4 class=""><a href="${href}?spm=a">标题</a></h4></div>`
  const html = row(9) + '<div class="article-list">' + row(1, link(1).replace(username, 'other')) +
    row(2, link(3)) + row(4) + row(4) + row(5) + row(6) + '</div></main>' + row(7)
  const articles = core.articleList(html, username)
  assert.deepEqual(articles, [link(4), link(5), link(6)])
  const settings = { ...core.defaultSettings(), username }
  assert.doesNotMatch(settings.content, /https:/)
  assert.throws(() => core.blogUrl('../another'), /用户名/)
  assert.throws(() => core.fanBroadcastPayload(settings, []), /不足/)
  assert.throws(() => core.fanBroadcastPayload(settings, [link(4)]), /不足/)
  assert.throws(() => core.fanBroadcastPayload({ ...settings, username: 'other' }, articles), /作者/)
  assert.throws(() => core.fanBroadcastPayload({ ...settings, content: 'x'.repeat(245) + core.ARTICLE_SLOT }, articles), /300/)
  assert.deepEqual(core.fanBroadcastPayload(settings, articles), {
    username, taskType: 0, channel: 0, type: 0,
    content: settings.content.replace(core.ARTICLE_SLOT, '1. ' + link(4) + '\n2. ' + link(5))
  })
  assert.equal(core.fanBroadcastPayload({ username, content: '近况' }).content, '近况')
})

test('CSDN extracts owner articles from current blog-list-box profile layout', () => {
  const username = 'aifs2025'
  const owner = core.blogUrl(username)
  const card = (id, author = username) => `<article class="blog-list-box" data-v-1ffb1322="">
    <a data-v-1ffb1322="" href="https://blog.csdn.net/${author}/article/details/${id}" target="_blank">
      <h4>标题 ${id}</h4>
      <p class="blog-list-content">摘要</p>
    </a></article>`
  const html = `<main><div class="blog-list-box-top"></div>${card(173042823)}${card(173042824, 'other')}${card(173042825)}${card(173042823)}</main>`
  assert.deepEqual(core.articleList(html, username), [
    owner + '/article/details/173042823',
    owner + '/article/details/173042825'
  ])
})

test('CSDN migrates the exact old sample, pauses it and blocks stale custom links', () => {
  const url = 'https://blog.csdn.net/2503_91389547/article/details/'
  const old = core.DEFAULT_CONTENT.replace(core.ARTICLE_SLOT, '1. ' + url + '171943252\n2. ' + url + '171943296')
  const settings = core.normalizeSettings({ username: 'aifs2025', enabled: { broadcast: true }, content: old })
  assert.equal(settings.content, core.DEFAULT_CONTENT)
  assert.equal(settings.broadcastNeedsPreparation, true)
  assert.equal(core.shouldRun('broadcast', settings, {}), false)
  const custom = { ...settings, content: '自定义 ' + old }
  assert.equal(core.normalizeSettings(custom).content, custom.content)
  assert.throws(() => core.fanBroadcastPayload(custom, []), /列表外/)
})

test('CSDN settings and state normalize safely', () => {
  const settings = core.normalizeSettings({
    enabled: { broadcast: true },
    audience: 'active',
    username: ' @writer ',
    content: '第一行\r\n第二行'
  })
  assert.equal(settings.enabled.broadcast, true)
  assert.equal(settings.audience, 'active')
  assert.equal(settings.username, 'writer')
  assert.equal(settings.content, '第一行\n第二行')
  assert.equal(core.normalizeSettings({ audience: 'unknown' }).audience, 'all')
  assert.equal(core.normalizeContent('x'.repeat(400)).length, 300)
  assert.equal(core.normalizeState({ broadcast: { nextAt: '12', total: -3 } }).broadcast.total, 0)
  const task = core.TASKS[0]
  const only = (id) => Object.fromEntries(core.TASKS.map((item) => [item.id, item.id === id]))
  assert.equal(core.nextDueTask({ settings: { username: 'writer', enabled: only(task.id) }, state: {}, now: 100 }), task.id)
  assert.equal(core.nextDueTask({ settings: { enabled: Object.fromEntries(core.TASKS.map((item) => [item.id, false])) }, state: {}, now: 100 }), '')
  assert.equal(core.nextDueTask({ settings: { username: 'writer', enabled: only(task.id) }, state: { broadcast: { nextAt: 200 } }, now: 100 }), core.ARTICLE_LIKE_TASK)
})

test('CSDN audience helpers map official response fields', () => {
  assert.equal(core.audienceById('paid').taskType, 2)
  assert.equal(core.fansForAudience({ allFansCount: 12, activeFansCount: 3 }, 'all'), 12)
  assert.equal(core.fansForAudience({ subscribeColumnFansCount: 4 }, 'paid'), 4)
  assert.equal(core.remainingForAudience({ allFansRemain: 1, activeFansRemain: 0 }, 'active'), 0)
  assert.equal(core.remainingForAudience({}, 'all'), null)
  assert.equal(core.totalRemaining({ allFansRemain: 1, activeFansRemain: 2 }), 3)
  assert.throws(() => core.fanBroadcastPayload({ username: '', content: 'hi' }), /用户名/)
  assert.throws(() => core.fanBroadcastPayload({ username: 'writer', content: '  ' }), /文案/)
})

test('CSDN receipt accepts only fan-broadcast events and shares the X secret key', async () => {
  assert.equal(receipt.PLATFORM, 'csdn')
  assert.equal(receipt.normalizeEvent({ id: 'event-csdn-0001', task: 'fan-broadcast', result: 'success', targetId: 'all', accountHandle: '@writer', errorCode: 'QUOTA' }).accountHandle, 'writer')
  assert.equal(receipt.normalizeEvent({ task: 'note-post', result: 'success' }), null)
  assert.equal(receipt.normalizeEvent({ task: 'fan-broadcast', result: 'unknown' }), null)
  const previous = globalThis.chrome
  const storage = { xrcCommunityReport: { secret: 'shared-secret' }, csdniaCommunityReport: { deviceId: 'device-csdn-0001', accountHandle: '', queue: [] } }
  globalThis.chrome = { storage: { local: { async get(key) { return { [key]: storage[key] } }, async set(value) { Object.assign(storage, value) } } } }
  try {
    const read = await receipt.readSecret()
    assert.equal(read, 'shared-secret')
  } finally {
    globalThis.chrome = previous
  }
})

test('CSDN is accepted by the community action report endpoint', () => {
  assert.ok(COMMUNITY_ACTION_PLATFORMS.includes('csdn'))
  const now = Date.parse('2026-12-21T03:00:00.000Z')
  const report = normalizeCommunityActionReport({
    deviceId: 'device-csdn-0001',
    platform: 'csdn',
    extensionVersion: '5.31.0',
    accountHandle: '2503_91389547',
    events: [{ id: 'event-csdn-0001', task: 'fan-broadcast', result: 'success', targetId: 'all', occurredAt: now }]
  }, now)
  assert.equal(report.ok, true)
  assert.equal(report.platform, 'csdn')
  assert.equal(report.events.length, 1)
  assert.equal(report.events[0].task, 'fan-broadcast')
  assert.equal(report.events[0].targetId, 'all')
})

test('CSDN background waits for an already-open CSDN tab and never creates one', async () => {
  const backgroundSource = await readFile(new URL('csdn/background.js', extensionDir), 'utf8')
  assert.match(backgroundSource, /function openCsdnTabs\(\)/)
  assert.match(backgroundSource, /未打开 CSDN 页面，打开后自动运行/)
  assert.match(backgroundSource, /请先打开 CSDN 页面/)
  assert.match(backgroundSource, /isCsdnTab/)
  assert.doesNotMatch(backgroundSource, /chrome\.tabs\.create/)
})

test('CSDN extension panel is wired with three views, quota and settings', async () => {
  const content = await readFile(new URL('csdn/content.js', extensionDir), 'utf8')
  const css = await readFile(new URL('csdn/content.css', extensionDir), 'utf8')
  assert.match(content, /XrcPanelShell\.navigation\("csdnia"/)
  assert.match(content, /PlatformBoard\.taskCards\(ui.taskCards/)
  assert.match(content, /csdnia-board-summary/)
  assert.match(content, /csdnia-schedule-set/)
  assert.match(content, /csdnia-review-task/)
  assert.match(content, /csdnia-task-run-now|csdnia-task-resume/)
  assert.match(content, /v1\/task\/create/)
  assert.match(content, /v1\/task\/fans\/counts/)
  assert.match(content, /v1\/task\/reminds/)
  assert.match(content, /csdnia-run-task/)
  assert.match(content, /task\/reminds/)
  assert.match(css, /\.csdnia-bottom-nav[\s\S]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/)
  assert.match(css, /\.csdnia-board-summary[\s\S]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/)
})
