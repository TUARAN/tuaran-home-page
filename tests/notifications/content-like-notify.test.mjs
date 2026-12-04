import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'

const ARTICLE = 'research:people:chen-jining'

test('迁移清掉重复点赞通知，并拒绝再插入第二条', async () => {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec(`
    CREATE TABLE comment_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      recipient_user_id TEXT NOT NULL,
      actor_user_id TEXT NOT NULL,
      actor_user_provider TEXT NOT NULL,
      actor_user_name TEXT NOT NULL,
      actor_user_image TEXT,
      article_key TEXT NOT NULL,
      comment_id INTEGER NOT NULL,
      reply_to_comment_id INTEGER NOT NULL,
      message_excerpt TEXT NOT NULL,
      read_at INTEGER,
      created_at INTEGER NOT NULL
    );
  `)
  const insert = sqlite.prepare(`
    INSERT INTO comment_notifications
      (type, recipient_user_id, actor_user_id, actor_user_provider, actor_user_name,
       article_key, comment_id, reply_to_comment_id, message_excerpt, created_at)
    VALUES ('content_like', 'acct_owner', 'guest:814dca', 'guest', '麋鹿', ?, ?, 0, '点赞了这篇内容', ?)
  `)
  insert.run(ARTICLE, 295, 1)
  insert.run(ARTICLE, 296, 2)
  insert.run('research:other', 1, 3)

  const migration = await readFile(
    new URL('../../migrations/0152_content_like_notification_once.sql', import.meta.url),
    'utf8',
  )
  sqlite.exec(migration)

  const rows = sqlite.prepare(`
    SELECT comment_id FROM comment_notifications
    WHERE actor_user_id = 'guest:814dca' AND article_key = ?
    ORDER BY id
  `).all(ARTICLE)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].comment_id, 296)
  assert.throws(
    () => insert.run(ARTICLE, 297, 4),
    /UNIQUE constraint failed/,
  )
  assert.equal(
    sqlite.prepare(`SELECT COUNT(*) AS count FROM comment_notifications WHERE article_key = 'research:other'`).get().count,
    1,
  )
})

test('点赞通知按读者和文章去重，取消赞只撤未读', async () => {
  const source = await readFile(new URL('../../lib/site/siteNotifications.js', import.meta.url), 'utf8')
  assert.match(source, /export async function notifyContentLike/)
  assert.match(
    source,
    /type = 'content_like'[\s\S]*recipient_user_id = \?1[\s\S]*actor_user_id = \?2[\s\S]*article_key = \?3/,
  )
  assert.match(source, /already_created/)
  assert.match(source, /export async function retractUnreadContentLike/)
  assert.match(source, /DELETE FROM comment_notifications[\s\S]*read_at IS NULL/)
})

test('点赞接口在取消时撤回未读通知，点赞时走去重写入', async () => {
  const source = await readFile(new URL('../../app/api/article-likes/route.js', import.meta.url), 'utf8')
  const unlikeAt = source.indexOf('DELETE FROM article_likes')
  const retractAt = source.indexOf('retractUnreadContentLike(db')
  const likeAt = source.indexOf('notifyContentLike(db')
  assert.ok(unlikeAt > 0)
  assert.ok(retractAt > unlikeAt)
  assert.ok(likeAt > retractAt)
  assert.doesNotMatch(source, /notifyOwner\(/)
})
