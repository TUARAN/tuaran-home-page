import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'

const migration = (name) => readFileSync(new URL(`../../migrations/${name}`, import.meta.url), 'utf8')

function oldDatabase() {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec(`
    CREATE TABLE community_action_devices (
      id TEXT PRIMARY KEY,
      platform TEXT NOT NULL CHECK (platform IN ('x', 'xhs', 'juejin', 'csdn', 'github')),
      extension_version TEXT NOT NULL DEFAULT '',
      account_handle TEXT NOT NULL DEFAULT '',
      last_seen_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE community_action_events (
      id TEXT PRIMARY KEY,
      event_key TEXT UNIQUE,
      platform TEXT NOT NULL,
      task TEXT NOT NULL,
      result TEXT NOT NULL,
      context_json TEXT NOT NULL DEFAULT '{}',
      target_id TEXT NOT NULL DEFAULT '',
      result_id TEXT NOT NULL DEFAULT '',
      account_handle TEXT NOT NULL DEFAULT '',
      error_code TEXT NOT NULL DEFAULT '',
      occurred_at INTEGER NOT NULL,
      received_at INTEGER NOT NULL
    );
    CREATE TABLE community_action_daily_counts (
      platform TEXT NOT NULL,
      report_date TEXT NOT NULL,
      task TEXT NOT NULL,
      result TEXT NOT NULL,
      count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (platform, report_date, task, result)
    );
  `)
  sqlite.prepare(`INSERT INTO community_action_devices
    (id, platform, extension_version, account_handle, last_seen_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?)`).run('device-csdn-old', 'csdn', '5.52.1', 'writer', 100, 50)
  sqlite.exec(migration('0174_zhihu_toutiao_community_actions.sql'))
  return sqlite
}

test('0174 迁移保留旧平台数据并允许知乎、今日头条设备写入', () => {
  const sqlite = oldDatabase()
  try {
    const old = sqlite.prepare('SELECT id, platform, account_handle, last_seen_at FROM community_action_devices WHERE id = ?').get('device-csdn-old')
    assert.deepEqual({ ...old }, { id: 'device-csdn-old', platform: 'csdn', account_handle: 'writer', last_seen_at: 100 })
    const insert = sqlite.prepare(`INSERT INTO community_action_devices
      (id, platform, extension_version, account_handle, last_seen_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`)
    insert.run('device-zhihu-001', 'zhihu', '5.52.1', 'zhihu-anton', 200, 100)
    insert.run('device-toutiao-001', 'toutiao', '5.52.1', 'tt-writer', 300, 100)
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS total FROM community_action_devices').get().total, 3)
    assert.throws(() => insert.run('device-other-001', 'other', '5.52.1', 'other', 400, 100), /CHECK constraint failed/)
    const sql = sqlite.prepare("SELECT sql FROM sqlite_master WHERE name = 'community_action_devices'").get().sql
    assert.match(sql, /'zhihu'/)
    assert.match(sql, /'toutiao'/)
  } finally {
    sqlite.close()
  }
})

test('0174 迁移后的日计数触发器覆盖知乎、今日头条并跨平台去重累加', () => {
  const sqlite = oldDatabase()
  try {
    const insertEvent = sqlite.prepare(`INSERT INTO community_action_events
      (id, event_key, platform, task, result, occurred_at, received_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
    const occurredAt = Date.parse('2026-12-26T04:00:00.000Z')
    for (const [index, platform, task] of [[1, 'zhihu', 'zhihu-like'], [2, 'zhihu', 'zhihu-like'], [3, 'toutiao', 'toutiao-comment'], [4, 'csdn', 'article-like']]) {
      insertEvent.run(`event-${index}`, `key-${index}`, platform, task, 'success', occurredAt + index, occurredAt + index)
    }
    const rows = sqlite.prepare('SELECT platform, report_date, task, result, count FROM community_action_daily_counts ORDER BY platform, task').all()
    assert.deepEqual(rows.map((row) => ({ ...row })), [
      { platform: 'csdn', report_date: '2026-12-26', task: 'article-like', result: 'success', count: 1 },
      { platform: 'toutiao', report_date: '2026-12-26', task: 'toutiao-comment', result: 'success', count: 1 },
      { platform: 'zhihu', report_date: '2026-12-26', task: 'zhihu-like', result: 'success', count: 2 },
    ])
    const trigger = sqlite.prepare("SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = 'trg_community_action_daily_counts_insert'").get().sql
    for (const platform of ['x', 'xhs', 'juejin', 'csdn', 'github', 'zhihu', 'toutiao']) assert.ok(trigger.includes(`'${platform}'`), platform)
  } finally {
    sqlite.close()
  }
})
