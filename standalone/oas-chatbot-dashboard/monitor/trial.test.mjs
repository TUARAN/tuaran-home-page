import { test } from 'node:test'
import assert from 'node:assert/strict'
import { trial } from '../lib/mango-trial.js'

test('preview signs only one text request, returns allowlisted fields and never retries', async () => {
  const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify'])
  const key = await crypto.subtle.exportKey('jwk', pair.privateKey)
  const env = { MANGO_TRIAL: JSON.stringify({ key, host: 'oas-fixture.oas.139.com' }) }
  const body = '给我推荐活动'
  const req = () =>
    new Request('https://example.test/api/mango-trial', {
      method: 'POST',
      body,
      headers: { 'content-length': String(Buffer.byteLength(body)) },
    })
  const result = {
    decision: 'model',
    route: 'list',
    level: 'normal',
    calls: 1,
    web: 0,
    ms: 1700,
    text: '活动推荐',
    cards: ['活动一', '活动二'],
  }
  let calls = 0
  const res = await trial(req(), env, {}, async (url, options) => {
    calls++
    assert.equal(url, 'https://oas-fixture.oas.139.com/api/mango/preview-v1')
    assert.equal(options.redirect, 'error')
    const payload = JSON.parse(options.body)
    assert.deepEqual(Object.keys(payload), ['ts', 'id', 'text'])
    assert.equal(payload.text, body)
    assert.ok(
      await crypto.subtle.verify(
        'Ed25519',
        pair.publicKey,
        Buffer.from(options.headers['X-Trial'], 'base64'),
        new TextEncoder().encode(options.body),
      ),
    )
    return Response.json({ ...result, extra: 'redacted' })
  })
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), result)
  assert.equal(calls, 1)
  for (const [send, expected] of [
    [async () => { throw new DOMException('timeout', 'TimeoutError') }, 504],
    [async () => new Response('unavailable', { status: 503 }), 503],
    [async () => new Response('invalid'), 422],
    [async () => new Response(null, { status: 403 }), 502],
  ]) {
    const error = await trial(req(), env, {}, send)
    assert.equal(error.status, expected)
    assert.equal(await error.text(), '')
  }
  assert.equal(
    (await trial(req(), env, {}, async () => Response.json({ ...result, cards: [{}] }))).status,
    422,
  )
  assert.equal(
    (await trial(req(), env, {}, async () => new Response(null, { status: 429 }))).status,
    429,
  )
})
