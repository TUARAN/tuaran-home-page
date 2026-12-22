import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { clock, compare, dayKey, duration, median, summarize, timeline } from '../lib/home/iteration.mjs'

const cutoff = '2026-12-22T02:00:00Z'
const before = '2026-12-20T15:59:00Z'
const after = '2026-12-20T16:01:00Z'
const data = {
  cutoff,
  git: { cutoff, days: { '2026-12-08': { commits: 3, ai: 2 } } },
  prs: [
    { created: before, merged: after, closed: after },
    { created: before, merged: null, closed: after },
    { created: before, merged: null, closed: null },
    { created: after, merged: cutoff, closed: cutoff },
  ],
  issues: [{ created: before, closed: after }, { created: after, closed: null }],
}

test('按北京时间跨日，关闭未合并 PR 不进入合并数，Issue 独立统计', () => {
  assert.equal(dayKey(before), '2026-12-20')
  assert.equal(clock(after), '2026-12-21 00:01')
  const days = timeline(data)
  assert.equal(days.length, 15)
  assert.equal(days.at(-3).created, 3)
  assert.equal(days.at(-2).merged, 1)
  assert.equal(days.at(-2).minutes, 2)
  assert.equal(days.at(-2).closed, 1)
  assert.equal(days.at(-2).opened, 1)
  assert.equal(days.at(-2).average, 0.14)
  assert.equal(days[0].average, null)
  assert.equal(days[1].minutes, null)
  assert.equal(summarize(days).ai, 2)
})

test('比较两个完整 7 日窗口，空白日计入日均，今天只计入累计值', () => {
  const days = timeline(data)
  const { current, prior } = compare(days, 7)
  assert.equal(current.rate, 1 / 7)
  assert.equal(current.minutes, 2)
  assert.equal(prior.rate, 0)
  assert.equal(prior.minutes, null)
  assert.equal(summarize(days).merged, 2)
  assert.equal(compare(days, 30).prior, null)
  assert.equal(compare(days, 0).current.rate, 1 / 14)
  assert.equal(median([12, 4, 30, 7]), 9.5)
  assert.equal(duration(null), '—')
  assert.equal(duration(0.2), '<1 分钟')
})

test('浅克隆沿用旧 Git 数据，缺失日期不伪造为零', () => {
  const days = timeline({ ...data, git: { ...data.git, cutoff: before } })
  assert.equal(days.at(-2).ai, null)
  assert.equal(days.at(-3).ai, 0)
})

test('公开快照无重复编号，提交量与 PR、Issue 总数可对账', () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
  const snapshot = JSON.parse(read('public/data/iteration-history.json'))
  const rows = [...snapshot.prs, ...snapshot.issues]
  assert.equal(new Set(rows.map(r => r.number)).size, rows.length)
  assert.ok(snapshot.prs.every(r => r.head && r.base && (!r.merged || r.merged >= r.created)))
  assert.ok(rows.every(r => !('body' in r) && !('user' in r)))
  assert.ok(Object.values(snapshot.git.days).every(d => d.ai <= d.commits))
  const totals = summarize(timeline(snapshot))
  assert.equal(totals.created, snapshot.prs.length)
  assert.equal(totals.opened, snapshot.issues.length)
  assert.equal(totals.merged, snapshot.prs.filter(r => r.merged).length)
  assert.equal(totals.closed, snapshot.issues.filter(r => r.closed).length)
  assert.match(read('app/(site)/components/HomeBranchEvolution.jsx'), /href="\/branch-evolution"/)
})
