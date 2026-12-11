import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { summarizePayroll } from '../../lib/admin/payrollLedger.js'
import { TONY_SCRAPE_TASKS } from '../../lib/admin/tonyScrapeTasks.js'

const fixture = {
  schema: 'tony-payroll-ledger/1',
  taskId: 'fixture',
  org: '示例公司',
  division: '示例部门',
  screenTotal: { gross: 130, deduction: 30, third: 20, net: 100 },
  slips: [
    { period: '2020-12', type: '薪资发放', series: 'monthly', unit: '甲室', gross: 10, deduction: 2, third: 1, net: 8, alternate: { deduction: 3, net: 7 } },
    { period: '2020-12', type: '多次发薪', series: 'extra', unit: '甲室', gross: 20, deduction: 1, third: 0, net: 19 },
    { period: '2022-11', type: '薪资发放', series: 'monthly', unit: '乙室', gross: 40, deduction: 10, third: 4, net: 27 },
    { period: '2026-09', type: '常规工资', series: 'monthly', unit: '丙室', gross: 50, deduction: 12, third: 5, net: 35, netFilled: true },
  ],
}

test('payroll summary splits monthly pay from extra pay and keeps cents exact', () => {
  const summary = summarizePayroll(fixture)

  assert.equal(summary.counts.slips, 4)
  assert.equal(summary.counts.monthly, 3)
  assert.equal(summary.totals.gross, 120)
  assert.equal(summary.totals.net, 89)
  assert.equal(summary.totals.gap, 6)
  assert.equal(summary.screenDelta.gross, 10)
  assert.equal(summary.unsplit, null)
  assert.equal(summary.years[0].extra.gross, 20)
  assert.equal(summary.monthly.at(-1).period, '2026-09')
  assert.deepEqual(summary.filled, [{ period: '2026-09', type: '常规工资' }])
  assert.equal(summary.alternates[0].deductionDelta, 1)
  assert.equal(summary.alternates[0].netDelta, -1)
  assert.deepEqual(summary.units.map((span) => span.unit), ['甲室', '乙室', '丙室'])
})

test('payroll summary rejects a ledger that is not the private schema', () => {
  assert.throws(() => summarizePayroll({ schema: 'other', slips: fixture.slips }), /LEDGER_SCHEMA/)
  assert.throws(() => summarizePayroll({ schema: fixture.schema, slips: [{ period: '2020-13', type: '薪资发放', series: 'monthly', gross: 1, deduction: 0, third: 0, net: 1 }] }), /LEDGER_PERIOD/)
})

test('unsplit block names the months that only exist inside the screen total', () => {
  const summary = summarizePayroll({
    ...fixture,
    unsplit: { periods: ['2020-10', '2020-11'], type: '薪资发放', note: '两笔没有拆开' },
  })
  assert.deepEqual(summary.unsplit.periods, ['2020-10', '2020-11'])
  assert.equal(summary.unsplit.note, '两笔没有拆开')
  assert.equal(summary.counts.slips, 4)
})

test('scrape task catalog records the payroll capture without amounts or addresses', () => {
  const task = TONY_SCRAPE_TASKS.find((item) => item.id === '2026-12-10-ihr-payroll')
  assert.equal(task.boardHref, '/admin/contract-renewal/payroll')
  assert.equal(task.tool, '东尼抓取')
  const text = JSON.stringify(TONY_SCRAPE_TASKS)
  assert.doesNotMatch(text, /应发|实发|https?:|SAML|saml/i)
})

test('payroll ledger route reads the private documents bucket for the owner', async () => {
  const source = await readFile(new URL('../../app/api/admin/payroll-ledger/route.js', import.meta.url), 'utf8')
  const ledger = await readFile(new URL('../../lib/admin/payrollLedger.js', import.meta.url), 'utf8')
  assert.match(source, /getOwnerOrReject/)
  assert.match(source, /getPrivateDocumentsR2/)
  assert.match(source, /PAYROLL_LEDGER_KEY/)
  assert.match(ledger, /owner\/payroll\/ihr-2026-12-10\.json/)
  assert.doesNotMatch(source, /getR2\(/)
})
