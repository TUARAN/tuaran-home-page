import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  nativeTurn,
  refineSearch,
  timelyRequest,
  resumeSearch,
  rememberSearch,
  queriesFor,
  followHint,
  pairAnswer,
} from '../bridge/follow-search.mjs'

const plan = (topic) => ({ kind: 'web', topic })
const question = '最近有没有比较火的cp'
const first = refineSearch(plan(question), question)
const prev = { state: rememberSearch(first, { route: 'net_unverified' }, question, {}) }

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
test('pending public search survives failed evidence and reuses only checked topic', () => {
  const second = resumeSearch('那能回答吗', prev, plan)
  assert.equal(second.topic, question)
  assert.equal(second.context, true)
  assert.notDeepEqual(queriesFor(first, '2026-12-29', 'q'), queriesFor(second, '2026-12-29', 'q'))
  assert.match(resumeSearch('综艺里的呢', prev, plan).topic, /综艺/)
  for (const next of ['芒果卡多少钱', '清空会话', '我想查订单', '查一下我的手机号']) {
    assert.equal(resumeSearch(next, prev, plan), undefined)
  }
  assert.equal(
    resumeSearch('那能回答吗', prev, () => null),
    undefined,
  )
  assert.equal(resumeSearch('那能回答吗', null, plan), undefined)
  assert.match(followHint(second, { route: 'net_unverified' }).text, /CP/)
  const generic = rememberSearch(plan('近期广州演出'), { route: 'net_error' }, '广州演出', {})
  assert.equal(resumeSearch('再查一下', { state: generic }, plan).topic, '近期广州演出')
  assert.equal(rememberSearch(first, { route: 'net_search' }, question, {}).pending, undefined)
})
test('source id, date and verbatim pairing required', () => {
  const evidence = [{ title: '近期荧幕搭档', body: '白云与青山', date: '2026-12-20', host: 'example.org' }]
  const result = (name, id = 1, rows = evidence) => pairAnswer({ pairs: [{ name, id }] }, rows)
  assert.equal(result('虚构组合'), 'evidence_weak')
  assert.equal(result('白云与青山', 2), 'evidence_weak')
  assert.equal(result('白云与青山', 1, [{ ...evidence[0], date: '' }]), 'evidence_weak')
  assert.match(result('白云与青山').text, /白云与青山.*\n来源：example.org/)
})

test('topic formatting cannot start a new search', () => {
  assert.equal(resumeSearch(question, null, plan), undefined)
  assert.equal(timelyRequest(question), true)
  for (const q of [
    '最近热门 CP 是什么意思',
    '帮我写一条热门 CP 文案',
    '不要联网，最近有什么火的CP',
    '解释一下CP',
  ]) {
    assert.equal(timelyRequest(q), false)
    assert.equal(resumeSearch(q, null, plan), undefined)
  }
})
