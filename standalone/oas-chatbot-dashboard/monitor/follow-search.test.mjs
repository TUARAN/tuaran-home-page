import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nativeTurn, resume, rememberSearch, queriesFor } from '../bridge/follow-search.mjs'
const plan = (topic) => ({ kind: 'web', topic })
test('OpenClaw scopes are separate across users, intents, reset and idle timeout', () => {
  const a = {},
    id = nativeTurn(a, 'answer', null, 1, 0)
  assert.notEqual(nativeTurn(a, 'planner', null, 1, 0), id)
  assert.notEqual(nativeTurn({}, 'answer', { turn: 1 }, 2, 1), id)
  for (let turn = 2; turn <= 5; turn++) {
    assert.equal(nativeTurn(a, 'answer', { turn: turn - 1 }, turn, (turn - 1) * 599999), id)
  }
  assert.notEqual(nativeTurn(a, 'answer', { turn: 5 }, 6, 5 * 599999), id)
  const b = {},
    before = nativeTurn(b, 'planner', null, 1, 0)
  const after = nativeTurn(b, 'planner', { turn: 1 }, 2, 600000)
  assert.notEqual(after, before)
  assert.notEqual(nativeTurn(b, 'planner', null, 3, 600001), after)
})
test('the model can request continuation without passing arbitrary search text', () => {
  const task = { ...plan('音乐节'), need: 'fresh', focus: '演出安排' }
  const state = rememberSearch(task, { route: 'net_unverified' }, '周末有哪些音乐节', {})
  const second = resume({ state }, plan).task
  assert.equal(second.topic, task.topic)
  assert.equal(second.focus, task.focus)
  assert.equal(second.context, true)
  assert.notDeepEqual(queriesFor(second, '2026-12-29', 'q'), queriesFor(task, '2026-12-29', 'q'))
  assert.equal(
    resume({ state }, () => null),
    undefined,
  )
  assert.equal(resume({ state: { pending: { ...state.pending, attempt: 2 } } }, plan), undefined)
  assert.equal(resume(null, plan), undefined)
  const good = rememberSearch(task, { route: 'net_search', text: '公开答案及来源' }, '周末有哪些音乐节', {})
  assert.equal(resume({ state: good, lookup: 'net_search' }, plan).replay, '公开答案及来源')
})
