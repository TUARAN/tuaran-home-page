import { stageTopic } from '../bridge/business-context.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  continuePlan,
  remember,
  publicMemory,
  rememberPublic,
  planHint,
  idleMs,
} from '../bridge/session-summary.mjs'
const source = () => '流量版每月59元含100分钟通话、20GB通用流量，79元含150分钟、30GB通用流量。'
function scenario() {
  const session = {}
  let turn = 0
  function send(text, code, model = false) {
    const event = {
      text,
      safety: { turn: ++turn },
      businessKey: code,
      branch: code ? 'business_static' : 'general',
    }
    const result = continuePlan(session, event, source, model)
    if (code)
      stageTopic(event, {
        id: Number(code.slice(1)),
        name: code === 'B10' ? '芒果卡有什么权益' : '芒果卡流量版套餐包含什么',
      })
    remember(session, event)
    return result?.text
  }
  send('芒果卡有什么权益', 'B10')
  send('我是广东号码', 'B10')
  return { send, session }
}
test('five recent turns fold into bounded state; explicit corrections win', () => {
  const { send, session } = scenario()
  send('我每个月用50G流量')
  send('我现在的套餐是99元')
  send('我喜欢看芒果TV')
  assert.match(send('那你觉得我有必要换吗'), /50GB.*99元.*20GB.*芒果 TV.*广东/)
  send('流量说错了，其实是35G')
  for (let n = 0; n < 12; n++) assert.match(send('换芒果卡划算吗'), /35GB.*99元.*5GB.*广东/)
  assert.equal(session.plan.recent.length, 5)
  assert.deepEqual(session.plan.base, { province: '广东', gb: 35, price: 99, tv: true })
  assert.doesNotMatch(JSON.stringify(session), /50G|我现在|流量说错/)
  assert.doesNotMatch(JSON.stringify(planHint(session)), /广东|35|99/)
})
test('scope, sender separation, private messages and topic change', () => {
  const { send, session } = scenario()
  send('我每个月用50G流量')
  assert.equal(send('明天广州天气'), undefined)
  assert.equal(planHint(session), undefined)
  assert.equal(send('有必要换吗'), undefined)
  assert.match(send('回到套餐，换芒果卡划算吗'), /50GB.*广东/)
  assert.equal(send('我的号码13800000000，月费99元'), undefined)
  assert.doesNotMatch(JSON.stringify(session), /138|99/)
  assert.equal(continuePlan({}, { text: '那换吗' }, source), undefined)
})
test('budget, correction and model-directed comparison do not invent a local offer', () => {
  const { send } = scenario()
  send('我用25GB流量')
  send('我的预算是60元')
  assert.match(send('按我的情况你怎么看', undefined, true), /预算60元.*59元.*5GB/)
  assert.match(send('我的预算改成80元'), /预算80元.*79元/)
  assert.equal(send('想换手机划算吗'), undefined)
})
test('only bounded verified public labels survive, without questions or answers', () => {
  const session = {}
  for (let turn = 1; turn <= 9; turn++)
    rememberPublic(
      session,
      {
        turn,
        entities: [{ type: 'person', name: '嘉宾' + String.fromCharCode(64 + turn) }],
        q: '隐私',
        a: '私密',
      },
      turn,
    )
  rememberPublic(session, { turn: 10, entities: [{ type: 'person', name: '禁止' }], unresolved: true }, 10)
  assert.equal(publicMemory(session, 10, 10).length, 1)
  assert.equal(session.publicLabels.items.length, 6)
  assert.doesNotMatch(JSON.stringify(session), /禁止|私密|隐私/)
  assert.deepEqual(publicMemory(session, 20, 9 + idleMs), [])
})

test('only a self-declared price in an active comparison is eligible for the local handler', async () => {
  const { declaredPrice } = await import('../bridge/session-summary.mjs')
  const { session } = scenario()
  assert.equal(declaredPrice(session, '我现在的套餐是99元'), true)
  for (const q of [
    '帮我查现在的套餐',
    '我的套餐是99元吗',
    '我现在的套餐是99元，验证码123456',
    '我的套餐是13800000000元',
  ])
    assert.equal(declaredPrice(session, q), false)
  assert.equal(declaredPrice({}, '我现在的套餐是99元'), false)
})

test('quoted offers and other people do not overwrite personal facts', () => {
  const { send } = scenario()
  send('我每月用50GB流量')
  send('我现在的套餐是99元')
  send('芒果卡套餐59元吗？', 'B3')
  send('同事的套餐月费是39元', 'B3')
  assert.match(send('换芒果卡划算吗'), /50GB.*99元/)
})

test('product overview reuses the FAQ and never strips qualifications', async () => {
  const { benefitQuestion } = await import('../bridge/session-summary.mjs')
  assert.equal(benefitQuestion('芒果卡优势'), '芒果卡有什么权益')
  for (const q of [
    '广东芒果卡有哪些权益',
    '芒果卡权益怎么领',
    '芒果卡优势和缺点',
    '芒果卡套餐和芒果包哪个好',
  ])
    assert.equal(benefitQuestion(q), q)
})
