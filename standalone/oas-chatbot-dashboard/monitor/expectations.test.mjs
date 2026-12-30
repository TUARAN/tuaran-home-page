import test from 'node:test'
import assert from 'node:assert/strict'
import { planPick, confirmedPick, pickAnswer, varietyRows } from '../bridge/picks.mjs'
test('综艺优先查证，依据上轮已核实节目承接，切换主题即退出', () => {
  const initial = planPick('最近有什么新综艺吗', null, { play: [] })
  assert.equal(initial.task.pick, '综艺')
  const rows = varietyRows(
    ['甲', '甲', '乙', '丙', '丁'].map((v, i) => ({
      title: '《' + v + '》',
      body: '音乐',
      score: 5 - i,
      host: 'www.mgtv.com',
    })),
  )
  assert.equal(rows.length, 3)
  const answer = pickAnswer(initial.task, rows)
  assert.doesNotMatch(answer.text, /www\.|《丁》/)
  const prev = { lookup: answer.route, state: { pick: '综艺', last: answer.text.split('\n')[0] } }
  assert.match(confirmedPick('有没有推荐', prev), /《甲》/)
  assert.match(confirmedPick('芒果的呢', prev), /芒果TV/)
  assert.equal(confirmedPick('芒果的呢', { ...prev, lookup: 'net_unverified' }), undefined)
  assert.equal(confirmedPick('那芒果卡多少钱', prev), undefined)
  assert.equal(planPick('有没有推荐', null, { play: [] }), undefined)
})
