import assert from 'node:assert/strict'
import test from 'node:test'
import { decode } from './mcp.mjs'
import { overwrite, reason, collect } from './probes.mjs'
import { onRequestGet } from '../functions/api/history.js'

test('MCP supports SSE without trailing newline, notifications and JSON', async () => {
  const data = '{"id":1,"result":{"ok":true}}'
  for (const s of ['event: message\ndata: ' + data, 'data: {}\r\n\r\ndata:' + data + '\n\n', data]) {
    const r = new Response(s, {
      headers: { 'content-type': s === data ? 'application/json' : 'text/event-stream' },
    })
    assert.deepEqual(await decode(r, 1), { ok: true })
  }
})

test('custom and fact updates keep ID and clean up after recall failure', async () => {
  for (const kind of ['custom', 'fact']) {
    let rows = [{ content: 'baseline', memoryId: 'keep' }]
    const api = async (path, body) => {
      if (!body) return { list: rows.slice() }
      if (path.endsWith('/delete')) {
        assert.equal(body.memoryId, 'new')
        rows = rows.filter((x) => x.memoryId !== 'new')
      } else if (body.memoryId) {
        assert.equal(body.memoryId, 'new')
        rows[1] = { ...body }
      } else rows.push({ memoryId: 'new', content: body.content ?? body.messages[0].content })
    }
    await overwrite(
      kind,
      api,
      async () => rows,
      async () => {},
    )
    await assert.rejects(
      overwrite(
        kind,
        api,
        async () => [],
        async () => {},
      ),
      /pending/,
    )
    assert.deepEqual(rows, [{ content: 'baseline', memoryId: 'keep' }])
  }
})

test('stale markers stop writes and errors are never copied', async () => {
  await assert.rejects(
    overwrite('custom', async () => ({ list: [{ content: 'OASPROBE123' }] })),
    /stale/,
  )
  assert.equal(reason(Error('private text')), 'network')
  const report = await collect({ UAT_URL: 'https://oasrt-test.139.com/test/' }, async () => {
    throw Error('private text')
  })
  assert.equal(report.image.status, 'fail')
  assert.equal(report.model, undefined)
  assert.ok(!JSON.stringify(report).includes('private'))
})

test('history allows fixed ranges and represents incomplete runs', async () => {
  const env = {
    HEALTH: {
      prepare: () => ({
        bind: () => ({ all: async () => ({ results: [{ started: 1, finished: null, report: null }] }) }),
      }),
    },
  }
  const call = (hours) =>
    onRequestGet({ env, request: { url: 'https://example.com/api/history?hours=' + hours } })
  assert.equal((await call(999)).status, 400)
  assert.deepEqual((await (await call(24)).json())[0].report, {})
})

test('production follows only same-origin public assets without credentials', async () => {
  const { collectProduction } = await import('./probes.mjs')
  const calls = []
  const report = await collectProduction(async (url, options) => {
    calls.push([url, options.redirect, options.headers])
    if (url.endsWith('.css')) return new Response('body{}', { headers: { 'content-type': 'text/css' } })
    return new Response('智能体平台<script src="https://other.test/assets/a.js"></script><link href="./assets/a.css">', {
      headers: { 'content-type': 'text/html' },
    })
  })
  assert.deepEqual(calls, [
    ['https://oas.139.com/', 'manual', undefined],
    ['https://oas.139.com/assets/a.css', 'manual', undefined],
  ])
  assert.equal(report.script.status, 'fail')
  assert.equal(report.style.status, 'ok')
  const failed = await collectProduction(async () => new Response('private', { status: 503 }))
  assert.equal(failed.portal.code, 'http503')
  assert.deepEqual(Object.keys(failed), ['portal'])
})

test('history defaults to legacy UAT sources and isolates production', async () => {
  let sources
  const env = { HEALTH: { prepare: () => ({
    bind: (...args) => {
      sources = args.slice(0, -1)
      return { all: async () => ({ results: [] }) }
    },
  }) } }
  const call = query => onRequestGet({ env, request: { url: 'https://example.com/api/history' + query } })
  await call('')
  assert.deepEqual(sources, ['local', 'mac'])
  await call('?environment=production')
  assert.deepEqual(sources, ['mac-prod'])
  assert.equal((await call('?environment=other')).status, 400)
})

test('UAT direct model uses its own key even when the app login fails', async () => {
  const env = { UAT_URL: 'https://oasrt-test.139.com/test/', UAT_MODEL_KEY: 'fixture-only' }
  const targets = []
  const report = await collect(env, async (url, body, headers) => {
    if (JSON.stringify(headers || {}).includes(env.UAT_MODEL_KEY)) {
      targets.push(url)
      assert.equal(body.model, 'GLM-5.3')
      assert.equal(headers.authorization, 'Bearer fixture-only')
      return Response.json({ choices: [{ message: { content: 'UAT-OK' } }] })
    }
    throw Error('auth')
  })
  assert.deepEqual(targets, ['https://vctest.cmccsign.com/cmato-api/v1/chat/completions'])
  assert.equal(report.directModel.status, 'ok')
  assert.equal(report.login.status, 'fail')
  assert.equal(report.model, undefined)
  assert.doesNotMatch(JSON.stringify(report), /fixture-only|UAT-OK/)
})
