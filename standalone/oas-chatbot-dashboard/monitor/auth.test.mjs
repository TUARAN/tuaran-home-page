import { onRequest } from '../functions/_middleware.js'
import test from 'node:test'
import assert from 'node:assert/strict'
const origin = 'https://example.test'
const env = { DASH_AUTH: JSON.stringify({ login: 'tester:fixture', key: crypto.randomUUID() }) }
const page = (path, headers = {}, method = 'GET', body) =>
  onRequest({
    request: new Request(origin + path, { method, headers, body }),
    env,
    next: () => new Response('protected'),
  })
function login(password, from = origin) {
  const body = new URLSearchParams({ username: 'tester', password }).toString()
  return page(
    '/login',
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
  assert.equal((await onRequest({ request: new Request(origin), env: {} })).status, 503)
  assert.match(await (await page('/')).text(), /登录服务巡检看板/)
  for (const path of ['/data.js', '/api/history', '/monitor.js', '/vendor/echarts.min.js']) {
    assert.equal((await page(path)).status, 401)
  }
  assert.equal((await login('bad')).status, 401)
  assert.equal((await login('fixture', 'https://other.test')).status, 403)
})
test('host-only session validates signature, expiry, logout and cache policy', async () => {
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
  const logout = await page('/logout', { origin, cookie }, 'POST')
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/)
})

test('only same-origin authenticated POST can reach the visit handler', async () => {
  const cookie = (await login('fixture')).headers.get('set-cookie').split(';')[0]
  assert.equal((await page('/api/visit', { origin }, 'POST')).status, 401)
  assert.equal((await page('/api/visit', { origin: 'https://other.test', cookie }, 'POST')).status, 403)
  assert.equal((await page('/api/visit', { origin, cookie }, 'POST')).status, 200)
  assert.equal((await page('/api/history', { origin, cookie }, 'POST')).status, 400)
})
