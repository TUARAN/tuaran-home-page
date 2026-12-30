import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { docCheckHistory } from '../lib/doc-check-history.js'

test('按两库状态查全部历史，翻页时新增记录不重复，最新时间独立于筛选', async (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
  const env = {
    HEALTH: {
      prepare: (sql) => ({
        bind: (...args) => ({ all: () => ({ results: db.prepare(sql).all(...args) }) }),
        first: (name) => db.prepare(sql).get()[name],
      }),
    },
  }
  const base = 1798530235351
  const add = (i, biz = { state: 'same' }, play = { state: 'same' }) =>
    db.prepare('INSERT INTO mango_doc_checks VALUES (?,?)').run(base + i, JSON.stringify({ biz, play }))
  add(1, { state: 'review', changes: ['B2 答案'] }, { state: 'failed' })
  add(2, undefined, { state: 'published', changes: ['P1 简介'] })
  add(3, { state: 'rejected' })
  for (let i = 4; i <= 28; i++) add(i)
  const get = (query) => docCheckHistory(new URL('https://example.test/?' + query), env, {})
  const page = async (query) => (await get(query)).json()
  assert.equal((await page('')).length, 24)
  const first = await page('filter=all')
  assert.equal(first.runs.length, 12)
  assert.equal(first.next, base + 17)
  add(29)
  const second = await page('before=' + first.next)
  const last = await page('before=' + second.next)
  assert.equal(last.next, null)
  assert.deepEqual(last.plan, (await page('filter=all')).plan)
  assert.equal(last.releases.length, 1)
  assert.equal(last.releases[0].version, null)
  assert.deepEqual(
    [...first.runs, ...second.runs, ...last.runs].map((r) => r.started),
    Array.from({ length: 28 }, (_, i) => base + 28 - i),
  )
  for (const [filter, ids] of Object.entries({
    changed: [2, 1],
    review: [1],
    failed: [3, 1],
    published: [2],
  })) {
    const data = await page('filter=' + filter)
    assert.deepEqual(
      data.runs.map((r) => r.started - base),
      ids,
    )
    assert.equal(data.latest, base + 29)
  }
  const ref = {
    biz: { state: 'same' },
    play: { state: 'same' },
    requirements: { state: 'working', changes: ['修改'] },
    tests: { state: 'verified' },
  }
  db.prepare('INSERT INTO mango_doc_checks VALUES (?,?)').run(base + 30, JSON.stringify(ref))
  for (const f of ['tracking', 'verified', 'changed'])
    assert.deepEqual((await page('filter=' + f)).runs[0], { started: base + 30, ...ref })
  assert.equal((await page('filter=all')).runs[1].tests, undefined)
  assert.equal((await page(''))[0].requirements, undefined)
  for (const query of ['before=abc', 'filter=constructor', 'filter=unknown'])
    assert.equal((await get(query)).status, 400)
})
