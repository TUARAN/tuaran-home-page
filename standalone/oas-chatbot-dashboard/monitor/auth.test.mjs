import { onRequest } from '../functions/_middleware.js'
import test from 'node:test'
import assert from 'node:assert/strict'
const origin = 'https://example.test'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { bundle } from '../package-assets.mjs'
import { privateAssets } from '../lib/assets.js'
import { summarize } from '../functions/api/summary.js'
import { cleanReport } from '../functions/api/history.js'
const db = new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
const HEALTH = {
  prepare: (sql) => ({
    bind:
      (...args) =>
      () => ({ results: db.prepare(sql).all(...args) }),
  }),
  batch: (queries) => queries.map((q) => q()),
}
for (const [name, asset] of bundle()) privateAssets.set(name, asset)
const env = { HEALTH, DASH_AUTH: JSON.stringify({ login: 'tester:fixture', key: crypto.randomUUID() }) }
const page = (path, headers = {}, method = 'GET', body) =>
  onRequest({
    request: new Request(origin + path, { method, headers, body }),
    env,
    next: () => new Response('protected'),
  })
function login(password, from = origin, action = '/login') {
  const body = new URLSearchParams({ username: 'tester', password }).toString()
  return page(
    action,
    {
      origin: from,
      'content-length': String(body.length),
      'content-type': 'application/x-www-form-urlencoded',
    },
    'POST',
    body,
  )
}
test('login is fail-closed on missing configuration and protects assets and APIs', async () => {
  assert.equal((await onRequest({ request: new Request(origin + '/details'), env: {} })).status, 503)
  assert.match(await (await page('/details')).text(), /登录查看联调详情/)
  for (const path of ['/data.js', '/api/history', '/monitor.js', '/vendor/echarts.min.js']) {
    assert.equal((await page(path)).status, 401)
  }
  for (const path of ['/login', '/details']) {
    assert.equal((await page(path)).headers.get('Referrer-Policy'), 'same-origin')
  }
  assert.equal((await login('bad')).status, 401)
  assert.equal((await login('fixture', 'null')).status, 403)
  assert.equal((await page('/login', {}, 'POST')).status, 403)
  assert.equal((await login('fixture', 'https://other.test')).status, 403)
})
test('host-only session validates signature, expiry, logout and cache policy', async () => {
  const auditRedirect = await page('/message-audit')
  assert.equal(auditRedirect.status, 303)
  assert.equal(auditRedirect.headers.get('X-Mango-Parts'), '1')
  assert.equal(auditRedirect.headers.get('X-Mango-Memory'), '1')
  const response = await login('fixture')
  assert.equal(response.status, 303)
  const set = response.headers.get('set-cookie')
  assert.match(set, /HttpOnly; Secure; SameSite=Lax/)
  const cookie = set.split(';')[0]
  const r = await page('/api/history', { cookie })
  assert.equal(await r.text(), 'protected')
  assert.match(r.headers.get('cache-control'), /no-store/)
  assert.equal(
    (await page('/api/history', { cookie: cookie.replace(/\d{13}/, '9999999999999') })).status,
    401,
  )
  assert.equal(
    (await page('/api/history', { cookie: cookie.replace(/\d{13}/, '1000000000000') })).status,
    401,
  )
  const details = await page('/details', { cookie })
  assert.equal(details.headers.get('Referrer-Policy'), 'same-origin')
  assert.equal((await page('/logout', { origin: 'null', cookie }, 'POST')).status, 403)
  const logout = await page('/logout', { origin, cookie }, 'POST')
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/)
})

test('only same-origin empty POST can reach the visit handler', async () => {
  const cookie = (await login('fixture')).headers.get('set-cookie').split(';')[0]
  assert.equal((await page('/api/visit', { origin }, 'POST')).status, 401)
  assert.equal((await page('/api/visit', { origin: 'https://other.test', cookie }, 'POST')).status, 403)
  assert.equal((await page('/api/visit', { origin, cookie }, 'POST')).status, 200)
  assert.equal((await page('/api/history', { origin, cookie }, 'POST')).status, 400)
})

test('only home reads redirect to the configured share page without carrying visitor data', async () => {
  const request = (path, method = 'GET', project = 'example-share') => onRequest({
    request: new Request(origin + path, { method }),
    env: { ...env, SHARE_PROJECT: project },
  })
  for (const path of ['/', '/index.html?from=test', '/?next=https://other.test']) {
    for (const method of ['GET', 'HEAD']) {
      const res = await request(path, method)
      assert.equal(res.status, 302)
      assert.equal(res.headers.get('location'), 'https://example-share.pages.dev/#')
      assert.equal(res.headers.get('referrer-policy'), 'no-referrer')
      assert.match(res.headers.get('cache-control'), /no-store/)
      assert.equal(res.headers.has('set-cookie'), false)
    }
  }
  for (const path of ['/overview', '/details', '/login']) {
    assert.match(await (await request(path)).text(), /登录查看/)
  }
  assert.equal((await request('/message-audit')).headers.get('location'), '/login?next=/message-audit')
  assert.equal((await request('/api/status')).status, 401)
  assert.equal((await request('/', 'POST')).status, 403)
  for (const value of ['https://other.test', 'name/path', 'oas-chatbot-dashboard']) {
    assert.match(await (await request('/', 'GET', value)).text(), /登录查看工作台/)
  }
})

test('overview, assets and telemetry require a session', async () => {
  for (const path of ['/', '/index.html', '/?from=share']) {
    const res = await page(path)
    assert.match(res.headers.get('cache-control'), /no-store/)
    const html = await res.text()
    assert.match(html, /登录查看工作台/)
    assert.doesNotMatch(html, /tel:|公开概览|overview.js/)
  }
  const responseHome = await login('fixture', origin, '/login?next=/')
  assert.equal(responseHome.headers.get('location'), '/overview')
  const homeCookie = responseHome.headers.get('set-cookie').split(';')[0]
  for (const path of ['/charts.js', '/panel.css', '/api/summary', '/api/status']) {
    const result = await page(path, { cookie: homeCookie })
    assert.equal(result.status, 200)
    assert.match(result.headers.get('cache-control'), /no-store/)
  }
  assert.match(await (await page('/overview', { cookie: homeCookie })).text(), /id="evaluation"/)
  for (const path of [
    '/overview.css', '/overview.js', '/charts.js', '/panel.css', '/panel.js',
    '/api/doc-checks', '/doc-checks.js', '/doc-clock.js', '/api/status?hours=24', '/api/summary',
    '/api/mango-audit',
    '/message-audit.js',
    '/mango-auto-test.js',
    '/card-images.json', '/card-images/UB-10.json', '/card-preview.js', '/card-preview.css',
    '/lib/answer-diagnostics.js',
    '/message-audit.css',
    '/card-lab',
    '/card-lab.js',
    '/card-lab.css',
    '/data.js?x=1',
    '/mango-inventory.md',
    '/api/history?hours=720',
    '/details/',
    '/private',
    '/overview.js.map',
  ]) {
    assert.equal((await page(path)).status, 401)
  }
  assert.equal((await page('/api/visit', { origin }, 'POST', 'data')).status, 400)
  const response = await login('fixture')
  assert.equal(response.headers.get('location'), '/details')
  const cookie = response.headers.get('set-cookie').split(';')[0]
  assert.doesNotMatch(privateAssets.get('/details')[1], /card-lab|卡片模拟器/)
  for (const path of ['/card-lab', '/card-lab.js', '/card-lab.css']) {
    assert.equal((await page(path, { cookie })).status, 404)
  }
  for (const [path, [type, body]] of privateAssets) {
    const r = await page(path, { cookie })
    assert.ok(r.headers.get('content-type').startsWith(type))
    assert.match(r.headers.get('cache-control'), /no-store/)
    assert.equal(await r.text(), body)
  }
})
test('reports filter unexpected fields even when signed in', () => {
  const report = JSON.stringify({
    image: { status: 'ok', ms: 10, code: 'secret', key: 'secret' },
    extra: { status: 'ok' },
    portal: { status: 'fail' },
  })
  assert.deepEqual(summarize({ started: 1, report }, 'uat'), {
    started: 1,
    passed: 1,
    failed: 0,
    partial: 0, tested: 1, untested: 13,
    total: 14,
  })
  assert.deepEqual(summarize({ started: 1, report }, 'production'), {
    started: 1,
    passed: 1,
    failed: 1,
    partial: 0, tested: 2, untested: 20,
    total: 22,
  })
  assert.deepEqual(cleanReport(report, 'uat'), { image: { status: 'ok', ms: 10 } })
  assert.equal(summarize(null, 'uat'), null)
})
test('audit login keeps its destination through retries and expired sessions', async () => {
  db.exec('DELETE FROM dashboard_limits')
  const path = '/message-audit'
  const entry = await page(path)
  const action = entry.headers.get('location')
  assert.equal(action, '/login?next=/message-audit')
  assert.equal((await page(path, {}, 'HEAD')).status, 303)
  const retry = await login('bad', origin, action)
  assert.equal(retry.status, 401)
  for (const form of [await page(action), retry]) {
    const html = await form.text()
    assert.ok(html.includes('action="' + action + '"'))
    assert.match(html, /登录查看消息审计/)
  }
  const result = await login('fixture', origin, action)
  assert.equal(result.status, 303)
  assert.equal(result.headers.get('location'), path)
  const cookie = result.headers.get('set-cookie').split(';')[0]
  assert.equal((await page(action, { cookie })).headers.get('location'), path)
  assert.match(await (await page(path, { cookie })).text(), /id="lookup"/)
  const expired = cookie.replace(/\d{13}/, '1000000000000')
  assert.equal((await page(path, { cookie: expired })).headers.get('location'), action)
  for (const next of ['//other.test', 'https://other.test', '/message-audit%0a', '/api/history']) {
    const response = await login('fixture', origin, '/login?next=' + next)
    assert.equal(response.headers.get('location'), '/details')
  }
})
test('rate limits login and visit independently', async () => {
  db.exec('DELETE FROM dashboard_limits')
  const cookie = (await login('fixture')).headers.get('set-cookie').split(';')[0]
  db.exec('DELETE FROM dashboard_limits')
  for (let i = 0; i < 10; i++) assert.equal((await login('bad')).status, 401)
  assert.equal((await login('bad')).status, 429)
  for (let i = 0; i < 60; i++) assert.equal((await page('/api/visit', { origin, cookie }, 'POST')).status, 200)
  assert.equal((await page('/api/visit', { origin, cookie }, 'POST')).status, 429)
})

import { onRequestGet as statusTimeline } from '../functions/api/status.js'
test('signed-in overview only returns bounded status and coarse timing', async () => {
  db.exec('DELETE FROM dashboard_limits')
  const cookie = (await login('fixture')).headers.get('set-cookie').split(';')[0]
  const now = Date.now()
  const report = JSON.stringify({
    model: { status: 'fail', code: 'auth', ms: 1311 },
    project: { status: 'fail', code: 'duplicate' },
    other: { status: 'ok', token: 'secret' },
  })
  db.prepare('INSERT INTO checks VALUES (?,?,?,?)').run(now, now + 3501, 'mac', report)
  const call = async (query) =>
    onRequest({
      request: new Request(origin + '/api/status?' + query, { headers: { cookie } }),
      env,
      next: () =>
        statusTimeline({
          request: new Request(origin + '/api/status?' + query),
          env: {
            HEALTH: {
              prepare: (sql) => ({
                bind: (...args) => ({ all: () => HEALTH.prepare(sql).bind(...args)() }),
              }),
            },
          },
        }),
    })
  const r = await call('hours=24&environment=uat')
  const start = Math.floor(now / 60000) * 60000
  assert.deepEqual(await r.json(), [
    {
      started: start,
      finished: start + 3500,
      report: { model: { status: 'fail', ms: 1300 }, project: { status: 'partial' } },
    },
  ])
  assert.deepEqual(await (await call('environment=production')).json(), [])
  assert.equal((await call('hours=900')).status, 400)
  assert.equal((await call('environment=unknown')).status, 400)
})

test('trial requires same origin and a session, rejects recipient data and limits requests', async () => {
  const path = '/api/mango-trial'
  db.exec('DELETE FROM dashboard_limits')
  const cookie = (await login('fixture')).headers.get('set-cookie').split(';')[0]
  const post = (body, custom = {}) =>
    page(
      path,
      { cookie, origin, 'content-length': String(Buffer.byteLength(body)), ...custom },
      'POST',
      body,
    )
  assert.equal((await post('hello', { cookie: '' })).status, 401)
  assert.equal((await post('hello', { origin: 'https://other.test' })).status, 403)
  assert.equal((await post('13900000000')).status, 400)
  assert.equal((await post('x'.repeat(301))).status, 400)
  for (let i = 0; i < 8; i++) assert.equal((await post('hello')).status, 503)
  assert.equal((await post('hello')).status, 429)
  const html = await (await page('/message-audit', { cookie })).text()
  assert.match(html, /id="trial-input"/)
  assert.match(html, /不下发短信/)
})

test('only the authenticated dashboard can read recent document checks', async () => {
  db.exec('DELETE FROM dashboard_limits')
  const cookie = (await login('fixture')).headers.get('set-cookie').split(';')[0]
  const res = await onRequest({
    request: new Request(origin + '/api/doc-checks?filter=all', { headers: { cookie } }),
    env: { ...env, HEALTH: { prepare: sql => ({ bind: (...args) => ({ all: () => ({ results: db.prepare(sql).all(...args) }) }) }) } },
  })
  assert.equal(res.status, 200)
  assert.match(res.headers.get('cache-control'), /no-store/)
  assert.deepEqual(await res.json(), { runs: [], latest: null, plan: [], trace: null, releases: [], next: null })
  assert.ok(privateAssets.has('/doc-clock.js'))
  assert.doesNotMatch(privateAssets.get('/')[1], /id="doc-countdown"/)
  assert.match(privateAssets.get('/details')[1], /id="doc-last"[\s\S]*id="doc-due"[\s\S]*id="doc-countdown"[\s\S]*手动同步会顺延下次计划/)
  assert.match(privateAssets.get('/details')[1], /id="doc-checks"[\s\S]*<tbody id="doc-check-log"/)
})

test('shared login can view progress but cannot read or modify admin data', async () => {
  db.exec('DELETE FROM dashboard_limits')
  const original = env.DASH_AUTH
  try {
    const auth = { ...JSON.parse(original), reader: 'tester:shared' }
    env.DASH_AUTH = JSON.stringify(auth)
    const res = await login('shared')
    assert.equal(res.status, 303)
    const cookie = res.headers.get('set-cookie').split(';')[0]
    for (const path of ['/', '/overview', '/details', '/api/status', '/api/history', '/app.js', '/panel.js'])
      assert.equal((await page(path, { cookie })).status, 200, path)
    const html = await (await page('/details', { cookie })).text()
    assert.match(html, /只读/)
    assert.match(html, /管理登录/)
    assert.doesNotMatch(html, /id="mango-auto-test"|id="auto-start"|mango-auto-test.js|id="doc-checks"|mango-inventory.md/)
    assert.equal((await page('/message-audit', { cookie })).status, 303)
    assert.equal((await page('/login?next=/message-audit', { cookie })).status, 200)
    for (const path of ['/api/mango-audit', '/message-audit.js', '/mango-auto-test.js', '/api/doc-checks',
      '/card-images.json','/mango-inventory.md','/card-images/UB-10.json']) {
      for (const method of ['GET','HEAD']) assert.equal((await page(path, { cookie }, method)).status,403,path)
    }
    for (const path of ['/api/mango-review', '/api/mango-user', '/api/mango-trial'])
      assert.equal((await page(path, {cookie,origin},'POST','test')).status,403,path)
    assert.equal((await login('shared',origin,'/login?next=/message-audit')).status,401)
    const admin = (await login('fixture')).headers.get('set-cookie').split(';')[0]
    assert.equal((await page('/message-audit', {cookie:admin})).status,200)
    assert.match(await (await page('/details',{cookie:admin})).text(),/id="auto-start"/)
    env.DASH_AUTH = original
    assert.equal((await page('/app.js',{cookie})).status,401)
    assert.equal((await page('/app.js',{cookie:admin})).status,200)
  } finally { env.DASH_AUTH = original }
})
