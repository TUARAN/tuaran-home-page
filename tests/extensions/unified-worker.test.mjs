import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const dir = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)
const read = file => readFileSync(new URL(file, dir), 'utf8')

// Classic workers run every importScripts file in the same global scope.
// Loading modules individually with require() would hide duplicate declarations.
test('unified worker boots, serves the schedule, preserves history and records new successes', async () => {
  const listeners = []
  const event = { addListener() {} }
  const yesterday = new Date(Date.now() + 8 * 3600000 - 86400000).toISOString().slice(0, 10)
  const previous = { date: yesterday, accountHandle: 'tester', counts: { likes: 12 }, eventIds: [] }
  const data = { xrcDailyReports: [previous] }
  const local = {
    async get(keys) {
      return structuredClone(Object.fromEntries((Array.isArray(keys) ? keys : [keys]).filter(k => k in data).map(k => [k, data[k]])))
    },
    async set(patch) { Object.assign(data, structuredClone(patch)) }
  }
  const chrome = {
    runtime: { onMessage: { addListener: fn => listeners.push(fn) }, onInstalled: event, onStartup: event },
    alarms: { onAlarm: event, create() {}, clear() {} },
    storage: { local, onChanged: event },
    tabs: { onRemoved: event, onUpdated: event }
  }
  const context = vm.createContext({
    chrome, console, URL, AbortController, setTimeout, clearTimeout,
    importScripts: (...files) => files.forEach(run)
  })
  function run(filename) { vm.runInContext(read(filename), context, { filename }) }
  run(JSON.parse(read('manifest.json')).background.service_worker)
  function send(type, payload = {}) {
    return new Promise((resolve, reject) => {
      for (const listener of listeners) {
        if (listener({ type, ...payload }, {}, resolve) === true) return
      }
      reject(new Error('Missing listener for ' + type))
    })
  }
  const eventAt = Date.parse('2026-12-20T16:00:00Z')
  const post = { id: 'note-001', at: eventAt, metric: 'post' }
  await Promise.all([post, post, { id: 'comment-001', metric: 'comment', at: eventAt, account: 'writer' }]
    .map(payload => send('xhsia-board-record', payload)))
  const day = data.xhsiaHistory.days['2026-12-21']
  assert.equal(day.post, 1)
  assert.equal(day.accounts['@'].post, 1)
  assert.equal(day.accounts['@writer'].comment, 1)
  assert.equal(data.xhsiaCommunityReport, undefined)
  data.xrcCommunityReport = { secret: 'test-invite-4321', queue: [] }
  const csdn = await send('xrc-model-status', { platform: 'csdn' })
  assert.equal(csdn.ready, true)
  assert.equal(csdn.maskedKey, '••••4321')
  assert.doesNotMatch(JSON.stringify(csdn), /test-invite/)
  delete data.xrcCommunityReport
  const snapshot = await send('xrc-runtime-get')
  assert.equal(snapshot.ok, true, snapshot.error)
  assert.ok(snapshot.schedule.queue.length > 1)
  assert.deepEqual((await send('xrc-daily-get')).reports, [previous])
  const success = { id: 'event1', occurredAt: Date.now(), task: 'post-like', result: 'success' }
  await context.XrcCommunityReceipt.recordDailySuccess(success, 'tester')
  const { reports } = await send('xrc-daily-get')
  assert.equal(reports.length, 2)
  assert.equal(reports[0].counts.likes, 1)
  assert.deepEqual(reports[1], previous)
})

test('offline board reads local reports without writing zeros or claiming sync', async () => {
  const source = read('content.js')
  const refresh = source.match(/  async function refreshDailyReport\(panel\) \{[\s\S]*?\n  \}/)[0]
  const rows = [{ date: '2026-12-20', accountHandle: 'tester', counts: { comments: 8 } }]
  const line = {}
  const context = vm.createContext({
    mergeLegacyAccountData: async () => null,
    sendExtensionMessage: async () => { throw Error('worker offline') },
    XrcCommunityReceipt: { dailyReports: async () => rows },
    renderTodaySummary() {}, showDailyReport() {}, dailyReports: [], dailyUploadSchedule: null
  })
  vm.runInContext(refresh, context)
  await context.refreshDailyReport({ querySelector: key => key === '[data-xrc-daily-schedule]' ? line : null })
  assert.equal(context.dailyReports, rows)
  assert.match(line.textContent, /后台未连接.*本机日报/)
})
