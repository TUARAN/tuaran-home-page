import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planPick, pickRow, pickTop, pickAnswer } from '../bridge/picks.mjs'

const plan = (q, prev, active = true) =>
  planPick(q, prev, { play: [{ name: '甲云包场' }] }, () => active)?.task
const task = plan('给我推荐最近的热播剧')
const today = (n = 0) =>
  new Date(Date.UTC(2026, 11, 29 + n)).toISOString().slice(0, 10)
const row = (title, t = task, host = 'news.cn', date = today()) =>
  pickRow({ title, excerpts: [] }, host, date, t, today)
const live = '电视剧《甲》12月28日在芒果TV开播'
test('平台偏好和明确限制', () => {
  for (const q of [
    '给我推荐最近的热播剧',
    '给我推荐一部最近的热播剧',
    '最近有什么好看的电视剧',
    '芒果TV最近有啥好看的剧',
  ])
    assert.equal(plan(q)?.pick, '电视剧', q)
  for (const q of [
    '最近黄轩的剧是什么',
    '推荐全网热播剧',
    '推荐腾讯热播剧',
    '哪个剧排行第一',
    '推荐短剧',
    '不想看芒果的剧',
    '广州天气',
    '不要联网推荐剧',
    '推荐剧和综艺',
  ])
    assert.equal(plan(q), undefined, q)
  assert.deepEqual(plan('推荐剧', null, false).titles, [])
})
test('证据按作品与时间隔离', () => {
  assert.equal(row(live).length, 1)
  assert.equal(row(live, task, 'news.cn.invalid').length, 0)
  assert.equal(row(live, task, 'news.cn', today(-19)).length, 0)
  for (const x of [
    '电视剧《乙》12月28日优酷开播。芒果TV热播',
    '短剧《甲》芒果TV热播',
    '电视剧《甲》12月31日芒果TV开播',
    '电视剧《甲》芒果TV已下架',
    '综艺《乙》芒果TV热播',
  ])
    assert.equal(row(x).length, 0, x)
  assert.equal(row(live, plan('最近有什么好看的综艺')).length, 0)
})
test('同名优先，追问排除已看', () => {
  const rows = pickTop([...row(live.replace('甲', '乙')), ...row(live)])
  assert.match(pickAnswer(task, rows).text, /芒果TV.*《甲》/)
  const more = plan('再来一部', { state: { pick: '电视剧', seen: ['甲'] } })
  assert.equal(row(live, more).length, 0)
  assert.equal(plan('换一部'), undefined)
})
test('芒果节目页按最近更新期数核实', () => {
  const t = plan('最近有什么好看的综艺')
  for (const [date, count] of [
    ['2026-12-27', 1],
    ['20260725', 0],
    ['20261230', 0],
  ])
    assert.equal(
      row(
        '综艺 更新至' + date + '期 播出：芒果TV 简介：《甲》是一档真人秀',
        t,
        'www.mgtv.com',
        '',
      ).length,
      count,
    )
})
