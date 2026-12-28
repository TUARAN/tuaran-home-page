import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { blank, cnyOf, monthlyTotals, validRows } from '../lib/admin/aiSubscriptions.js'
import { handleLedger } from '../lib/admin/aiSubscriptionStore.js'

const row = { ...blank, name: '示例', amount: '12' }
test('核心月费折合人民币，外币原币只作记录并保留零金额', () => {
  assert.deepEqual(monthlyTotals([row, { ...row, kind: 'yearly' }, { ...row, currency: 'USD', amount: '12', cny: '86.4' },
    { ...row, currency: 'HKD', amount: '10' }, { ...row, kind: 'balance' }, { ...row, amount: '' }, { ...row, kind: 'unknown' },
    { ...row, start: '2027-01-01' }, { ...row, end: '2025-01-01' }, { ...row, amount: '0' },
  ], '2026-01-01'), { cny: 99.4, count: 4, missing: 1 })
})
test('未知日期可留空，拒绝无效字段', () => {
  assert.ok(validRows([row]))
  for (const bad of [{ amount: '-1' }, { cny: '-1' }, { start: '2025-02-29' }, { key: 'secret' },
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

test('菲律宾比索等外币按折合人民币汇总，原币保留分位记录', () => {
  const rows = [row, { ...row, currency: 'PHP', amount: '1234.56', cny: '153.09' }]
  assert.ok(validRows(rows))
  assert.equal(cnyOf(rows[1]), '153.09')
  assert.deepEqual(monthlyTotals(rows, '2026-01-01'), { cny: 165.09, count: 2, missing: 0 })
})

test('旧记录缺少折合人民币仍可读取，人民币旧记录自动回退原币金额', () => {
  const legacyCny = { ...row, cny: undefined }
  const legacyUsd = { ...row, currency: 'USD', cny: undefined }
  assert.ok(validRows([legacyCny, legacyUsd]))
  assert.equal(cnyOf(legacyCny), '12')
  assert.equal(cnyOf(legacyUsd), '')
  assert.deepEqual(monthlyTotals([legacyCny, legacyUsd], '2026-01-01'), { cny: 12, count: 1, missing: 1 })
})

test('历史快照无需推测停订日，金额不计入当前月费', () => {
  const rows = [{ ...row, kind: 'history', checked: '2026-01-01' }]
  assert.ok(validRows(rows))
  assert.deepEqual(monthlyTotals(rows, '2026-02-01'), { cny: 0, count: 0, missing: 0 })
})

test('七天提醒按北京时间日历计算，跨年同日稳定，排除历史、余额、未知和无效账期', async () => {
  const { renewalWindow } = await import('../lib/admin/aiSubscriptions.js')
  const rows = ['2027-01-04','2026-12-28','2027-01-04','2027-01-05','2026-12-27','','2026-02-29'].map(end => ({ ...row, end }))
  for (const kind of ['history', 'balance', 'unknown']) rows.push({ ...row, kind, end: '2026-12-28' })
  rows.push({ ...row, start: '2026-12-30', end: '2027-01-01' })
  assert.deepEqual(renewalWindow(rows, '2026-12-28').map(r => [r.index, r.days]), [[1,0],[0,7],[2,7]])
  assert.equal(renewalWindow([{ ...row, kind: 'yearly', end: '2028-03-01' }], '2028-02-23')[0].days, 7)
})
