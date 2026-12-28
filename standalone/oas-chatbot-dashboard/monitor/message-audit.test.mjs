import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { onRequest } from '../functions/_middleware.js'
import { listAudit } from '../lib/message-audit.js'
import { bundle } from '../package-assets.mjs'
const path = 'https://example.test/api/mango-audit'
const { privateKey, publicKey } = generateKeyPairSync('ed25519')
function fixture() {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
  return {
    MANGO_AUDIT_PUBLIC_KEY: publicKey.export({ format: 'jwk' }).x,
    HEALTH: {
      prepare: (sql) => ({
        bind:
          (...args) =>
          () => ({ results: db.prepare(sql).all(...args) }),
      }),
      batch: async (statements) => statements.map((q) => q()),
    },
  }
}
const now = Date.now()
const row = {
  id: 'a'.repeat(32),
  created: now,
  revision: 1,
  state: 'accepted',
  route: 'help',
  kind: 'text',
  count: 0,
  channel: 'none',
  queue: 1,
  process: 2,
  classify: null,
  send: 188,
  accepted: 191,
  delivered: null,
  receipt: null,
  error: 'none',
}
function send(env, rows, ts = Date.now(), change = false) {
  const raw = JSON.stringify(rows)
  const sig = sign(null, Buffer.from('mango-audit-v1\n' + ts + '\n' + raw), privateKey).toString(
    'base64url',
  )
  const body = raw + (change ? ' ' : '')
  return onRequest({
    request: new Request(path, {
      method: 'POST',
      body,
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': String(Buffer.byteLength(body)),
        'x-audit-time': String(ts),
        'x-audit-signature': sig,
      },
    }),
    env,
  })
}
const read = (env, params = '') =>
  listAudit(new URL(path + '?' + params), env, {}).then((r) => r.json())
test('audit ingestion rejects unsigned, stale, altered and unapproved fields', async () => {
  const env = fixture()
  assert.equal((await onRequest({ request: new Request(path, { method: 'POST' }), env })).status, 403)
  assert.equal((await send(env, [row], now - 400000)).status, 403)
  assert.equal((await send(env, [row], now, true)).status, 403)
  for (const bad of [
    { body: 'private' },
    { id: '123' },
    { channel: 'raw' },
    { queue: -1 },
    { state: 'delivered' },
    { route: 'untrusted' },
    { error: 'unfiltered' },
  ])
    assert.equal((await send(env, [row, { ...row, ...bad }])).status, 400)
  assert.equal((await read(env)).summary.total, 0)
})
test('out-of-order retries do not overwrite terminal state or count missing times as zero', async () => {
  const env = fixture()
  const delivered = {
    ...row,
    revision: 3,
    state: 'delivered',
    delivered: 1971,
    receipt: 1971,
    channel: '5G',
  }
  const old = { ...row, id: 'b'.repeat(32), accepted: null, route: 'unknown', kind: 'unknown' }
  for (const rows of [[row, old], [delivered], [delivered], [row]])
    assert.equal((await send(env, rows)).status, 204)
  const { summary, rows } = await read(env)
  assert.equal(summary.total, 2)
  assert.equal(summary.accepted, 2)
  assert.equal(summary.mean, 1971)
  assert.equal(summary.apiMean, 191)
  assert.equal(summary.delivered, 1)
  assert.equal(rows[1].state, 'delivered')
  assert.equal((await read(env, 'state=delivered&route=help&kind=text&id=aaaa')).rows.length, 1)
  assert.equal((await listAudit(new URL(path + '?state=invalid'), env, {})).status, 400)
})
test('stable pagination with matching timestamps and private page assets', async () => {
  const env = fixture()
  for (let j = 0; j < 2; j++)
    await send(
      env,
      Array.from({ length: 30 }, (_, i) => ({
        ...row,
        id: (j * 30 + i).toString(16).padStart(32, '0'),
      })),
    )
  const a = await read(env),
    b = await read(env, 'before=' + a.next)
  assert.equal(a.rows.length, 50)
  assert.deepEqual(a.flow, b.flow)
  assert.equal(a.flow[0].total, 60)
  assert.equal(new Set([...a.rows, ...b.rows].map((x) => x.id)).size, 60)
  assert.equal(b.next, null)
  const assets = new Map(bundle())
  assert.ok(assets.get('/details')[1].includes('href="/message-audit"'))
  assert.ok(assets.get('/message-audit')[1].includes('消息审计'))
})
test('intent totals cover all pages, grouping each message only once', async () => {
  const env = fixture()
  for (const route of ['general','business_model','chat_model','current_unavailable','general_failed','chat_local','chat_failed','model_retry','business_static']) {
    const x = { ...row, route, id: randomUUID().replaceAll('-', '') }
    assert.equal((await send(env, [x])).status, 204)
    assert.equal((await send(env, [{ ...x, revision: 2 }])).status, 204)
    const { groups } = await read(env, 'route=' + route + '&before=' + (now - 1000) + ':' + x.id)
    assert.equal(groups.length, 1)
    assert.equal(groups[0].total, 1)
    assert.equal(groups[0].route, route)
  }
  assert.equal((await read(env)).groups.length, 9)
})

test('decision filters and flow count each message once across pages and revisions', async () => {
  const env = fixture()
  for (const decision of ['ignored', null, { body: 'private' }])
    assert.equal((await send(env, [{ ...row, decision }])).status, 400)
  for (const decision of ['model', 'context', 'rule', 'clarify', 'fallback']) {
    assert.equal((await send(env, [{ ...row, id: randomUUID().replaceAll('-', ''), decision }])).status, 204)
  }
  await send(env, [row])
  assert.equal((await read(env, 'decision=unknown')).rows.length, 1)
  assert.equal((await read(env, 'decision=context&route=help')).rows.length, 1)
  assert.equal((await listAudit(new URL(path + '?decision=bad'), env, {})).status, 400)
  await send(env, [{...row, revision: 2, decision: 'context'}])
  const data = await read(env)
  assert.equal(data.flow.reduce((sum, x) => sum + x.total, 0), 6)
  assert.equal(data.flow.find(x => x.decision === 'context').total, 2)
  assert.deepEqual((await read(env, 'decision=unknown')).flow, [])
})

test('packaged ECharts renders the decision flow with conserved counts', async () => {
  const { graph, flowOption } = await import('../public/intent-flow.js')
  const { createRequire } = await import('node:module')
  const charts = createRequire(import.meta.url)('../public/vendor/echarts.min.js')
  const model = graph([
    {decision:'context',route:'detail',state:'delivered',total:2},
    {decision:'clarify',route:'ask',state:'accepted',total:3},
    {decision:'unknown',route:'detail',state:'accepted',total:1},
  ], {detail:'详情',ask:'澄清'}, {accepted:'已受理',delivered:'已送达'})
  for (const depth of [0,1,2,3])
    assert.equal(model.data.filter(n=>n.depth===depth).reduce((sum,n)=>sum+n.value,0),6)
  const chart = charts.init(null, null, {renderer:'svg',ssr:true,width:1080,height:340})
  try {
    chart.setOption(flowOption(model))
    const svg = chart.renderToSVGString()
    assert.match(svg, /结合上文/)
    assert.match(svg, /未记录/)
    assert.doesNotMatch(svg, /NaN|undefined/)
  } finally { chart.dispose() }
  assert.deepEqual(graph([], {}, {}), {data:[],links:[]})
})
