import assert from 'node:assert/strict'
import test from 'node:test'
import { decode } from './mcp.mjs'
import { overwrite, reason, collect } from './probes.mjs'
import { run } from './worker.mjs'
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

test('duplicate delivery does not repeat the probe', async () => {
  const db = { prepare: () => ({ bind: () => ({ run: async () => ({ meta: { changes: 0 } }) }) }) }
  await run(db, {}, 123, () => assert.fail())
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
