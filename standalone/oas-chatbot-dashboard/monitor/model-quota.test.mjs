import test from 'node:test'
import assert from 'node:assert/strict'
import { quotaGate, providerError, playAccess } from '../bridge/model-quota.mjs'
const error = (status, code) => providerError(Response.json({ error: { code } }, { status }))
test('provider quota is distinct from rate limits, timeouts and billing cooldowns', async () => {
  assert.equal((await error(429, 'insufficient_quota')).message, 'model_quota')
  assert.equal((await error(429, 'rate_limit_exceeded')).message, 'model_rate')
  for (const code of ['billing','timeout','unauthorized']) assert.equal((await error(502, code)).message, 'gateway')
})
test('one real recovery request at a time, no timer calls', async () => {
  let t = 0, calls = 0
  const notes = [], gate = quotaGate(x => notes.push(x), () => t)
  const fail = async () => { calls++; throw await error(429, 'insufficient_quota') }
  await assert.rejects(gate(fail), /model_quota/)
  t = 599999
  await assert.rejects(gate(fail), /quota_paused/)
  assert.equal(calls, 1)
  t++
  await assert.rejects(gate(fail), /model_quota/)
  t *= 2
  let done
  const probe = gate(() => new Promise(resolve => { done = resolve }))
  await assert.rejects(gate(fail), /quota_paused/)
  done('ok')
  assert.equal(await probe, 'ok')
  assert.equal(notes.at(-1), 'quota_restored')
  assert.equal(await gate(async () => 'normal'), 'normal')
})
test('access questions resolve without claiming an app install is required', () => {
  const play = [{ name: '芒果共创画室', keywords: ['共创画室'] }, { name: 'AI写真', keywords: [] }]
  for (const q of ['那这些 ai 玩法是要去芒果 tv app 里玩吗','ai 玩法在哪里玩']) assert.equal(playAccess(q, play)[0], play[1])
  assert.equal(playAccess('共创画室这些 ai 玩法是要去芒果 tv app 里玩吗', play)[0], play[0])
  for (const q of ['芒果tv','不想玩AI写真在哪里玩','我的余额在哪里玩','广州天气']) assert.equal(playAccess(q, play), undefined)
})
