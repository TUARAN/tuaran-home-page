import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { DAY, startOfDay, summarize, validBatch, UPSERT, buckets, problems } from '../lib/admin/macGuard.js'

const start = Date.parse('2026-12-27T00:00:00+08:00') / 1000
const ok = { ts: start, app: true, wifi: true, ip: true, ac: true, awake: true, error: false, legacy: false, http: 200, tunnel: 'ready', actions: [] }
test('only bounded typed samples from the retention window', () => {
  assert.ok(validBatch([ok], start))
  for (const edit of [{ts: start + 61}, {ts: start - DAY * 31}, {actions:['exec']}, {ip:'address'}, {extra:'private'}, {http:1}, {tunnel:'ok'}]) {
    assert.equal(validBatch([{ ...ok, ...edit }], start), false)
  }
  assert.equal(validBatch(Array(121).fill(ok), start), false)
  assert.deepEqual(problems({ ...ok, http: 500 }), ['HTTP 500'])
})
test('Shanghai boundaries, gap, historical snapshot and failed inspection', () => {
  assert.equal(startOfDay(start - 1), start - DAY)
  const {hours, events} = summarize([
    { ...ok, ts:start-1 }, { ...ok, legacy:true }, { ...ok, ts:start+30 },
    { ...ok, ts:start+60, error:true, actions:['open'] }, { ...ok, ts:start+61 },
    { ...ok, ts:start+DAY },
  ], start, start+120)
  assert.deepEqual(hours[0], {hour:0, expected:4, normal:1, abnormal:1, missing:2, actions:1})
  assert.equal(hours[1].expected, 0)
  assert.equal(events.length, 4)
  assert.match(events[1].text, /请求启动/)
})
test('late and repeated uploads merge without discarding newer samples', () => {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('../migrations/0176_mac_guard.sql', import.meta.url), 'utf8'))
  const put = db.prepare(UPSERT)
  const later = {...ok, ts:start+65}
  for (const rows of [[later], [ok,{...ok, ts:start+900}], [ok]]) {
    for (const args of buckets(rows)) put.run(...args)
  }
  const groups = db.prepare('SELECT samples FROM mac_guard_history ORDER BY bucket').all()
  assert.equal(groups.length, 2)
  assert.deepEqual(Object.values(JSON.parse(groups[0].samples)), [ok,later])
  db.close()
})
