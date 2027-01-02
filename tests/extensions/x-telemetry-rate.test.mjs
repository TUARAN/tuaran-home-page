import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

test('background runtime updates cannot trigger more than one monitor heartbeat a minute', async () => {
  const source = await readFile(new URL('../../tools/x-reply-clipboard-extension/background.js', import.meta.url), 'utf8')
  const helper = source.match(/const RUNTIME_TELEMETRY_MIN_INTERVAL_MS[\s\S]*?let lastRuntimeTelemetryAt = 0;[\s\S]*?\n\}/)?.[0]
    || source.match(/let lastRuntimeTelemetryAt = 0;[\s\S]*?\n\}/)?.[0]
  assert.ok(helper)
  let now = 1_000_000
  let sent = 0
  const context = vm.createContext({
    chrome: { runtime: { id: 'extension' } },
    Date: { now: () => now },
    XrcCommunityReceipt: { heartbeatFromBackground() { sent++; return Promise.resolve() } },
  })
  vm.runInContext(`${helper}\nglobalThis.send = sendRuntimeTelemetry`, context)
  for (let index = 0; index < 60; index++) { context.send(); now += 1000 }
  assert.equal(sent, 1)
  context.send()
  assert.equal(sent, 2)
})

test('receipt splits minute monitor heartbeats from hourly stats sync', async () => {
  const source = await readFile(new URL('../../tools/x-reply-clipboard-extension/receipt.js', import.meta.url), 'utf8')
  const stored = { xrcCommunityReport: { secret: 'test', deviceId: 'device-12345678', accountHandle: 'stale', queue: [{ id: 'evt-1' }] }, xrcDailyReports: [] }
  const requests = []
  const context = vm.createContext({
    chrome: { runtime: { getManifest: () => ({ version: 'test' }) }, storage: { local: {
      async get(key) { return { [key]: stored[key] } },
      async set(value) { Object.assign(stored, value) },
    } } },
    fetch: async (_url, options) => { requests.push(JSON.parse(options.body)); return { ok: true, json: async () => ({ commands: [] }) } },
    Intl, Date, Math, Promise,
  })
  vm.runInContext(source, context)
  const receipt = context.XrcCommunityReceipt
  assert.equal(receipt.HEARTBEAT_ALARM_MINUTES, 1)
  assert.equal(receipt.STATS_ALARM_MINUTES, 60)
  assert.equal(await receipt.sessionHandle(), null)
  const tab = { id: 12, active: true }
  let login = ''
  context.chrome.tabs = {
    query: async () => [tab],
    sendMessage: async (id, message) => {
      assert.equal(id, tab.id)
      assert.equal(message.type, 'xrc-session-account')
      return { accountHandle: login }
    }
  }
  await receipt.heartbeatFromBackground()
  await receipt.syncStatsFromBackground()
  assert.equal(requests.length, 0)
  assert.equal(await receipt.sessionHandle(), '')
  login = 'alice'
  await receipt.heartbeatFromBackground()
  await receipt.heartbeatFromBackground()
  assert.equal(requests[0].accountHandle, 'alice')
  assert.equal(requests.length, 1)
  assert.deepEqual(requests[0].events, [])
  assert.equal(stored.xrcCommunityReport.queue.length, 1)
  login = 'named-account'
  await receipt.heartbeatFromBackground()
  assert.equal(requests.length, 2)
  assert.equal(requests[1].accountHandle, 'named-account')
  login = ''
  await receipt.heartbeatFromBackground(undefined, { force: true })
  await receipt.syncStatsFromBackground(undefined, { force: true })
  assert.equal(requests.length, 2)
  assert.equal(stored.xrcCommunityReport.queue.length, 1)
  await receipt.syncStatsFromBackground('named-account', { force: true })
  assert.equal(requests.length, 3)
  assert.equal(stored.xrcCommunityReport.queue.length, 0)
})

test('action receipts queue locally instead of posting on every success', async () => {
  const source = await readFile(new URL('../../tools/x-reply-clipboard-extension/receipt.js', import.meta.url), 'utf8')
  const stored = { xrcCommunityReport: { secret: 'test', deviceId: 'device-12345678', accountHandle: 'acct', queue: [] }, xrcDailyReports: [] }
  let posts = 0
  const context = vm.createContext({
    chrome: { runtime: { getManifest: () => ({ version: 'test' }) }, storage: { local: {
      async get(key) { return { [key]: stored[key] } },
      async set(value) { Object.assign(stored, value) },
    } } },
    fetch: async () => { posts += 1; return { ok: true, json: async () => ({ commands: [] }) } },
    Intl, Date, Math, Promise, crypto: globalThis.crypto,
  })
  vm.runInContext(source, context)
  const receipt = context.XrcCommunityReceipt
  const result = await receipt.accept({
    id: 'event-queued-001',
    task: 'timeline-reply',
    result: 'success',
    accountHandle: 'acct',
    occurredAt: Date.now(),
  })
  assert.equal(result.queued, true)
  assert.equal(posts, 0)
  assert.equal(stored.xrcCommunityReport.queue.length, 1)
})

test('large action context batches fit the request budget without acknowledging unsent events', async () => {
  const source = await readFile(new URL('../../tools/x-reply-clipboard-extension/receipt.js', import.meta.url), 'utf8')
  const queue = Array.from({ length: 60 }, (_, i) => ({ id: `event-batch-${i}`, task: 'timeline-reply', result: 'success', targetId: String(123456789+i), context: { promptHash: 'a'.repeat(64), bodyHash: 'b'.repeat(64), source: 'timeline', variant: 'A', experimentId: 'reply-specific-point-v1', market: 'en' } }))
  const stored = { xrcCommunityReport: { secret: 'test', deviceId: 'device-12345678', accountHandle: 'alice', queue }, xrcDailyReports: [] }
  const requests = []
  const context = vm.createContext({
    chrome: { runtime: { getManifest: () => ({ version: 'test' }) }, storage: { local: {
      async get(key) { return { [key]: stored[key] } }, async set(value) { Object.assign(stored, value) },
    } } },
    fetch: async (_url, options) => { assert.ok(options.body.length <= 18000); requests.push(JSON.parse(options.body)); return { ok: true, json: async () => ({ commands: [] }) } },
    Intl, Date, Math, Promise,
  })
  vm.runInContext(source, context)
  const receipt = context.XrcCommunityReceipt
  receipt.setRuntimeProvider(async () => ({ detail: 'r'.repeat(8000) }))
  await receipt.syncStatsFromBackground('alice', { force: true })
  const sent = requests[0].events.map(event => event.id)
  assert.ok(sent.length > 0 && sent.length < 40)
  assert.deepEqual(Array.from(stored.xrcCommunityReport.queue, event => event.id), queue.filter(event => !sent.includes(event.id)).map(event => event.id))
  await receipt.syncStatsFromBackground('alice', { force: true })
  const second = requests[1].events.map(event => event.id)
  assert.ok(second.every(id => !sent.includes(id)))
})

test('X 排班在页面未登录时等待，确认换号后停止旧排班', async () => {
  const source = await readFile(new URL('../../tools/x-reply-clipboard-extension/background.js', import.meta.url), 'utf8')
  const pass = source.match(/async function schedulePass\(\) \{[\s\S]*?\n\}/)[0]
  const plan = { enabled: true, accountHandle: 'alice' }
  let login = ''
  const calls = []
  const ctx = vm.createContext({
    readTaskSchedule: async () => plan,
    abandonedManualFocusMode: () => false,
    XrcCommunityReceipt: { sessionHandle: async () => login },
    sameAccount: (a, b) => a === b,
    releaseAccountRuntime: () => calls.push('release'),
    saveTaskSchedule: async () => calls.push('save'),
    stopAllTaskTabs: async () => calls.push('stop'),
    noteEngine: () => {}
  })
  vm.runInContext(pass, ctx)
  await ctx.schedulePass()
  assert.deepEqual(calls, [])
  assert.equal(plan.enabled, true)
  login = 'bob'
  await ctx.schedulePass()
  assert.equal(plan.enabled, false)
  assert.deepEqual(calls, ['release', 'save', 'stop'])
  assert.equal(plan.accountHandle, 'alice')
})

test('掘金只信登录接口，较早的响应不能覆盖切号或退出', async () => {
  const source = await readFile(new URL('../../tools/x-reply-clipboard-extension/juejin/content.js', import.meta.url), 'utf8')
  const heartbeats = []
  const pending = []
  const ctx = vm.createContext({
    activeView: 'mine',
    ui: {},
    JuejinFeed: { currentUser: () => new Promise(resolve => pending.push(resolve)) },
    receipt: { heartbeat: id => heartbeats.push(id) }
  })
  vm.runInContext(source.slice(source.indexOf('  let sessionUser'), source.indexOf('  function setInput')) +
    source.slice(source.indexOf('  let loginRevision'), source.indexOf('  async function start()')), ctx)
  const old = ctx.reportLogin()
  const next = ctx.reportLogin()
  pending[1]('222')
  await next
  pending[0]('111')
  await old
  assert.equal(ctx.accountHandle(), '222')
  const logout = ctx.reportLogin()
  pending[2]('')
  await logout
  assert.equal(ctx.accountHandle(), '')
  const onOpen = ctx.reportLogin({ heartbeat: false })
  pending[3]('333')
  await onOpen
  assert.equal(ctx.accountHandle(), '333')
  const onCopy = ctx.reportLogin({ heartbeat: false, fromCopy: true })
  pending[4]('')
  assert.equal(await onCopy, false)
  assert.equal(ctx.accountHandle(), '')
  assert.deepEqual(heartbeats, ['222'])
})

test('只有无响应时改用第二个 X 页，登出、验证或另一个登录账号不会被覆盖', async () => {
  const source = await readFile(new URL('../../tools/x-reply-clipboard-extension/receipt.js', import.meta.url), 'utf8')
  const tabs = [{ id: 1, active: true, url: 'https://x.com/home' }, { id: 2, url: 'https://x.com/home' }]
  let reply, calls = []
  const ctx = vm.createContext({ setTimeout, clearTimeout, chrome: { tabs: {
    query: async () => tabs,
    sendMessage: async id => { calls.push(id); return id === 1 ? reply : { accountHandle: 'alice' } }
  } } })
  vm.runInContext(source, ctx)
  assert.equal(await ctx.XrcCommunityReceipt.sessionHandle(), 'alice')
  for (const accountHandle of ['', 'bob']) {
    reply = { accountHandle }
    calls = []
    assert.equal(await ctx.XrcCommunityReceipt.sessionHandle(), accountHandle)
    assert.deepEqual(calls, [1])
  }
  tabs[0].url = 'https://x.com/account/access'
  calls = []
  assert.equal(await ctx.XrcCommunityReceipt.sessionHandle(), '')
  assert.deepEqual(calls, [])
})

test('非 X 补传每次最多 20 条，保留批次边界、失败批次和动作时账号', async () => {
  const source = await readFile(new URL('../../tools/x-reply-clipboard-extension/platformReceipt.js', import.meta.url), 'utf8')
  const events = Array.from({ length: 36 }, (_, n) => ({ id: 'receipt-' + n, accountHandle: 'original' }))
  const data = { zhiaCommunityReport: { secret: 'local', deviceId: 'device-123456', queue: events } }
  const bodies = []
  const ctx = vm.createContext({
    chrome: { storage: { local: { get: async () => structuredClone(data), set: async patch => Object.assign(data, patch) } } },
    fetch: async (_, options) => { bodies.push(JSON.parse(options.body)); return { ok: bodies.length !== 2 } }
  })
  vm.runInContext(source, ctx)
  const api = ctx.createPlatformReceipt('zhihu', 'zhia', ['zhihu-like'])
  for (const left of [16, 16, 0]) {
    await api.heartbeatFromBackground('newaccount')
    assert.equal(data.zhiaCommunityReport.queue.length, left)
  }
  assert.deepEqual([...bodies[0].events, ...bodies[2].events], events)
  assert.deepEqual(bodies[1].events, bodies[2].events)
})
