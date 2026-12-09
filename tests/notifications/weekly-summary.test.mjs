import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'

import { READER_USER_PREFIX } from '../../lib/automation/engagementBot.js'

const routeSource = await readFile(
  new URL('../../app/api/notifications/weekly-summary/route.js', import.meta.url),
  'utf8',
)

test('weekly summary drops in-site bot likes and comments from the counts', () => {
  assert.match(routeSource, /READER_USER_PREFIX/)
  assert.match(routeSource, /const BOT_COMMENT_USER_PATTERN = `\$\{READER_USER_PREFIX\}%`/)
  assert.match(routeSource, /const BOT_VOTER_KEY_PATTERN = `user:\$\{READER_USER_PREFIX\}%`/)
  assert.match(routeSource, /FROM article_likes[\s\S]*?voter_key NOT LIKE \?3/)
  assert.match(routeSource, /FROM article_comments[\s\S]*?user_id NOT LIKE \?3/)
  assert.match(routeSource, /bind\(periodStart, periodEnd, BOT_VOTER_KEY_PATTERN\)/)
  assert.match(routeSource, /bind\(periodStart, periodEnd, BOT_COMMENT_USER_PATTERN\)/)
})

test('weekly window keeps real likes and comments and drops only bot rows', () => {
  const db = new DatabaseSync(':memory:')
  db.exec(`CREATE TABLE article_likes (
    id INTEGER PRIMARY KEY, article_key TEXT NOT NULL, voter_key TEXT NOT NULL,
    user_id TEXT, created_at INTEGER NOT NULL
  )`)
  db.exec(`CREATE TABLE article_comments (
    id INTEGER PRIMARY KEY, article_key TEXT NOT NULL, user_id TEXT NOT NULL, created_at INTEGER NOT NULL
  )`)
  db.exec(`INSERT INTO article_likes VALUES
    (1, 'article:a', 'user:reader:qingshi', 'reader:qingshi', 20),
    (2, 'article:a', 'user:1001', '1001', 25),
    (3, 'article:b', 'guest:abc', NULL, 30),
    (4, 'article:c', 'user:1002', '1002', 5),
    (5, 'article:d', 'user:reader:nanan', 'reader:nanan', 40)`)
  db.exec(`INSERT INTO article_comments VALUES
    (1, 'article:a', 'reader:qingshi', 20),
    (2, 'article:a', 'github:123', 25),
    (3, 'article:b', 'guest:abc', 30),
    (4, 'article:c', 'github:999', 5),
    (5, 'article:d', 'reader:nanan', 40)`)

  const periodStart = 10
  const periodEnd = 35
  const likes = db.prepare(
    `SELECT COUNT(*) AS total
     FROM article_likes
     WHERE created_at >= ?1 AND created_at < ?2
       AND voter_key NOT LIKE ?3`,
  ).get(periodStart, periodEnd, `user:${READER_USER_PREFIX}%`)
  const comments = db.prepare(
    `SELECT COUNT(*) AS total
     FROM article_comments
     WHERE created_at >= ?1 AND created_at < ?2
       AND user_id NOT LIKE ?3`,
  ).get(periodStart, periodEnd, `${READER_USER_PREFIX}%`)

  assert.equal(Number(likes.total), 2)
  assert.equal(Number(comments.total), 2)
  db.close()
})
