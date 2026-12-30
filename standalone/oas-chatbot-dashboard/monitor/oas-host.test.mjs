import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openStore } from '../oas/storage.mjs'
import { dashboard, prefix, mountLinks } from '../oas/server.mjs'
import { privateAssets } from '../lib/assets.js'
import { bundle } from '../package-assets.mjs'

test('OAS persists history across restarts and rolls back failed batches', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'oas-db-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'history.sqlite')
  const db = openStore(path)
  const insert = db.prepare('INSERT INTO mango_doc_checks VALUES (?,?)')
  assert.throws(() => db.batch([insert.bind(1, '{}'), insert.bind(1, '{}')]))
  assert.equal(db.prepare('SELECT started FROM mango_doc_checks').first('started'), null)
  db.batch([insert.bind(2, '{}')])
  db.close()
  const reopened = openStore(path)
  assert.equal(reopened.prepare('SELECT started FROM mango_doc_checks').first('started'), 2)
  reopened.close()
})

test('OAS HTTP adapter protects assets, audit, history, previews and login', async (t) => {
  for (const [name, asset] of bundle()) privateAssets.set(name, asset)
  const origin = 'https://dashboard.example'
  const HEALTH = openStore(':memory:')
  const server = createServer(
    dashboard(origin, {
      HEALTH,
      REPORT_KEY: 'a'.repeat(64),
      DASH_AUTH: JSON.stringify({ reader: 'test:read', login: 'test:test', key: 'x'.repeat(40) }),
    }),
  )
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    HEALTH.close()
  })
  const get = (path, options) =>
    fetch('http://127.0.0.1:' + server.address().port + prefix + path, {
      redirect: 'manual',
      ...options,
    })
  assert.equal((await get('/api/mango-audit')).status, 401)
  assert.equal((await get('/api/mango-audit', { method: 'POST', body: '{}' })).status, 403)
  assert.equal((await get('/doc-clock.js')).status, 401)
  const post = { method: 'POST', body: new URLSearchParams({ username: 'test', password: 'test' }) }
  assert.equal((await get('/login', post)).status, 403)
  const login = await get('/login', { ...post, headers: { origin } })
  assert.equal(login.status, 303)
  assert.equal(login.headers.get('location'), prefix + '/details')
  assert.match(await (await get('/details')).text(), /action="\/api\/dashboard\/login"/)
  assert.match(mountLinks(privateAssets.get('/message-audit.js')[1]), /from '.\/lib\/audit-postback.js'/)
  assert.match(mountLinks(privateAssets.get('/doc-checks.js')[1]), /\/api\/dashboard\/api\/doc-checks/)
  const headers = { cookie: login.headers.get('set-cookie').split(';')[0], origin }
  const approval = '/api/doc-approval'
  assert.equal((await get(approval)).status, 401)
  assert.equal((await get(approval, { headers })).status, 200)
  assert.equal(
    (await get(approval, { method: 'POST', headers: { ...headers, origin: 'https://other.example' } }))
      .status,
    403,
  )
  const sync = '/api/doc-sync'
  assert.equal((await get(sync)).status, 401)
  const reader = await get('/login', {
    ...post,
    headers: { origin },
    body: new URLSearchParams({ username: 'test', password: 'read' }),
  })
  const cookie = reader.headers.get('set-cookie').split(';')[0]
  assert.equal((await get(sync, { method: 'POST', headers: { cookie, origin } })).status, 403)
  assert.equal((await get(approval, { headers: { cookie, origin } })).status, 403)
  assert.equal((await get(approval, { method: 'POST', headers: { cookie, origin } })).status, 403)
  assert.equal(
    (await get(sync, { method: 'POST', headers: { ...headers, origin: 'https://other.example' } }))
      .status,
    403,
  )
  assert.equal((await get(sync, { method: 'POST', headers })).status, 503)
  const { createHmac } = await import('node:crypto')
  const poll = async (command = 'poll', run) => {
    const body = JSON.stringify({ source: 'doc-worker', sent: Date.now(), command, run })
    const signature = createHmac('sha256', 'a'.repeat(64)).update(body).digest('hex')
    return (
      await get('/api/doc-worker', {
        method: 'POST',
        headers: { 'x-report-signature': signature },
        body,
      })
    ).json()
  }
  assert.equal((await get('/api/doc-worker', { method: 'POST', body: '{}' })).status, 403)
  HEALTH.prepare("INSERT INTO mango_doc_checks VALUES(?, '{}')").bind(Date.now()).all()
  // Schedule was initialized before the worker first connected.
  HEALTH.prepare('UPDATE doc_schedule SET due=?')
    .bind(Date.now() + 300000)
    .all()
  assert.equal((await poll()).job, null)
  assert.equal((await get(sync, { method: 'POST', headers })).status, 202)
  const { job } = await poll()
  assert.equal(job.trigger, 'manual')
  assert.equal((await (await get(sync, { headers })).json()).due, job.started + 7200000)
  assert.equal((await poll()).job, null)
  const token = '7'.repeat(64)
  const report = {
    biz: { state: 'review', base: 'old', version: 'new', changes: ['B1 答案'] },
    play: { state: 'same' },
  }
  const body = JSON.stringify({ source: 'docs', started: job.started, sent: Date.now(), report })
  const signature = createHmac('sha256', 'a'.repeat(64)).update(body).digest('hex')
  assert.equal(
    (await get('/api/report', { method: 'POST', headers: { 'x-report-signature': signature }, body }))
      .status,
    204,
  )
  assert.equal((await poll('claim', { token })).task, null)
  const {
    items: [{ id, revision }],
  } = await (await get(approval, { headers })).json()
  const approve = () =>
    get(approval, {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ id, revision, action: 'approve' }),
    })
  assert.equal((await approve()).status, 200)
  assert.equal((await approve()).status, 409)
  assert.equal((await poll('claim', { token })).task.mode, 'manual')
  assert.equal((await poll('progress', { token, id, state: 'testing' })).task.state, 'testing')
  assert.doesNotMatch(await (await get(approval, { headers })).text(), new RegExp(token))
  for (const path of [
    '/',
    '/details',
    '/message-audit',
    '/api/history',
    '/api/status',
    '/api/summary',
    '/api/doc-checks?filter=published',
    '/api/mango-audit',
    '/doc-clock.js',
    '/mango-auto-test.js',
  ]) {
    const result = await get(path, { headers })
    assert.equal(result.status, 200, path)
    assert.match(result.headers.get('cache-control'), /no-store/)
  }
  assert.equal((await get('/api/visit', { headers, method: 'POST' })).status, 200)
  assert.equal((await get('/card-lab', { headers })).status, 404)
  assert.equal((await get('/data/config.json', { headers })).status, 404)
})

test('only signed reports reach OAS, repeated uploads stay idempotent', async (t) => {
  const { createHmac } = await import('node:crypto')
  const HEALTH = openStore(':memory:')
  const REPORT_KEY = 'a'.repeat(64)
  const server = createServer(dashboard('https://dashboard.example', { HEALTH, REPORT_KEY }))
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    HEALTH.close()
  })
  const endpoint = 'http://127.0.0.1:' + server.address().port + prefix + '/api/report'
  const now = Date.now()
  async function send(entry, key = REPORT_KEY) {
    const body = JSON.stringify({ sent: now, started: now - 1000, finished: now, report: {}, ...entry })
    const mac = createHmac('sha256', key).update(body).digest('hex')
    return (await fetch(endpoint, { method: 'POST', headers: { 'X-Report-Signature': mac }, body }))
      .status
  }
  assert.equal(await send({ source: 'mac' }, 'bad'), 403)
  assert.equal(await send({ source: 'mac', sent: now - 360000 }), 400)
  assert.equal(await send({ source: 'unknown' }), 400)
  assert.equal(await send({ source: 'mac-prod' }), 204)
  assert.equal(await send({ source: 'mac-prod' }), 204)
  assert.equal(HEALTH.prepare('select count(*) as n from checks').first('n'), 1)
  assert.equal(
    await send({ source: 'docs', report: { biz: { state: 'same' }, play: { state: 'review' } } }),
    204,
  )
  assert.equal(HEALTH.prepare('select count(*) as n from mango_doc_checks').first('n'), 1)
})

test('old addresses go straight to OAS without queries, POST bodies or API forwarding', async () => {
  const { redirect } = await import('../oas/redirect.mjs')
  const to = 'https://oas-example.oas.139.com'
  const old = (path, method = 'GET') =>
    redirect(new Request('https://old.example' + path, { method }), to)
  for (const path of ['/', '/details', '/overview', '/message-audit']) {
    const r = old(path + '?next=https://other.example')
    assert.equal(r.status, 302)
    assert.equal(r.headers.get('location'), to + '/api/dashboard' + path)
    assert.equal(r.headers.get('referrer-policy'), 'no-referrer')
  }
  assert.equal(old('/login', 'POST').status, 410)
  assert.equal(old('/api/mango-audit', 'POST').status, 410)
  assert.equal(old('/api/history').status, 410)
  assert.equal(redirect(new Request('https://old.example'), 'https://other.example').status, 503)
})

test('migration preserves history and rejects duplicate snapshots atomically', async (t) => {
  const { restore } = await import('../oas/import.mjs')
  const store = openStore(':memory:')
  t.after(() => store.close())
  const data = {
    checks: [[1, 2, 'mac', '{}']],
    mango_doc_checks: [[2, '{}']],
    mango_audit: [['example', 3, 1, 'silent', 'chat', 'text', null, null, '{}']],
    mango_review: [['example', 1, 0, null, null]],
    dashboard_visits: [['example.org', 'all', 'visitor', 2]],
  }
  restore(store, data)
  assert.equal(store.prepare('select effective from mango_review').first('effective'), 1)
  assert.throws(() => restore(store, { ...data, checks: [[4, 5, 'mac', '{}']] }))
  assert.equal(store.prepare('select count(*) as n from checks').first('n'), 1)
})
