import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { DAY, funnelWindow, funnelMetrics, FUNNEL_SQL } from '../../lib/business/funnel.mjs'
import { resolveAdminTrail } from '../../lib/admin/adminRoutes.js'
test('mature cohorts use Shanghai midnight and seven complete observation days', () => {
  const window = funnelWindow(30, Date.parse('2026-12-15T12:00:00Z'))
  assert.equal(new Date(window.end).toISOString(), '2026-12-07T16:00:00.000Z')
  assert.equal(window.end - window.start, 30 * DAY)
  assert.throws(() => funnelWindow('all'))
  assert.equal(funnelMetrics().rate, null)
  assert.deepEqual(resolveAdminTrail('/admin/business/funnel').map(x => x.label), ['内容运营', '转化漏斗'])
})
test('SQL excludes late and malformed payments and respects cohort boundaries', () => {
  const script = `import sqlite3,json,sys
c=sqlite3.connect(':memory:')
c.execute('CREATE TABLE paid_orders(resource_key TEXT,status TEXT,created_at INTEGER,paid_at INTEGER,amount_fen INTEGER)')
c.executemany('INSERT INTO paid_orders VALUES (?,?,?,?,?)', [('book','paid',100,110,1000),('book','paid',100,121,1000),('book','pending',100,None,1000),('book','paid',100,None,1000),('book','paid',200,201,1000),('book','paid',99,100,1000)])
r=c.execute(sys.stdin.read(),(100,200,20)).fetchone()
assert r == ('book',4,1,1000,1),r
`
  const result = spawnSync('python3', ['-c', script], { input: FUNNEL_SQL, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
})
