import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const background = require('../../tools/x-reply-clipboard-extension/background.js')
const extensionDir = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)

test('执行页启动消息不回应时按超时释放，不永久卡住排班队列', async () => {
  const previousChrome = globalThis.chrome
  globalThis.chrome = { tabs: { sendMessage: () => new Promise(() => {}) } }
  try {
    const startedAt = Date.now()
    await assert.rejects(background.sendTabMessageWithTimeout(7, { type: 'xrc-task-start' }, 30), /执行页消息超时/)
    assert.ok(Date.now() - startedAt < 1000)
  } finally {
    globalThis.chrome = previousChrome
  }
})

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

test('X 执行页探针持续失联时看门狗把任务页送回首页并冷却', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const updates = []
  const createdWindows = []
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'mutual-targetFollow', workTabId: 7, startedAt: now - 120000,
      accountHandle: 'tester', replyRiskVersion: 2,
      priorityOrderVersion: background.PRIORITY_ORDER_VERSION,
      priorityScoreVersion: background.PRIORITY_SCORE_VERSION,
      followBackNightVersion: 1, sharedFollowCadenceVersion: 1,
      likeDetectionVersion: 2, followSessionVersion: 1,
      queue: background.scheduleQueue({}),
      rules: { ...background.defaultTaskRules(), 'mutual-targetFollow': { ...(background.defaultTaskRules()['mutual-targetFollow'] || {}), enabled: true } },
      items: { 'mutual-targetFollow': { resumeAt: 0 } },
    },
    xrcPluginRuntime: { startedAt: now - 120000, tasks: {
      'mutual-targetFollow': { phase: 'running', tabId: 7, updatedAt: now - 120000, progressAt: now - 120000, probeMissedAt: now - 100000 },
    }, flow: { phase: 'running', updatedAt: now } },
  }
  const tab = { id: 7, windowId: 1, url: 'https://x.com/someone/followers', active: true }
  globalThis.chrome = {
    storage: {
      local: {
        async get(key) {
          if (Array.isArray(key)) return Object.fromEntries(key.map((name) => [name, local[name]]))
          return { [key]: local[key] }
        },
        async set(value) { Object.assign(local, value) },
      },
      session: { async get() { return {} }, async set() {} },
    },
    tabs: {
      async query() { return [tab] },
      async create() { throw new Error('不该新建页签') },
      async get(id) { if (Number(id) !== tab.id) throw new Error('没有页签'); return tab },
      async update(id, patch) { updates.push({ id, patch }); Object.assign(tab, patch); return tab },
      async sendMessage() { throw new Error('页面无响应') },
    },
    windows: {
      async create() { createdWindows.push('window'); throw new Error('不该新建窗口') },
      async update() {},
    },
    alarms: { async create() {}, async clear() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(createdWindows.length, 0)
    assert.ok(updates.some((item) => item.id === 7 && item.patch.url === 'https://x.com/home'))
    assert.equal(local.xrcTaskSchedule.current, '')
    assert.match(local.xrcTaskSchedule.items['mutual-targetFollow'].reason, /任务页无响应/)
    assert.ok(local.xrcTaskSchedule.items['mutual-targetFollow'].resumeAt > now)
    assert.equal(local.xrcPluginRuntime.tasks['mutual-targetFollow'], undefined)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('X 账号验证页命中看门狗时只释放排班，不刷新或跳转该页', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const updates = []
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'mutual-targetFollow', workTabId: 8, startedAt: now - 120000,
      accountHandle: 'tester', replyRiskVersion: 2,
      priorityOrderVersion: background.PRIORITY_ORDER_VERSION,
      priorityScoreVersion: background.PRIORITY_SCORE_VERSION,
      followBackNightVersion: 1, sharedFollowCadenceVersion: 1,
      likeDetectionVersion: 2, followSessionVersion: 1,
      queue: background.scheduleQueue({}),
      rules: { ...background.defaultTaskRules(), 'mutual-targetFollow': { ...(background.defaultTaskRules()['mutual-targetFollow'] || {}), enabled: true } },
      items: { 'mutual-targetFollow': { resumeAt: 0 } },
    },
    xrcPluginRuntime: { startedAt: now - 120000, tasks: {
      'mutual-targetFollow': { phase: 'running', tabId: 8, updatedAt: now - 120000, progressAt: now - 120000, probeMissedAt: now - 100000 },
    }, flow: { phase: 'running', updatedAt: now } },
  }
  const tab = { id: 8, windowId: 1, url: 'https://x.com/account/access', active: true }
  globalThis.chrome = {
    storage: {
      local: {
        async get(key) {
          if (Array.isArray(key)) return Object.fromEntries(key.map((name) => [name, local[name]]))
          return { [key]: local[key] }
        },
        async set(value) { Object.assign(local, value) },
      },
      session: { async get() { return {} }, async set() {} },
    },
    tabs: {
      async query() { return [tab] },
      async create() { throw new Error('不该新建页签') },
      async get(id) { if (Number(id) !== tab.id) throw new Error('没有页签'); return tab },
      async update(id, patch) { updates.push({ id, patch }); Object.assign(tab, patch); return tab },
      async sendMessage() { throw new Error('页面无响应') },
    },
    windows: { async create() { throw new Error('不该新建窗口') }, async update() {} },
    alarms: { async create() {}, async clear() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(updates.length, 0, JSON.stringify(updates))
    assert.equal(tab.url, 'https://x.com/account/access')
    assert.equal(local.xrcTaskSchedule.current, '')
    assert.match(local.xrcTaskSchedule.items['mutual-targetFollow'].reason, /账号验证页/)
    assert.equal(local.xrcPluginRuntime.tasks['mutual-targetFollow'], undefined)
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
