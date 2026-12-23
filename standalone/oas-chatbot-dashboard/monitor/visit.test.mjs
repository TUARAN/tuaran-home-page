import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { onRequestPost } from '../functions/api/visit.js'

test('cumulative counts isolate hosts and keep browser identity after midnight', async (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')
  db.exec(schema)
  db.exec("INSERT INTO checks (started,source) VALUES (1,'mac')")
  db.exec(schema)
  assert.equal(db.prepare('SELECT count(*) AS n FROM checks').get().n, 1)
  const HEALTH = {
    prepare: (sql) => ({
      bind:
        (...args) =>
        () => ({ results: db.prepare(sql).all(...args) }),
    }),
    batch: (queries) => queries.map((q) => q()),
  }
  const clock = t.mock.method(Date, 'now', () => Date.parse('2026-12-21T15:59:59Z'))
  async function visit(pv, uv, cookie = '', host = 'oas.test') {
    const request = new Request('https://' + host + '/api/visit', { method: 'POST', headers: { cookie } })
    const response = await onRequestPost({ request, env: { HEALTH } })
    assert.deepEqual(await response.json(), { pv, uv })
    return response.headers.get('set-cookie')
  }
  const oldId = crypto.randomUUID()
  db.prepare("INSERT INTO dashboard_visits VALUES ('old.test','2026-12-20',?,7)").run(oldId)
  await visit(8, 1, '__Host-oas-uv=2026-12-20.' + oldId, 'old.test')
  const first = await visit(1, 1)
  assert.match(first, /Max-Age=31536000/)
  const cookie = 'session=test; ' + first.split(';')[0]
  await visit(2, 1, cookie)
  await visit(3, 2)
  await visit(1, 1, '', 'preview.test')
  clock.mock.mockImplementation(() => Date.parse('2026-12-21T16:00:00Z'))
  const next = await visit(4, 2, cookie)
  assert.equal(next.split(';')[0], first.split(';')[0])
})
