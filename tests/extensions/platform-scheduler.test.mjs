import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const createPlatformScheduler = require('../../tools/x-reply-clipboard-extension/platformScheduler.js')
const HOME = 'https://site.test/home'

function setup({ tabs = [{ id: 1, url: HOME }], scheduler = {}, due = ['a', 'b'], probeType = 'probe', reply } = {}) {
  const store = { scheduler }
  const sent = []
  const updates = []
  const listeners = {}
  const on = (name) => ({ addListener: (fn) => { listeners[name] = fn } })
  globalThis.chrome = {
    storage: { local: {
      get: async () => structuredClone(store),
      set: async (patch) => { Object.assign(store, structuredClone(patch)) },
    } },
    alarms: { create() {}, onAlarm: on('alarm') },
    tabs: {
      create() { throw new Error('must not open tabs') },
      get: async (id) => {
        const tab = tabs.find((item) => item.id === id)
        if (!tab) throw new Error('no tab')
        return tab
      },
      query: async () => tabs,
      update: async (id, patch) => {
        updates.push({ id, ...patch })
        return Object.assign(tabs.find((item) => item.id === id), patch)
      },
      sendMessage: async (id, message) => {
        sent.push({ id, ...message })
        return message.type === 'probe' ? reply : undefined
      },
      onRemoved: on('removed'),
      onUpdated: on('updated'),
    },
  }
  const pages = { a: HOME, b: 'https://site.test/b' }
  const api = createPlatformScheduler({
    keys: () => ({ settings: 'settings', state: 'state', scheduler: 'scheduler' }),
    normalizeSettings: (value) => value || {},
    normalizeState: (value) => value || {},
    tabUrls: ['https://site.test/*'],
    isTab: (tab) => String(tab?.url).startsWith('https://site.test/'),
    taskIds: () => ['a', 'b'],
    taskLabel: (id) => ({ a: '任务甲', b: '任务乙' })[id],
    nextDue: ({ prefer }) => (due.includes(prefer) ? prefer : due[0] || ''),
    pageFor: (id) => pages[id],
    message: (task) => ({ type: 'run', task }),
    probeType,
    text: { unknown: '未知任务', openFirst: '请先打开页面', closed: '页面未打开' },
  })
  return { api, store, sent, updates, listeners, runs: () => sent.filter(({ type }) => type === 'run') }
}

const ago = (ms) => Date.now() - ms

test('dispatches at once on the right page and does not repeat inside the window', async () => {
  const { api, store, runs, updates } = setup()
  assert.equal((await api.kick()).task, 'a')
  assert.deepEqual(runs(), [{ id: 1, type: 'run', task: 'a' }])
  assert.equal(updates.length, 0)
  assert.equal(store.scheduler.activeTask, 'a')
  assert.equal((await api.kick()).skipped, 'dispatched')
  assert.equal(runs().length, 1)
})

test('navigates first, then dispatches once the page has loaded', async () => {
  const { api, listeners, runs, updates } = setup({ due: ['b'] })
  api.install('tick')
  await api.kick()
  assert.equal(updates[0].url, 'https://site.test/b')
  assert.equal(updates[0].active, false)
  assert.equal(runs().length, 0)
  listeners.updated(1, { status: 'loading' })
  listeners.updated(1, { status: 'complete' })
  await api.serialize(() => {})
  assert.deepEqual(runs(), [{ id: 1, type: 'run', task: 'b' }])
})

test('never opens a tab when the site is closed', async () => {
  const { api, store } = setup({ tabs: [] })
  assert.equal((await api.kick()).waiting, 'site-closed')
  assert.equal(store.scheduler.waiting, '页面未打开')
  await assert.rejects(api.ensureTab('a'), /请先打开页面/)
  await assert.rejects(api.ensureTab('zzz'), /未知任务/)
})

test('an unanswered task yields to the next due task', async () => {
  const { api } = setup({ scheduler: { tabId: 1, activeTask: 'a', dispatchedAt: ago(121000) } })
  assert.equal((await api.kick()).task, 'b')
})

test('a live task is kept while the page confirms it', async () => {
  const { api, store, runs } = setup({
    scheduler: { tabId: 1, activeTask: 'a', running: true, activeAt: ago(700000) },
    reply: { running: true, task: 'a' },
  })
  assert.equal((await api.kick()).skipped, 'running')
  assert.ok(Date.now() - store.scheduler.activeAt < 5000)
  assert.equal(runs().length, 0)
})

test('a task the page has finished is released', async () => {
  const { api } = setup({
    scheduler: { tabId: 1, activeTask: 'a', running: true, activeAt: ago(130000) },
    reply: { running: false },
  })
  assert.equal((await api.reconcile((await api.read()).scheduler)).running, false)
})

test('without an answer a running task is held until ten minutes', async () => {
  for (const probeType of ['probe', undefined]) {
    const held = setup({ probeType, scheduler: { tabId: 1, activeTask: 'a', running: true, activeAt: ago(590000) } })
    assert.equal((await held.api.kick()).skipped, 'running')
    const lost = setup({ probeType, scheduler: { tabId: 1, activeTask: 'a', running: true, activeAt: ago(610000) } })
    assert.ok((await lost.api.kick()).task)
  }
})

test('a running task with no recorded tab is not released early', async () => {
  const { api } = setup({ scheduler: { activeTask: 'a', running: true, activeAt: ago(300000) } })
  assert.equal((await api.kick()).skipped, 'running')
})

test('closing the working tab frees the platform', async () => {
  const { api, store, listeners } = setup({ scheduler: { tabId: 1, activeTask: 'a', running: true, activeAt: ago(1000) } })
  api.install('tick')
  listeners.removed(9)
  await api.serialize(() => {})
  assert.equal(store.scheduler.running, true)
  listeners.removed(1)
  await api.serialize(() => {})
  assert.equal(store.scheduler.running, false)
  assert.equal(store.scheduler.tabId, null)
})

test('busy message names the task and the remaining wait', () => {
  const { api } = setup()
  assert.equal(api.busyError({ activeTask: 'a', running: true }), '「任务甲」正在执行，请稍后再试')
  assert.match(api.busyError({ activeTask: 'b', dispatchedAt: Date.now() }), /「任务乙」正在等页面响应，最多还需 1[12]\d 秒/)
  assert.equal(api.busyError({ activeTask: 'b', dispatchedAt: ago(130000) }), '')
  assert.equal(api.busyError({}), '')
})

test('juejin, xiaohongshu and csdn all go through the shared scheduler and receipt', async () => {
  const { readFileSync } = await import('node:fs')
  const read = (path) => readFileSync(new URL(`../../tools/x-reply-clipboard-extension/${path}`, import.meta.url), 'utf8')
  for (const site of ['juejin', 'xhs', 'csdn']) {
    assert.match(read(`${site}/background.js`), /createPlatformScheduler/)
    assert.doesNotMatch(read(`${site}/background.js`), /chrome\.tabs\.(?:create|onUpdated|onRemoved)/)
    assert.match(read(`${site}/receipt.js`), /createPlatformReceipt/)
  }
})
