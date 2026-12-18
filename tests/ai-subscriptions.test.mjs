import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { blank, monthlyTotals, validRows } from '../lib/admin/aiSubscriptions.js'
import { handleLedger } from '../lib/admin/aiSubscriptionStore.js'

const row = { ...blank, name: '示例', amount: '12' }
test('分币种折算，排除余额、过期、未知与未开始，保留零金额', () => {
  assert.deepEqual(monthlyTotals([row, { ...row, kind: 'yearly', currency: 'HKD' },
    { ...row, kind: 'balance' }, { ...row, amount: '' }, { ...row, kind: 'unknown' },
    { ...row, start: '2027-01-01' }, { ...row, end: '2025-01-01' }, { ...row, amount: '0', currency: 'JPY' },
  ], '2026-01-01'), ['USD 12.00', 'HKD 1.00', 'JPY 0.00'])
})
test('未知日期可留空，拒绝无效字段', () => {
  assert.ok(validRows([row]))
  for (const bad of [{ amount: '-1' }, { start: '2025-02-29' }, { key: 'secret' },
    { name: ' ' }, { start: '2026-02-01', end: '2026-01-01' }, { kind: 'other' }]) {
    assert.equal(validRows([{ ...row, ...bad }]), false)
  }
})
test('站长鉴权、同源写入、读回与过期版本保护', async () => {
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE site_settings(key TEXT PRIMARY KEY,value TEXT,updated_at INTEGER,updated_by TEXT)')
  const deps = {
    getOwnerOrReject: () => ({ ok: true, user: { login: 'test' } }),
    getD1: () => ({ prepare(sql) {
      const stmt = db.prepare(sql)
      return { bind: (...args) => ({ first: () => stmt.get(...args), run: () => ({ meta: stmt.run(...args) }) }) }
    } }),
  }
  const url = 'https://test.invalid'
  const read = () => handleLedger(new Request(url), deps)
  const post = (revision, rows, origin = url) => handleLedger(new Request(url, {
    method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ revision, rows }),
  }), deps)
  const denied = await handleLedger(new Request(url), { getOwnerOrReject: () => ({ ok: false, response: new Response(null, { status: 403 }) }) })
  assert.equal(denied.status, 403)
  assert.equal((await post(0, [], 'https://other.invalid')).status, 403)
  assert.equal((await post(0, [{}])).status, 400)
  assert.equal((await post(0, [row])).status, 200)
  assert.equal((await post(0, [])).status, 409)
  const response = await read()
  assert.match(response.headers.get('cache-control'), /no-store/)
  assert.deepEqual(await response.json(), { revision: 1, rows: [row] })
  assert.equal((await post(1, [])).status, 200)
  assert.deepEqual((await (await read()).json()).rows, [])
  db.close()
})

test('菲律宾比索按原币种保留分位，与美元分开汇总', () => {
  const rows = [row, { ...row, currency: 'PHP', amount: '1234.56' }]
  assert.ok(validRows(rows))
  assert.deepEqual(monthlyTotals(rows, '2026-01-01'), ['USD 12.00', 'PHP 1234.56'])
})

test('历史快照无需推测停订日，金额不计入当前月费', () => {
  const rows = [{ ...row, kind: 'history', checked: '2026-01-01' }]
  assert.ok(validRows(rows))
  assert.deepEqual(monthlyTotals(rows, '2026-02-01'), [])
})
