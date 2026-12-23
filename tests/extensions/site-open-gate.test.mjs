import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const background = require('../../tools/x-reply-clipboard-extension/background.js')
const extensionDir = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)

test('X 排班在未打开 X 页面时等待，不创建新页签或窗口', async () => {
  const previousChrome = globalThis.chrome
  const calls = []
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: '', workTabId: 0, startedAt: 0,
      accountHandle: 'tester', replyRiskVersion: 2,
      priorityOrderVersion: background.PRIORITY_ORDER_VERSION,
      priorityScoreVersion: background.PRIORITY_SCORE_VERSION,
      followBackNightVersion: 1, sharedFollowCadenceVersion: 1,
      likeDetectionVersion: 2, followSessionVersion: 1,
      queue: background.scheduleQueue({}),
      rules: { ...background.defaultTaskRules(), notifications: { enabled: true } },
      items: {},
    },
    xrcPluginRuntime: { tasks: {}, flow: { phase: 'running' } },
  }
  globalThis.chrome = {
    storage: {
      local: {
        async get(key) { return { [key]: local[key] } },
        async set(value) { Object.assign(local, value) },
      },
      session: { async get() { return {} }, async set() {} },
    },
    tabs: {
      async query() { return [] },
      async create() { calls.push('tab'); throw new Error('不该自动打开页签') },
      async get() { throw new Error('没有页签') },
      async update() { calls.push('update') },
      async sendMessage() { calls.push('message') },
    },
    windows: {
      async create() { calls.push('window'); throw new Error('不该自动打开窗口') },
      async update() {},
    },
    alarms: { async create() {}, async clear() {} },
  }
  try {
    const plan = await background.runTaskSchedule()
    assert.deepEqual(calls, [])
    assert.equal(plan.current, '')
    assert.equal(local.xrcTaskSchedule.current, '')
    assert.equal(local.xrcTaskSchedule.items.notifications.reason, '未打开 X 页面，打开后自动运行')
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('掘金与小红书后台只在已有站点页签时运行，不再自动开页', async () => {
  const juejin = await readFile(new URL('juejin/background.js', extensionDir), 'utf8')
  const xhs = await readFile(new URL('xhs/background.js', extensionDir), 'utf8')
  const csdn = await readFile(new URL('csdn/background.js', extensionDir), 'utf8')
  assert.doesNotMatch(await readFile(new URL('platformScheduler.js', extensionDir), 'utf8'), /chrome\.tabs\.create/)
  assert.match(juejin, /function openJuejinTabs\(\)/)
  assert.match(juejin, /未打开掘金页面，打开后自动运行/)
  assert.match(juejin, /请先打开掘金页面/)
  assert.doesNotMatch(juejin, /chrome\.tabs\.create/)
  assert.match(xhs, /function openXhsTabs\(\)/)
  assert.match(xhs, /未打开小红书页面，打开后自动运行/)
  assert.match(xhs, /请先打开小红书页面/)
  assert.doesNotMatch(xhs, /chrome\.tabs\.create/)
  assert.match(csdn, /function openCsdnTabs\(\)/)
  assert.match(csdn, /未打开 CSDN 页面，打开后自动运行/)
  assert.match(csdn, /请先打开 CSDN 页面/)
  assert.doesNotMatch(csdn, /chrome\.tabs\.create/)
})
