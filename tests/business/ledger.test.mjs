import test from 'node:test'
import assert from 'node:assert/strict'
import { validateRecord, summarize } from '../../lib/business/ledger.mjs'
const input = { business: 'agency', title: '测试', reference: 'S1', date: '2027-01-01', status: 'confirmed', delivery: 'todo', revenue: '100.01', cost: '20', hours: '2' }
test('currency is exact integer cents; invalid money and free community income rejected', () => {
  assert.equal(validateRecord(input).revenue, 10001)
  for (const revenue of ['-1', 'NaN', '1.001', '']) assert.throws(() => validateRecord({ ...input, revenue }))
  assert.throws(() => validateRecord({ ...input, business: 'community' }))
  assert.throws(() => validateRecord({ ...input, date: '2027-02-30' }))
})
test('pending and cancelled amounts excluded; months and outstanding separated', () => {
  const row = validateRecord(input)
  const rows = [row, { ...row, status: 'settled' }, { ...row, status: 'pending' }, { ...row, status: 'cancelled' }, { ...row, date: '2026-12-01' }]
  assert.deepEqual(summarize(rows, '2027-01'), { revenue: 20002, cost: 4000, outstanding: 10001, hours: 400, todo: 4 })
})
