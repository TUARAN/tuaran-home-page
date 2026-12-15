import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { readOutcomeLoop } from '../../lib/x/outcomeLoop.js'
import { recordXOutcomes } from '../../lib/x/actionOutcomes.js'

const DAY = 86400000
const now = Date.UTC(2026, 11, 15, 0)
function fixture() {
  const sql = new DatabaseSync(':memory:')
  sql.exec(`CREATE TABLE community_action_events (id TEXT PRIMARY KEY, account_handle TEXT, platform TEXT, task TEXT, result TEXT, target_id TEXT, occurred_at INTEGER);`)
  for (const file of ['0159_x_action_outcomes.sql', '0160_x_outcome_loop.sql']) sql.exec(readFileSync(new URL(`../../migrations/${file}`, import.meta.url), 'utf8'))
  const db = { prepare(query) { return { bind(...args) {
    const statement = sql.prepare(query)
    return { all: async () => ({ results: statement.all(...args) }), first: async () => statement.get(...args), run: async () => statement.run(...args) }
  } } } }
  return { sql, db }
}

test('real SQL keeps account, language, source and seven-day observation windows separate', async () => {
  const { sql, db } = fixture()
  for (let i = 1; i <= 14; i++) sql.prepare('INSERT INTO x_follower_snapshots VALUES (?,?,?,?,?,?)').run('alice', new Date(now - i * DAY).toISOString().slice(0,10), 100-i, 20, 'device', now-i*DAY)
  sql.prepare('INSERT INTO community_action_events VALUES (?,?,?,?,?,?,?,?)').run('follow', 'alice','x','mutual-target-follow','success','bob',now-10*DAY,'')
  sql.prepare('INSERT INTO x_follower_sightings VALUES (?,?,?,?)').run('alice','bob',now-9*DAY,now-DAY)
  for (const [id, account, variant, market] of [['reply','alice','A','en'],['foreign','other','B','zh']]) {
    sql.prepare('INSERT INTO community_action_events VALUES (?,?,?,?,?,?,?,?)').run(id,account,'x','timeline-reply','success','12345678',now-10*DAY,'987654321')
    sql.prepare('INSERT INTO x_action_context VALUES (?,?,?,?,?,?,?,?)').run(id,account,'reply-specific-point-v1',variant,market,'timeline','a'.repeat(64),'b'.repeat(64))
  }
  await recordXOutcomes(db, { accountHandle: 'alice', sightings: [], posts: [{ id:'987654321', postedAt:now-10*DAY,replies:0,likes:1,observedAt:now-4*DAY }] }, { now })
  await recordXOutcomes(db, { accountHandle: 'alice', sightings: [], posts: [{ id:'987654321', postedAt:now-10*DAY,replies:9,likes:2,observedAt:now }] }, { now })
  const data = await readOutcomeLoop(db, 'ALICE', now)
  assert.equal(data.baseline.ready, true)
  assert.equal(data.experiment.status, 'eligible')
  assert.equal(data.metrics.replyRate.value, 0)
  assert.equal(data.metrics.followBackRate.value, 1)
  assert.equal(data.experiment.groups.length, 1)
  assert.deepEqual({ ...data.experiment.groups[0] }, { market:'en',source:'timeline',variant:'A',promptHash:'a'.repeat(64),actions:1,observed:1,replied:0 })
  const later = await readOutcomeLoop(db, 'alice', now + 5*DAY)
  assert.equal(later.experiment.status, 'review')
  sql.close()
})
