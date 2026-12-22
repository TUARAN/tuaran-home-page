import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'

import { formatYuan, readWeeklyRevenue, weeklyRevenueExcerpt } from '../../lib/business/weeklyRevenue.mjs'
import { buildWeeklySummary } from '../../lib/admin/weeklySummary.mjs'
import {
  buildInsightMessages,
  insightInput,
  normalizeInsights,
  renderInsightMarkdown,
} from '../../scripts/weekly-summary-insight.mjs'

const PAID_ORDERS = `CREATE TABLE paid_orders (
  out_trade_no TEXT PRIMARY KEY, user_id TEXT NOT NULL, resource_key TEXT NOT NULL, amount_fen INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL, paid_at INTEGER)`
const ATTRIBUTION = ['entry_source', 'entry_medium', 'entry_campaign', 'entry_path']
  .map((column) => `ALTER TABLE paid_orders ADD COLUMN ${column} TEXT`).join(';')

function d1(sqlite) {
  return {
    prepare(sql) {
      let values = []
      const statement = {
        bind(...args) { values = args; return statement },
        async first() { return sqlite.prepare(sql).get(...values) || null },
        async all() { return { results: sqlite.prepare(sql).all(...values) } },
        async run() { return { meta: sqlite.prepare(sql).run(...values) } },
      }
      return statement
    },
  }
}

const START = Date.UTC(2026, 11, 13, 16)
const END = START + 7 * 86400000

function seed(sqlite, withAttribution = true) {
  const insert = withAttribution
    ? sqlite.prepare('INSERT INTO paid_orders (out_trade_no,user_id,resource_key,amount_fen,status,created_at,paid_at,entry_source,entry_medium) VALUES (?,?,?,?,?,?,?,?,?)')
    : sqlite.prepare('INSERT INTO paid_orders (out_trade_no,user_id,resource_key,amount_fen,status,created_at,paid_at) VALUES (?,?,?,?,?,?,?)')
  const rows = [
    ['a', 'u1', 'research:x', 990, 'paid', START + 10, START + 20, 'juejin', 'distribution'],
    ['b', 'u2', 'research:x', 990, 'paid', START + 30, START + 40, 'juejin', 'distribution'],
    ['c', 'u3', 'research:y', 1990, 'paid', START + 50, START + 60, 'chatgpt', 'ai'],
    ['d', 'u4', 'research:y', 1990, 'pending', START + 70, null, '', ''],
    ['e', 'u5', 'research:y', 1990, 'paid', START + 90, START + 80, 'zhihu', 'referral'],
    ['f', 'u6', 'research:z', 500, 'paid', END + 1, END + 2, 'zhihu', 'referral'],
  ]
  for (const row of rows) insert.run(...(withAttribution ? row : row.slice(0, 7)))
}

test('按首次来源与付费内容拆分本周订单，付款时间早于创建时间的不计付款', async () => {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec(PAID_ORDERS); sqlite.exec(ATTRIBUTION); seed(sqlite)
  const revenue = await readWeeklyRevenue(d1(sqlite), START, END)
  assert.equal(revenue.status, 'ok')
  assert.deepEqual(revenue.totals, { total: 5, paid: 3, revenue: 3970 })
  assert.equal(revenue.attribution.status, 'ok')
  assert.deepEqual(revenue.attribution.sources[0], { source: 'chatgpt', medium: 'ai', total: 1, paid: 1, revenue: 1990 })
  assert.ok(revenue.attribution.sources.some((s) => s.source === '' && s.total === 1 && s.paid === 0))
  assert.equal(revenue.content[0].resourceKey, 'research:y')
  assert.equal(weeklyRevenueExcerpt(revenue), '订单 5 笔，付款 3 笔，¥39.70；付款来源 chatgpt/ai 1 笔、juejin/distribution 2 笔。')
})

test('没跑归因迁移时来源标未接入，订单数照常统计', async () => {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec(PAID_ORDERS); seed(sqlite, false)
  const revenue = await readWeeklyRevenue(d1(sqlite), START, END)
  assert.equal(revenue.status, 'ok')
  assert.deepEqual(revenue.attribution, { status: 'unavailable' })
  assert.equal(weeklyRevenueExcerpt(revenue), '订单 5 笔，付款 3 笔，¥39.70；来源：未接入。')
})

test('空样本与订单表缺失分别标注，不编零值', async () => {
  const empty = new DatabaseSync(':memory:')
  empty.exec(PAID_ORDERS); empty.exec(ATTRIBUTION)
  const revenue = await readWeeklyRevenue(d1(empty), START, END)
  assert.equal(revenue.status, 'empty')
  assert.equal(weeklyRevenueExcerpt(revenue), '订单：本周 0 笔（空样本）。')
  const missing = await readWeeklyRevenue(d1(new DatabaseSync(':memory:')), START, END)
  assert.deepEqual(missing, { status: 'unavailable' })
  assert.equal(weeklyRevenueExcerpt(missing), '订单：未接入。')
  assert.equal(formatYuan(1000), '¥10')
})

test('周总结带上经营段，通知摘要不超过 160 字', async () => {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec(`CREATE TABLE research_pv_hits (user_id TEXT, visitor_hash TEXT, created_at INTEGER);
    CREATE TABLE article_likes (voter_key TEXT, created_at INTEGER);
    CREATE TABLE article_comments (user_id TEXT, created_at INTEGER);
    CREATE TABLE newsletter_subscribers (created_at INTEGER);`)
  sqlite.exec(PAID_ORDERS); sqlite.exec(ATTRIBUTION); seed(sqlite)
  const summary = await buildWeeklySummary(d1(sqlite), END + 3600000)
  assert.equal(summary.periodStart, START)
  assert.equal(summary.revenue.totals.paid, 3)
  assert.match(summary.messageExcerpt, /付款 3 笔/)
  assert.ok(summary.messageExcerpt.length <= 160)
})

test('研判只在有订单时调用，输出截成三条', () => {
  assert.equal(insightInput({ revenue: { status: 'empty' } }), null)
  assert.equal(insightInput({}), null)
  const input = insightInput({ weekKey: '2026-12-15', metrics: { pv: 1 }, revenue: { status: 'ok', totals: { total: 1 }, content: [], attribution: { status: 'unavailable' } } })
  assert.equal(input.sources, '未接入')
  assert.match(buildInsightMessages(input)[0].content, /样本不足/)
  const insights = normalizeInsights({ insights: [{ finding: 'a', action: 'b' }, { finding: '', action: 'x' }, { finding: 'c', action: 'd' }, { finding: 'e', action: 'f' }, { finding: 'g', action: 'h' }] })
  assert.equal(insights.length, 3)
  assert.match(renderInsightMarkdown({ weekKey: 'w', messageExcerpt: 'm' }, [], '跳过'), /> 跳过/)
})
