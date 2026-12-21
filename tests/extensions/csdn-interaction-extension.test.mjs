import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'

import { COMMUNITY_ACTION_PLATFORMS, normalizeCommunityActionReport } from '../../lib/community/communityActions.js'

const require = createRequire(import.meta.url)
const core = require('../../tools/x-reply-clipboard-extension/csdn/core.js')
const receipt = require('../../tools/x-reply-clipboard-extension/csdn/receipt.js')
const extensionDir = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)

test('CSDN defaults preload the reference message and article links', () => {
  const settings = core.defaultSettings()
  assert.equal(settings.username, '2503_91389547')
  assert.equal(settings.audience, 'all')
  assert.equal(settings.enabled.broadcast, false)
  assert.match(settings.content, /新文两篇，欢迎互三/)
  assert.match(settings.content, /171943252/)
  assert.match(settings.content, /171943296/)
  assert.match(settings.content, /私聊发一个"13"/)
  assert.ok(settings.content.length <= core.MAX_CONTENT_LENGTH)
  assert.deepEqual(core.fanBroadcastPayload(settings), {
    username: '2503_91389547',
    taskType: 0,
    channel: 0,
    content: settings.content,
    type: 0
  })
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
  assert.equal(core.nextDueTask({ settings: { enabled: { [task.id]: true } }, state: {}, now: 100 }), task.id)
  assert.equal(core.nextDueTask({ settings: { enabled: { [task.id]: false } }, state: {}, now: 100 }), '')
  assert.equal(core.nextDueTask({ settings: { enabled: { [task.id]: true } }, state: { broadcast: { nextAt: 200 } }, now: 100 }), '')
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
  assert.match(backgroundSource, /async function openCsdnTabs\(\)/)
  assert.match(backgroundSource, /未打开 CSDN 页面，打开后自动运行/)
  assert.match(backgroundSource, /请先打开 CSDN 页面/)
  assert.match(backgroundSource, /isCsdnTab/)
  assert.doesNotMatch(backgroundSource, /chrome\.tabs\.create/)
})

test('CSDN extension panel is wired with three views, quota and settings', async () => {
  const content = await readFile(new URL('csdn/content.js', extensionDir), 'utf8')
  const css = await readFile(new URL('csdn/content.css', extensionDir), 'utf8')
  for (const [label, view] of [['对话', 'chat'], ['看板', 'board'], ['我的', 'mine']]) {
    assert.match(content, new RegExp(`\\["${label}", "${view}"\\]`))
  }
  assert.match(content, /csdnia-bottom-nav/)
  assert.match(content, /csdnia-board-summary/)
  assert.match(content, /csdnia-task-set/)
  assert.match(content, /csdnia-task-run-now|csdnia-task-resume/)
  assert.match(content, /v1\/task\/create/)
  assert.match(content, /v1\/task\/fans\/counts/)
  assert.match(content, /v1\/task\/reminds/)
  assert.match(content, /csdnia-run-task/)
  assert.match(content, /task\/reminds/)
  assert.match(css, /\.csdnia-bottom-nav[\s\S]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/)
  assert.match(css, /\.csdnia-board-summary[\s\S]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/)
})
