import assert from 'node:assert/strict'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { reportEnd, weeklyBreakdown } from '../../lib/admin/weeklySummary.mjs'
import { activityNames, withReaderNames } from '../../lib/admin/readerNames.mjs'
import { funDisplayNameForAccount } from '../../lib/auth/userDisplayName.js'

function fixture() {
  const db = new DatabaseSync(':memory:')
  return {
    db,
    prepare(sql) {
      const stmt = db.prepare(sql)
      return { bind: (...args) => ({
        first: async () => stmt.get(...args),
        all: async () => ({ results: stmt.all(...args) }),
      }) }
    },
  }
}

test('weekly report uses a completed Shanghai week, including Sunday but excluding next Monday', async () => {
  const end = Date.parse('2026-12-20T16:00Z')
  const start = end - 7 * 86400000
  assert.equal(reportEnd('2026-12-14', end), end)
  assert.equal(reportEnd('2026-12-14', end - 1), null)
  for (const bad of ['2026-12-15', '2026-02-30', 'abc']) assert.equal(reportEnd(bad, end), null)
  const d1 = fixture()
  d1.db.exec(`
    CREATE TABLE research_pv_hits(created_at INTEGER, user_id, visitor_hash, category, slug, visitor_type, user_name);
    INSERT INTO research_pv_hits VALUES
      (${start}, 'u', '', 'topics', 'a', 'user', '小王'),
      (${end-1}, 'u', '', 'topics', 'a', 'user', '小王'),
      (${end}, 'x', '', 'topics', 'b', 'user', '小吴');
    CREATE TABLE article_likes(created_at INTEGER, voter_key);
    INSERT INTO article_likes VALUES (${start},'user:reader:abc'), (${start},'user:u');
    CREATE TABLE article_comments(created_at INTEGER, user_id);
    INSERT INTO article_comments VALUES (${start}, 'reader:abc');
    CREATE TABLE newsletter_subscribers(created_at INTEGER);
    INSERT INTO newsletter_subscribers VALUES (${end-1}), (${end});
  `)
  const data = await weeklyBreakdown(d1, end)
  assert.deepEqual(data.metrics, { pv: 2, uv: 1, likes: 1, comments: 0, subscribers: 1 })
  assert.deepEqual(data.days.map(d => d.pv), [1,0,0,0,0,0,1])
  assert.equal(data.days[6].date, '2026-12-20')
  assert.equal(data.readers[0].content_count, 1)
  assert.equal(data.content[0].uv, 1)
})

test('owner, account aliases, bound guest, unbound guest and anonymous reader keep distinct visit keys', async () => {
  const d1 = fixture()
  d1.db.exec(`
    CREATE TABLE site_users(id, platform_id, name, login, email, deactivated_at);
    CREATE TABLE guest_bindings(gid, user_id);
    INSERT INTO site_users VALUES ('github:1','acct_1','松鼠','admin','',NULL),
      ('github:2','acct_2','小王','wang','',NULL), ('github:3','acct_3','','lin','',NULL);
    INSERT INTO guest_bindings VALUES ('known','acct_1');
  `)
  d1.db.prepare("UPDATE site_users SET name=? WHERE platform_id='acct_3'").run(funDisplayNameForAccount('acct_3'))
  const owner = u => u.login === 'admin'
  const rows = [
    { type:'user', key:'acct_1' }, { type:'guest', key:'guest:known' },
    { type:'guest', key:'guest:other', name:'松鼠' }, { type:'anonymous', key:'acct_1', name:'匿名' },
    { type:'user', key:'github:2' }, { type:'user', key:'acct_3' },
  ]
  const result = await withReaderNames(d1, rows, owner)
  assert.deepEqual(result.map(r => r.name), ['站长','站长','松鼠','匿名','小王','lin'])
  assert.deepEqual(result.map(r => r.key), rows.map(r => r.key))
  const likes = await activityNames(d1, [{ userId: 'acct_2' }, { userId: 'guest:known' }], owner)
  assert.deepEqual(likes.map(r => r.name), ['小王','站长'])
})
