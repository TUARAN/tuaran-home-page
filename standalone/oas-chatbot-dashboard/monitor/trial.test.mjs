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
    assert.equal(options.redirect, 'manual')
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
  for (const diagnostics of [['summary_blocked'], ['private text']]) {
    const preview = await trial(req(), env, {}, async () => Response.json({ ...result, diagnostics }))
    assert.deepEqual((await preview.json()).diagnostics, diagnostics[0] === 'summary_blocked' ? diagnostics : undefined)
  }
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

test('Workers accepts the signed preview request and never follows a redirect', async (t) => {
  // Use the workerd version shipped with this repo's Wrangler, without a live OAS connection.
  const { createRequire } = await import('node:module')
  const { readFileSync } = await import('node:fs')
  const require = createRequire(import.meta.url)
  const { Miniflare, Response: EdgeResponse } = createRequire(require.resolve('wrangler'))('miniflare')
  const { generateKeyPairSync } = await import('node:crypto')
  const key = generateKeyPairSync('ed25519').privateKey.export({ format: 'jwk' })
  const calls = []
  const mf = new Miniflare({
    compatibilityDate: '2026-06-01',
    modules: [
      { type: 'ESModule', path: 'index.js', contents:
        "import {trial} from './mango-trial.js'; export default { fetch(req, env) { return trial(req, env, {}) } }" },
      ...['mango-trial.js', 'answer-diagnostics.js', 'card-preview.js'].map(path => ({
        type: 'ESModule', path, contents: readFileSync(new URL('../lib/' + path, import.meta.url), 'utf8'),
      })),
    ],
    bindings: { MANGO_TRIAL: JSON.stringify({ host: 'oas-fixture.oas.139.com', key }) },
    outboundService: async (req) => {
      calls.push(req.url)
      if (calls.length === 2) return EdgeResponse.redirect('https://example.invalid/', 307)
      return EdgeResponse.json({
        decision: 'clarify', route: 'ask', level: 'normal', calls: 0, web: 0, ms: 5,
        text: '想查哪个城市的天气？', cards: [],
      })
    },
  })
  t.after(() => mf.dispose())
  const body = '跨年天气'
  const preview = () => mf.dispatchFetch('http://localhost/api/mango-trial', {
    method: 'POST',
    headers: { 'content-type': 'text/plain;charset=UTF-8', 'content-length': String(Buffer.byteLength(body)) },
    body,
  })
  const first = await preview()
  assert.equal(first.status, 200)
  assert.equal((await first.json()).route, 'ask')
  assert.equal((await preview()).status, 502)
  assert.deepEqual(calls, Array(2).fill('https://oas-fixture.oas.139.com/api/mango/preview-v1'))
})

test('仅固定的综艺追问允许在签名预览内建立两轮独立对话',async()=>{
 const pair=await crypto.subtle.generateKey('Ed25519',true,['sign','verify'])
 const key=await crypto.subtle.exportKey('jwk',pair.privateKey)
 const env={MANGO_TRIAL:JSON.stringify({key,host:'oas-test.oas.139.com'})}
 const invoke=(text,scenario)=>trial(new Request('https://example.test/api/mango-trial',{method:'POST',body:text,headers:{'content-length':String(Buffer.byteLength(text)),'X-Trial-Scenario':scenario}}),env,{},async(_,opts)=>{
   assert.equal(JSON.parse(opts.body).scenario,'variety-follow')
   return new Response(null,{status:429})
 })
 assert.equal((await invoke('有没有推荐','variety-follow')).status,429)
 assert.equal((await invoke('消息','variety-follow')).status,400)
 assert.equal((await invoke('有没有推荐','unknown')).status,400)
})

test('plan-follow signs a fixed scenario and discloses only four turn checks', async () => {
  const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify'])
  const key = await crypto.subtle.exportKey('jwk', pair.privateKey)
  const env = { MANGO_TRIAL: JSON.stringify({ key, host: 'oas-test.oas.139.com' }) }
  const turns = [false, true, true, true].map(history => ({
    matched: true, history, calls: 0, web: 0, sender: 'private', sid: 'private',
  }))
  const invoke = (response, body = '你能干嘛', headers = {}) =>
    trial(new Request('https://example.test/api/mango-trial', {
      method: 'POST', body, headers: {
        'content-length': String(Buffer.byteLength(body)), 'X-Trial-Scenario': 'plan-follow', ...headers,
      },
    }), env, {}, async (_, opts) => {
      const signed = JSON.parse(opts.body)
      assert.deepEqual(Object.keys(signed).sort(), ['id', 'scenario', 'text', 'ts'])
      assert.equal(signed.scenario, 'plan-follow')
      assert.equal(signed.text, '你能干嘛')
      return Response.json(response)
    })
  const result = await (await invoke({ turns, ms: 7, text: 'private' })).json()
  assert.equal(result.route, 'plan_follow')
  assert.equal(result.turns.length, 4)
  assert.doesNotMatch(JSON.stringify(result), /private|sender|sid/)
  assert.equal((await invoke({ text: '旧版单轮结果', ms: 2 })).status, 422)
  assert.equal((await invoke({ turns: turns.slice(1), ms: 7 })).status, 422)
  assert.equal((await invoke({}, '我是广东号码')).status, 400)
  assert.equal((await invoke({}, '你能干嘛', { 'X-Preview-Button': 'card' })).status, 400)
  turns[2].history = 'true'
  assert.equal((await invoke({ turns, ms: 7 })).status, 422)
})
