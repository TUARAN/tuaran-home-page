import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { baselineStatus } from '../../lib/x/outcomeLoop.js'
const require = createRequire(import.meta.url)
const experiment = require('../../tools/x-reply-clipboard-extension/outcomeExperiment.js')
const lookback = require('../../tools/x-reply-clipboard-extension/outcomeLookback.js')
const { replyReceivedRate } = await import('../../lib/x/actionOutcomes.js')
const now = Date.UTC(2026, 11, 15, 0)
const DAY = 86400000
const dates = Array.from({ length: 14 }, (_, i) => ({ date: new Date(now - (i + 1) * DAY).toISOString().slice(0, 10) }))

test('baseline requires fourteen distinct completed Shanghai dates', () => {
  assert.equal(baselineStatus(dates, now).ready, true)
  assert.equal(baselineStatus([...dates.slice(1), dates[1]], now).ready, false)
  assert.equal(baselineStatus([{ date: '2026-11-01' }, { date: '2026-12-14' }], now).ready, false)
})

test('50/50 assignment is stable across retries; missing, stale, other-account, review facts fail closed', async () => {
  const facts = { ok: true, account: 'alice', asOf: now, baseline: { ready: true }, experiment: { status: 'eligible' } }
  const input = { account: 'alice', target: '123456789', market: 'en', facts, now }
  const first = await experiment.assign(input)
  assert.deepEqual(await experiment.assign(input), first)
  for (const invalid of [null, { ...facts, account: 'bob' }, { ...facts, asOf: now - 3600001 }, { ...facts, baseline: { ready: false } }, { ...facts, experiment: { status: 'review' } }]) {
    assert.equal(await experiment.assign({ ...input, facts: invalid }), null)
  }
  let a = 0
  for (let i = 0; i < 1000; i++) if ((await experiment.assign({ ...input, target: String(123456789 + i) })).variant === 'A') a++
  assert.ok(a > 440 && a < 560, `A=${a}`)
  assert.equal(experiment.instruction({ variant: 'A' }), '')
  assert.match(experiment.instruction({ variant: 'B', market: 'en' }), /specific detail/)
})

test('lookback yields to disabled, running, due, cooldown and blocked tasks', () => {
  const plan = { enabled: true, items: {} }
  assert.equal(lookback.allowed(plan, {}, [], now), true)
  for (const changed of [{ enabled: false }, { current: 'timeline' }, { items: { timeline: { resumeAt: now + 1 } } }, { items: { timeline: { blocked: true } } }]) {
    assert.equal(lookback.allowed({ ...plan, ...changed }, {}, [], now), false)
  }
  assert.equal(lookback.allowed(plan, {}, ['timeline'], now), false)
  assert.equal(lookback.allowed(plan, { tasks: { timeline: { phase: 'running' } } }, [], now), false)
  const rows = [{ id: '123456789', at: now - 6 * DAY }]
  assert.equal(lookback.target('alice', 2, rows, now), '/alice/status/123456789')
  assert.equal(lookback.target('alice', 2, [{ ...rows[0], day7: true }], now), '/alice/with_replies')
})

test('lookback opens only inactive read-only page, persists cooldown, closes only its own tab', async () => {
  let stored = {}; const calls = []
  const chrome = {
    storage: { local: { get: async key => ({ [key]: stored }), set: async patch => { stored = structuredClone(patch[lookback.KEY]) } } },
    tabs: { create: async arg => { calls.push(arg); return { id: 5 } }, get: async () => ({ url: calls[0].url }), remove: async id => calls.push({ removed: id }) },
    alarms: { create: async () => {} },
  }
  let clock = now;
  const runner = lookback.create({ chrome, facts: async () => ({ account: 'alice', plan: { enabled: true }, runtime: {}, due: [] }), results: async () => [], clock: () => clock })
  await runner.tick(); clock += 60000; await runner.tick()
  assert.equal(calls[0].active, false)
  assert.equal(calls[0].url, 'https://x.com/alice?xrcOutcomeReadOnly=alice')
  assert.deepEqual(calls[1], { removed: 5 })
  assert.equal(calls.length, 2)
})

test('late observations do not masquerade as seven-day replies', () => {
  assert.equal(replyReceivedRate([{ sentAt: now - 10 * DAY, observedAt: now, replies: 7 }]), null)
})
