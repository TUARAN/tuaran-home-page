import { loopText } from '../lib/answer-diagnostics.js'
import { postbackText } from '../lib/audit-postback.js'
import { segment, combine } from '../lib/receipt-outcome.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { summarize } from '../lib/audit-user.js'
import { createHmac, generateKeyPairSync, randomUUID, sign } from 'node:crypto'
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
test('audit uses one set of filters and a collapsed branch table separate from messages', () => {
  const assets = new Map(bundle())
  const html = assets.get('/message-audit')[1]
  const js = assets.get('/message-audit.js')[1]
  for (const field of ['decision', 'route', 'state'])
    assert.equal(html.split('name="' + field + '"').length, 2)
  assert.match(html, /<details id="branch-breakdown">[\s\S]*?<tbody id="groups"><\/tbody>/)
  assert.match(html, /<tbody id="messages"><\/tbody>/)
  assert.match(js, /const body = \$\('#messages'\)/)
  assert.match(js, /event.target.matches\('select,input\[type=date\]'\).*form.requestSubmit/)
  assert.match(html, /value="today" selected/)
  assert.match(html, /data-view="users"[\s\S]*data-view="days"/)
  assert.match(html, /id="aggregate"/)
  assert.doesNotMatch(js.slice(js.indexOf('function track('),js.indexOf("$('#all-users').onclick")),/720/)
  assert.doesNotMatch(js, /const cards = groups.map/)
})

test('intent totals cover all pages, grouping each message only once', async () => {
  const env = fixture()
  for (const route of [
    'general',
    'business_model',
    'chat_model',
    'current_unavailable',
    'net_weather',
    'net_fx',
    'net_search',
    'net_unverified',
    'net_error',
    'general_failed',
    'chat_local',
    'chat_failed',
    'model_retry',
    'business_static',
  ]) {
    const x = { ...row, route, id: randomUUID().replaceAll('-', '') }
    assert.equal((await send(env, [x])).status, 204)
    assert.equal((await send(env, [{ ...x, revision: 2 }])).status, 204)
    const { groups } = await read(env, 'route=' + route + '&before=' + (now - 1000) + ':' + x.id)
    assert.equal(groups.length, 1)
    assert.equal(groups[0].total, 1)
    assert.equal(groups[0].route, route)
  }
  assert.equal((await read(env)).groups.length, 14)
})

test('decision filters and flow count each message once across pages and revisions', async () => {
  const env = fixture()
  for (const decision of ['ignored', null, { body: 'private' }])
    assert.equal((await send(env, [{ ...row, decision }])).status, 400)
  for (const decision of ['model', 'context', 'rule', 'clarify', 'fallback']) {
    assert.equal(
      (await send(env, [{ ...row, id: randomUUID().replaceAll('-', ''), decision }])).status,
      204,
    )
  }
  await send(env, [row])
  assert.equal((await read(env, 'decision=unknown')).rows.length, 1)
  const selected = await read(env, 'decision=context&route=help&state=accepted')
  assert.equal(selected.rows.length, 1)
  assert.equal(selected.groups[0].total, 1)
  assert.equal((await read(env, 'route=help&state=accepted')).groups[0].total, 6)
  assert.deepEqual((await read(env, 'decision=context&route=help&state=failed')).groups, [])
  assert.equal((await listAudit(new URL(path + '?decision=bad'), env, {})).status, 400)
  await send(env, [{ ...row, revision: 2, decision: 'context' }])
  const data = await read(env)
  assert.equal(
    data.flow.reduce((sum, x) => sum + x.total, 0),
    6,
  )
  assert.equal(data.flow.find((x) => x.decision === 'context').total, 2)
  assert.deepEqual((await read(env, 'decision=unknown')).flow, [])
})

test('packaged ECharts renders the decision flow with conserved counts', async () => {
  const { graph, flowOption } = await import('../public/intent-flow.js')
  const { createRequire } = await import('node:module')
  const charts = createRequire(import.meta.url)('../public/vendor/echarts.min.js')
  const model = graph(
    [
      { decision: 'context', route: 'detail', state: 'delivered', total: 2 },
      { decision: 'clarify', route: 'ask', state: 'accepted', total: 3 },
      { decision: 'unknown', route: 'detail', state: 'accepted', total: 1 },
    ],
    { detail: '详情', ask: '澄清' },
    { accepted: '已受理', delivered: '已送达' },
  )
  for (const depth of [0, 1, 2, 3])
    assert.equal(
      model.data.filter((n) => n.depth === depth).reduce((sum, n) => sum + n.value, 0),
      6,
    )
  const chart = charts.init(null, null, { renderer: 'svg', ssr: true, width: 1080, height: 340 })
  try {
    chart.setOption(flowOption(model))
    const svg = chart.renderToSVGString()
    assert.match(svg, /结合上文/)
    assert.match(svg, /未记录/)
    assert.doesNotMatch(svg, /NaN|undefined/)
  } finally {
    chart.dispose()
  }
  assert.deepEqual(graph([], {}, {}), { data: [], links: [] })
})

test('user trace keeps only approved topics and scopes old and new rows by actor', async () => {
  const env = fixture()
  const phone = '139' + '0000' + '0000'
  const secret = 'b'.repeat(64)
  const lookup = createHmac('sha256', secret)
    .update('mango-lookup-v1:' + phone)
    .digest('hex')
  const actor = 'f'.repeat(32)
  const user = {
    actor,
    mask: '139****0000',
    lookup,
    incoming: summarize('想试试AI写真'),
    outgoing: summarize('推荐AI写真'),
  }
  assert.equal(user.incoming, 'AI写真')
  assert.equal(summarize('密码' + phone), '敏感内容已隐藏')
  assert.equal(summarize('套餐', true), '敏感内容已隐藏')
  for (const bad of [
    { mask: phone },
    { incoming: phone },
    { outgoing: '<script>' },
    { body: 'hello' },
    { lookup: 'oops' },
  ])
    assert.equal((await send(env, [{ ...row, user: { ...user, ...bad } }])).status, 400)
  assert.equal(
    (
      await send(env, [
        { ...row, user },
        { ...row, id: 'b'.repeat(32), user: { actor } },
        {
          ...row,
          id: 'c'.repeat(32),
          user: { ...user, actor: 'c'.repeat(32), lookup: 'd'.repeat(64) },
        },
      ])
    ).status,
    204,
  )
  const view = await read(env, 'actor=' + actor)
  assert.equal(view.summary.total, 2)
  assert.equal(view.groups[0].total, 2)
  assert.equal(view.flow[0].total, 2)
  assert.ok(!JSON.stringify(view).includes(lookup))
  const users = await read(env, 'view=users&actor=' + actor)
  assert.equal(users.breakdown[0].mask,user.mask)
  assert.equal(users.breakdown[0].total,2)
  assert.ok(!JSON.stringify(users).includes(lookup))
  assert.ok(!JSON.stringify(users).includes(phone))
  env.MANGO_AUDIT_LOOKUP_KEY = secret
  env.DASH_AUTH = JSON.stringify({ login: 'tester:fixture', key: randomUUID() })
  const origin = new URL(path).origin
  const post = (url, body, cookie = '', from = origin, type = 'text/plain') =>
    onRequest({
      env,
      request: new Request(origin + url, {
        method: 'POST',
        headers: { origin: from, cookie, 'content-type': type, 'content-length': String(body.length) },
        body,
      }),
    })
  const login = await post(
    '/login',
    'username=tester&password=fixture',
    '',
    origin,
    'application/x-www-form-urlencoded',
  )
  const cookie = login.headers.get('set-cookie').split(';')[0]
  const api = '/api/mango-user'
  assert.equal((await post(api, phone)).status, 401)
  assert.equal((await post(api, phone, cookie, 'https://other.test')).status, 403)
  const match = await post(api, phone, cookie)
  assert.match(match.headers.get('cache-control'), /no-store/)
  assert.deepEqual(await match.json(), { actors: [actor] })
  assert.deepEqual(await (await post(api, '13911110000', cookie)).json(), { actors: [] })
  assert.equal((await post(api, '0000', cookie)).status, 400)
  for (let i = 0; i < 7; i++) await post(api, phone, cookie)
  assert.equal((await post(api, phone, cookie)).status, 429)
})

test('signed safety events separate missing usage and old messages from measured zero', async () => {
  const env = fixture()
  const sid = '1'.repeat(32)
  const safety = {
    sid,
    turn: 1,
    expires: now + 600000,
    history: false,
    level: 'normal',
    risk: 'none',
    action: 'allow',
    calls: 2,
    web: 1,
    tokens: null,
  }
  const high = {
    ...safety,
    turn: 2,
    level: 'high',
    risk: 'prompt',
    action: 'deny',
    expires: null,
    calls: 0,
    web: 0,
    tokens: 0,
  }
  const loop = { turns: 2, models: [95, 110], tools: [{ ms: 90, status: 'ok' }], stop: 'done', ms: 300 }
  safety.loop = loop
  assert.equal(loopText(undefined, 0), '')
  assert.match(loopText(loop, 2), /循环 2 轮 · 模型 2 次 · 检索工具 1 次/)
  const recovered = { ...loop, retry: true, tools: [...loop.tools, ...loop.tools] }
  assert.match(loopText(recovered, 2), /自动补查后已回答/)
  assert.match(loopText({ ...loop, repair: true }, 2), /复用原资料整理引用/)
  assert.equal(loopText({ ...recovered, repair: true }, 2), "")
  assert.match(loopText({ ...loop, tools: recovered.tools }, 2), /模型主动二次检索/)
  assert.equal(loopText({ ...recovered, retry: 'private' }, 2), '')
  for (const extra of [{ turns: 0 }, { models: [90] }, { stop: 'raw error' }, { query: 'secret' },
    { tools: [{ ms: 1, status: 'ok', args: 'secret' }] }, { ms: -1 }]) {
    assert.equal((await send(env, [{ ...row, safety: { ...safety, loop: { ...loop, ...extra } } }])).status, 400)
  }
  const events = [
    { ...row, safety },
    { ...row, id: 'b'.repeat(32), route: 'safety', safety: high },
    { ...row, id: 'c'.repeat(32) },
  ]
  assert.equal((await send(env, events)).status, 204)
  const view = await read(env)
  assert.equal(view.summary.total, 3)
  assert.equal(view.summary.assessed, 2)
  assert.equal(view.summary.high, 1)
  assert.equal(view.summary.protected, 1)
  assert.equal(view.summary.sessions, 1)
  assert.equal((await read(env, 'sid=' + sid)).summary.total, 2)
  const filtered = await read(env, 'sid=' + sid + '&level=high')
  assert.equal(filtered.summary.total, 1)
  assert.equal(filtered.rows[0].safety.tokens, 0)
  assert.equal(filtered.flow[0].route, 'safety')
  assert.deepEqual((await read(env, 'level=normal')).rows[0].safety.loop, loop)
  assert.equal((await read(env, 'level=normal')).rows[0].safety.tokens, null)
  for (const patch of [
    { body: 'secret' },
    { turn: 0 },
    { level: 'bad' },
    { risk: 'privacy' },
    { calls: -1 },
    { action: 'deny' },
    { sid: 'free text' },
    { tokens: -1 },
    { history: 'true' },
    { risk: 'constructor' },
  ]) {
    assert.equal((await send(env, [{ ...row, safety: { ...safety, ...patch } }])).status, 400)
  }
  for (const query of ['level=untrusted', 'sid=x']) {
    assert.equal((await listAudit(new URL(path + '?' + query), env, {})).status, 400)
  }
  const assets = new Map(bundle())
  assert.match(assets.get('/message-audit')[1], /安全与会话管理/)
  assert.match(assets.get('/message-audit.js')[1], /用量不完整/)
})

test('receipt revisions preserve session scope and do not count retries twice', async () => {
  const env = fixture()
  const safety = {
    sid: 'f'.repeat(32),
    turn: 1,
    expires: now + 600000,
    history: false,
    level: 'normal',
    risk: 'none',
    action: 'reset',
    calls: 0,
    web: 0,
    tokens: 0,
  }
  const msg = { ...row, route: 'reset', safety, decision: 'rule', user: { actor: 'e'.repeat(32) } }
  const delivered = { ...msg, revision: 2, state: 'delivered', channel: '5G', delivered: 234 }
  const other = {
    ...row,
    id: 'b'.repeat(32),
    route: 'safety',
    safety: {
      ...safety,
      sid: 'c'.repeat(32),
      level: 'review',
      risk: 'privacy',
      action: 'safe',
      expires: null,
    },
  }
  for (const event of [msg, delivered, msg, other]) assert.equal((await send(env, [event])).status, 204)
  const all = await read(env)
  assert.equal(all.summary.assessed, 2)
  assert.equal(all.summary.review, 1)
  const session = await read(env, 'actor=' + msg.user.actor + '&sid=' + safety.sid)
  assert.equal(session.summary.total, 1)
  assert.equal(session.summary.delivered, 1)
  assert.equal(session.rows[0].safety.action, 'reset')
  assert.equal(
    (await read(env, 'actor=' + msg.user.actor + '&sid=' + other.safety.sid)).summary.total,
    0,
  )
})

test('two receipts update one inbound message, only both count as delivered', async () => {
  const env = fixture()
  const intro = { state: 'accepted', accepted: 120, receipt: null, delivered: null }
  const card = { state: 'delivered', accepted: 191, receipt: 400, delivered: 400 }
  const pending = {
    ...row,
    kind: 'single',
    count: 1,
    channel: '5G',
    receipt: 400,
    parts: [intro, card],
  }
  assert.equal((await send(env, [pending])).status, 204)
  const partial = await read(env)
  assert.equal(partial.summary.delivered, 0)
  assert.deepEqual(partial.rows[0].parts, pending.parts)
  const done = {
    ...pending,
    revision: 2,
    state: 'delivered',
    delivered: 550,
    parts: [{ ...card, receipt: 550, delivered: 550 }, card],
  }
  for (const item of [done, pending, done]) assert.equal((await send(env, [item])).status, 204)
  const result = await read(env)
  assert.equal(result.summary.total, 1)
  assert.equal(result.summary.delivered, 1)
  assert.deepEqual(result.rows[0].parts, done.parts)
  for (const bad of [
    { ...done, delivered: 400 },
    { ...pending, state: 'delivered', delivered: 400 },
    { ...pending, parts: [intro] },
    { ...pending, parts: [{ ...intro, phone: 'private' }, card] },
    { ...pending, parts: [intro, { ...card, receipt: null }] },
  ])
    assert.equal((await send(env, [bad])).status, 400)
})
test('unconfirmed introduction leaves card unsent', async () => {
  const env = fixture()
  const intro = { state: 'unconfirmed', accepted: null, receipt: null, delivered: null }
  const parts = [intro, { ...intro, state: 'skipped' }]
  assert.equal((await send(env, [{ ...row, state: 'unconfirmed', accepted: null, parts }])).status, 204)
  assert.deepEqual((await read(env)).rows[0].parts, parts)
})

test('trial highlights only a real decision/route pair, never a receipt or synthetic count', async () => {
  const { graph, flowOption, matchesTrial } = await import('../public/intent-flow.js')
  const model = graph(
    [
      { decision: 'rule', route: 'net_weather', state: 'delivered', total: 3 },
      { decision: 'model', route: 'play', state: 'failed', total: 7 },
      { decision: 'rule', route: 'play', state: 'delivered', total: 5 },
    ],
    { net_weather: '中央气象台', play: '指定玩法' },
    { delivered: '终端已送达', failed: '失败' },
  )
  const trial = { decision: 'rule', route: 'net_weather' }
  const original = structuredClone(model)
  const full = flowOption(model).series[0]
  const active = flowOption(model, trial).series[0]
  assert.deepEqual(active.links.filter(x => x.lineStyle.color).map(x => x.target),
    ['decision:rule', 'route:net_weather'])
  assert.deepEqual(active.links.map(x => x.value), full.links.map(x => x.value))
  assert.deepEqual(active.data.filter(x => x.label.fontWeight === 700).map(x => x.name),
    ['entry:all', 'decision:rule', 'route:net_weather'])
  assert.deepEqual(model, original)
  assert.equal(matchesTrial([], trial), false)
  for (const other of [null, { ...trial, decision: 'model' }, { ...trial, route: 'unknown' }]) {
    assert.equal(matchesTrial(model.links, other), false)
    assert.deepEqual(flowOption(model, other).series[0].links, full.links)
  }
})

test('flow zoom bounds the viewport and preserves dense Sankey counts and highlighting', async () => {
  const { graph, flowLayout, flowOption } = await import('../public/intent-flow.js')
  const { createRequire } = await import('node:module')
  const charts = createRequire(import.meta.url)('../public/vendor/echarts.min.js')
  const rows = Array.from({ length: 32 }, (_, i) => ({
    decision: i % 2 ? 'model' : 'rule',
    route: 'r' + i,
    state: 'delivered',
    total: i === 0 ? 178 : 1,
  }))
  const routes = Object.fromEntries(rows.map((row, i) => [row.route, '分支' + i]))
  const model = graph(rows, routes, { delivered: '已送达' })
  const trial = { decision: 'model', route: 'r31' }
  for (const [width, height] of [[360, 740], [1150, 768], [1280, 1200]]) {
    const base = flowLayout(model.data, width, height)
    assert.ok(base.frame <= 540 && base.frame <= height * 0.6)
    for (const percent of [60, 100, 180]) {
      const layout = flowLayout(model.data, width, height, percent)
      assert.equal(layout.frame, base.frame)
      assert.ok(layout.height > 31 * layout.nodeGap + 28)
      assert.ok(layout.fontSize >= 10)
      if (percent === 180) assert.ok(layout.height > base.height && layout.width > base.width)
      const chart = charts.init(null, null, {
        renderer: 'svg', ssr: true, width: layout.width, height: layout.height,
      })
      try {
        const option = flowOption(model, trial, layout)
        chart.setOption(option)
        const svg = chart.renderToSVGString()
        assert.doesNotMatch(svg, /NaN|undefined|Infinity/)
        assert.match(svg, /进入队列\s+209/)
        assert.match(svg, /分支31\s+1/)
        assert.equal(option.series[0].links.filter(edge => edge.lineStyle.opacity === 0.78).length, 2)
      } finally {
        chart.dispose()
      }
    }
  }
  const html = new Map(bundle()).get('/message-audit')[1]
  assert.match(html, /id="flow-zoom"[^>]*hidden/)
  for (const id of ['zoom-out', 'zoom-value', 'zoom-in', 'zoom-fit', 'flow-view'])
    assert.ok(html.includes('id="' + id + '"'))
})

test('signed processing diagnostics survive delivery and reject raw error data', async () => {
  const env = fixture()
  const diagnostics = ['summary_invalid', 'retry_summary', 'recovered']
  const record = { ...row, route: 'net_search', diagnostics }
  assert.equal((await send(env, [record])).status, 204)
  assert.deepEqual((await read(env)).rows[0].diagnostics, diagnostics)
  for (const bad of [null, [], ['constructor'], ['raw message'], [['search_empty']], Array(9).fill('search_empty')])
    assert.equal((await send(env, [{ ...record, diagnostics: bad }])).status, 400)
  const assets = new Map(bundle())
  assert.ok(assets.has('/lib/answer-diagnostics.js'))
  assert.match(assets.get('/message-audit.js')[1], /diagnosticText\(result.diagnostics\)/)
})

test('bounded memory metadata survives signed ingestion without raw conversation', async () => {
  const env = fixture()
  const memory = { why: 'recall', refs: [1, 5], us: 93 }
  const safety = {
    sid: '1'.repeat(32), turn: 6, expires: now + 600000, history: true, level: 'normal',
    risk: 'none', action: 'allow', calls: 1, web: 0, tokens: null, memory,
  }
  const response = await send(env, [{ ...row, safety }])
  assert.equal(response.status, 204)
  assert.equal(response.headers.get('X-Mango-Memory'), '1')
  assert.deepEqual((await read(env)).rows[0].safety.memory, memory)
  for (const bad of [
    { why: 'private' }, { refs: [6] }, { refs: [0] }, { refs: [1, 1] }, { refs: [2, 1] },
    { us: -1 }, { us: 0.1 }, { why: 'independent' }, { raw: 'message' }, { refs: [] },
  ]) {
    assert.equal((await send(env, [{ ...row, safety: { ...safety, memory: { ...memory, ...bad } } }])).status, 400)
  }
  assert.match(new Map(bundle()).get('/message-audit.js')[1], /本地筛选/)
})


const api = { channel: 'api', status: 'accepted', elapsed: 50 }
const fail5 = { channel: '5GMessage', status: 'DeliveryImpossible', elapsed: 100 }
const webOK = { channel: 'H5Message', status: 'DeliveredToTerminal', elapsed: 180 }
const webRead = { channel: 'H5Message', status: 'MessageDisplayed', elapsed: 230 }
const phoneOK = { ...webOK, channel: '5GMessage' }
const phoneRead = { ...webRead, channel: '5GMessage' }
const unknown = { channel: '5GH5Message', status: 'OtherStatus', elapsed: 300 }

test('web read beats failed mobile, callback order and duplicate reports do not change delivery', async () => {
  const env = fixture()
  const events = [api, fail5, webOK, webRead, unknown]
  const single = combine([segment(events)])
  assert.deepEqual(single, combine([segment([...events.reverse(), webRead])]))
  assert.equal(single.state, 'web_read')
  assert.equal(single.delivered, 180)
  assert.equal(single.error, 'none')
  assert.deepEqual(single.channels, [{ mobile: 'failed', web: 'read' }])
  assert.equal((await send(env, [{ ...row, ...single }])).status, 204)
  const result = await read(env, 'state=web_read')
  assert.equal(result.summary.delivered, 1)
  assert.equal(result.summary.errors, 0)
  assert.equal(result.summary.mean, 180)
  assert.equal(result.groups[0].delivered, 1)
  assert.equal(result.flow[0].state, 'web_read')
  for (const bad of [{ channels: [{}] }, { delivered: null }, { state: 'read' },
    { channels: [{ ...single.channels[0], raw: 'sensitive' }] }, { channel: '5G' }]) {
    assert.equal((await send(env, [{ ...row, ...single, ...bad }])).status, 400)
  }
})
test('both segments required, even on different channels, read is not inferred from delivery', async () => {
  const env = fixture()
  const web = segment([api, webOK, fail5, webRead])
  const cases = [
    [web, segment([api, fail5]), 'failed', null],
    [web, segment([api]), 'accepted', null],
    [web, segment([api, webOK]), 'web', 180],
    [web, web, 'web_read', 180],
    [web, segment([api, phoneOK]), 'mixed', 180],
    [web, segment([api, phoneRead]), 'mixed_read', 230],
    [segment([api, phoneRead]), segment([api, phoneOK]), 'delivered', 230],
    [segment([api, phoneRead]), segment([api, phoneRead]), 'read', 230],
  ]
  for (const [i, [one, two, state, delivered]] of cases.entries()) {
    const r = { ...row, revision: i + 1, kind: 'single', count: 1, ...combine([one, two]) }
    assert.equal(r.state, state)
    assert.equal(r.delivered, delivered)
    assert.equal((await send(env, [r])).status, 204)
    assert.equal((await read(env)).summary.delivered, Number(delivered !== null))
  }
})
test('validation requires a documented exception and never overrides success', () => {
  const check = { ...unknown, status: 'TemplateCheckFail' }
  assert.equal(segment([api, unknown]).part.state, 'accepted')
  assert.equal(segment([api, check]).part.state, 'rejected')
  assert.equal(segment([api, webRead, check]).part.state, 'web_read')
  assert.equal(segment([api, webOK, { ...fail5, elapsed: 999 }]).part.state, 'web')
  assert.equal(segment([api, phoneOK, webRead]).part.state, 'web_read')
  assert.equal(segment([api, { ...webRead, elapsed: 140 }, webOK]).part.delivered, 180)
  assert.equal(segment([api, { ...webOK, channel: '5GH5Message' }]).part.state, 'accepted')
})

test('postback audit keeps only codes, silent events never count as deliveries', async () => {
  const env = fixture()
  const postback = { source: 'menu', type: 'reply', result: 'retired', key: 'cloud', label: 'cloud' }
  const silent = { ...row, state: 'silent', kind: 'none', route: 'postback', accepted: null, send: null, postback }
  const detail = { ...row, id: 'b'.repeat(32), postback: { source: 'card', type: 'reply', result: 'detail', label: 'detail', key: 'P12' } }
  const ok = await send(env, [silent, detail])
  assert.equal(ok.status, 204)
  assert.equal(ok.headers.get('X-Mango-Postback'), '1')
  const data = await read(env, 'state=silent')
  assert.equal(data.summary.silent, 1)
  assert.equal(data.summary.processed, 0)
  assert.equal((await read(env, 'state=silent&view=users')).breakdown[0].silent, 1)
  assert.equal(data.rows.length, 1)
  assert.equal(data.summary.accepted, 0)
  assert.equal(data.summary.errors, 0)
  assert.match(postbackText(data.rows[0].postback).detail, /云端工作.*WB云端/)
  assert.match(postbackText(detail.postback).detail, /问问详情芒果共创画室/)
  for (const bad of [{ key: 'raw text' }, { data: 'raw' }, { label: 'constructor' }, { result: 'matched' }, { type: 'action' }]) {
    assert.equal((await send(env, [{ ...silent, postback: { ...postback, ...bad } }])).status, 400)
  }
  assert.equal((await send(env, [{ ...silent, delivered: 1 }])).status, 400)
})

test('quota incident is provider-wide, bounded by recovery, and excludes ordinary failures', async () => {
  const env = fixture()
  function event(i, code) {
    return { ...row, created: now + i, id: i.toString(16).padStart(32, '0'), diagnostics: [code] }
  }
  assert.equal((await send(env, [event(1,'intent_timeout'),event(2,'model_rate')])).status,204)
  assert.equal((await read(env)).quota, null)
  await send(env, [event(3,'model_quota'),event(4,'quota_paused'),event(5,'intent_error')])
  assert.deepEqual((await read(env,'state=failed')).quota, {first:now+3,affected:2,restored:null})
  await send(env,[event(6,'quota_restored')])
  assert.deepEqual((await read(env)).quota, {first:now+3,affected:2,restored:now+6})
  await send(env,[event(7,'model_quota')])
  assert.deepEqual((await read(env)).quota, {first:now+7,affected:1,restored:null})
})
test('notice receipts do not count as delivery of the answer', async () => {
  const env = fixture()
  const progress = {started:12000, accepted:12500, delivered:13000, state:'delivered'}
  const answer = {...row, accepted:19999, progress}
  assert.equal((await send(env,[answer])).status,204)
  const {rows,summary} = await read(env)
  assert.deepEqual(rows[0].progress,progress)
  assert.equal(rows[0].delivered,null)
  assert.equal(summary.delivered,0)
  for(const bad of [{started:1},{text:'private'},{state:'unknown'},{delivered:12001}]){
    assert.equal((await send(env,[{...answer,progress:{...progress,...bad}}])).status,400)
  }
})

test('Beijing day boundaries, selected user and filters apply to both grouping axes', async t => {
  const env = fixture()
  const midnight = Date.parse('2026-12-28T16:00:00Z')
  t.mock.method(Date, 'now', () => midnight + 3600000)
  const actor = 'e'.repeat(32)
  const entries = [-1,0,2,3].map((offset,i) => ({
    ...row, created:midnight+offset, id:String(i).repeat(32),
    ...(i===3 ? {process:null} : {user:{actor}}),
  }))
  assert.equal((await send(env,entries)).status,204)
  const today = await read(env,'hours=today&view=users')
  assert.equal(today.summary.total,3)
  assert.equal(today.summary.users,1)
  assert.equal(today.summary.processed,2)
  assert.deepEqual(today.breakdown.map(x=>[x.actor,x.total]),[[actor,2],[null,1]])
  assert.equal((await read(env,'hours=yesterday')).summary.total,1)
  assert.equal((await read(env,'hours=24')).summary.total,4)
  const params = 'hours=custom&from=2026-12-28&to=2026-12-29&actor='+actor+'&route=help'
  const days = await read(env,params+'&view=days')
  assert.deepEqual(days.breakdown.map(x=>[x.date,x.total]),[['2026-12-29',2],['2026-12-28',1]])
  assert.equal((await read(env,params)).rows.length,days.summary.total)
  assert.equal((await read(env,params+'&state=failed')).summary.total,0)
  assert.equal((await read(env,params.replace('to=2026-12-29','to=2026-12-28'))).summary.total,1)
  for (const query of ['view=days&before=-1','view=phones','hours=custom','hours=custom&from=2026-11-31&to=2026-12-29',
    'hours=custom&from=2026-12-29&to=2026-12-28','hours=custom&from=2026-12-01&to=2026-12-30']) {
    assert.equal((await listAudit(new URL(path+'?'+query),env,{})).status,400)
  }
})
test('user totals and masking are independent of 50-row pages', async () => {
  const env = fixture()
  const entries = Array.from({length:60},(_,i)=>({
    ...row, id:i.toString(16).padStart(32,'0'),
    user:{actor:(i%55).toString(16).padStart(32,'0')},
  }))
  for (const batch of [entries.slice(0,30),entries.slice(30)]) assert.equal((await send(env,batch)).status,204)
  const a=await read(env,'view=users')
  assert.equal(a.breakdown.length,50)
  assert.equal(a.breakdown[0].total,2)
  assert.equal(a.summary.users,55)
  const b=await read(env,'view=users&before='+a.next)
  assert.equal(b.next,null)
  assert.deepEqual(a.summary,b.summary)
  assert.equal(new Set([...a.breakdown,...b.breakdown].map(x=>x.actor)).size,55)
  assert.equal([...a.breakdown,...b.breakdown].reduce((n,x)=>n+x.total,0),60)
})

test('review is private, closed-schema, independent of receipts and filtered before pagination',async()=>{
 const env=fixture()
 env.DASH_AUTH=JSON.stringify({login:'tester:fixture',key:randomUUID()})
 const origin=new URL(path).origin
 const post=(url,body,cookie='',from=origin,type='application/json')=>onRequest({env,request:new Request(origin+url,{method:'POST',headers:{origin:from,cookie,'content-type':type,'content-length':String(body.length)},body})})
 const api='/api/mango-review'
 const payload=JSON.stringify({id:row.id,labels:[1,null,0,null]})
 const login=await post('/login','username=tester&password=fixture','',origin,'application/x-www-form-urlencoded')
 const cookie=login.headers.get('set-cookie').split(';')[0]
 assert.equal((await post(api,payload)).status,401)
 assert.equal((await post(api,payload,cookie,'https://other.test')).status,403)
 assert.equal((await post(api,payload,cookie)).status,404)
 assert.equal((await post(api,payload.replace('null','"private"'),cookie)).status,400)
 const samples=Array.from({length:60},(_,i)=>({...row,id:String(i+1).padStart(32,'0'),accepted:200+i,created:now-i}))
 assert.equal((await send(env,[row,...samples.slice(0,30)])).status,204)
 assert.equal((await send(env,samples.slice(30))).status,204)
 assert.equal((await post(api,payload,cookie)).status,204)
 assert.equal((await send(env,[{...row,revision:2}])).status,204)
 const data=await read(env)
 assert.equal(data.quality.samples,61)
 assert.equal(data.quality.p95,256)
 assert.equal(data.quality.effective,1)
 assert.equal(data.quality.followup,null)
 assert.equal(data.quality.avoidable,0)
 assert.equal(data.quality.avgCalls,null)
 assert.deepEqual(data.rows.find(x=>x.id===row.id).labels,[1,null,0,null])
 assert.equal((await read(env,'route=net_search')).quality.samples,0)
 assert.equal((await post(api,payload.replace('[1,','[0,'),cookie)).status,204)
 assert.equal((await read(env)).quality.effective,0)
})
