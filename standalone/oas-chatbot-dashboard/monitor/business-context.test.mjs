import test from 'node:test'
import assert from 'node:assert/strict'
import { catalogTopic, explainBusiness, currentTopic, stageTopic } from '../bridge/business-context.mjs'
import { remember, continuePlan, planHint } from '../bridge/session-summary.mjs'
const db = {
  business: [
    { id: 99, name: '芒果卡和芒果包有什么区别', row: ['', '', '主套餐和叠加包不能同时订购。'] },
    { id: 123, name: '怎么设置铃声', row: ['', '', '先打开设置。'] },
  ],
}
function fixture() {
  const session = {}
  let turn = 0
  function send(text, key, branch = 'general') {
    const event = {
      text,
      safety: { turn: ++turn },
      branch: key ? 'business_static' : branch,
      businessKey: key,
    }
    const reply = explainBusiness(session, event, db) ||
      continuePlan(session, event, () => '') || { text: '可以帮你比比套餐' }
    catalogTopic(db, event)
    remember(session, event, reply)
    return { event, reply: reply.text }
  }
  return { session, send }
}
test('a broad comparison preserves the goal, not an invented product pair', () => {
  const { send, session } = fixture()
  send('你能干嘛', null, 'help')
  const offer = send('我想比套餐')
  assert.match(offer.reply, /每月/)
  assert.doesNotMatch(offer.reply, /叠加包|芒果包/)
  assert.equal(offer.event.safety.history, true)
  const next = send('我是广东号码')
  assert.match(next.reply, /广东.*月.*流量/)
  const why = send('啥啊')
  assert.match(why.reply, /广东.*一个月/)
  assert.doesNotMatch(why.reply, /关键词|功能入口|再说一遍/)
  assert.deepEqual(why.event.safety.memory.refs, [1])
  assert.deepEqual(planHint(session).conditions, ['province'])
})
test('catalog titles keep context even if the business number changes', () => {
  const { send } = fixture()
  send('芒果卡和芒果包有什么区别', 'B99')
  assert.match(send('我是广东号码').reply, /广东.*流量/)
  assert.match(send('啥意思').reply, /广东/)
  send('怎么设置铃声', 'B123')
  assert.match(send('没懂').reply, /先打开设置/)
  assert.doesNotMatch(send('我是广东号码').reply, /按广东|可领权益/)
})
test('no topic leakage across senders, unrelated turns, or uncommitted events', () => {
  const { send, session } = fixture()
  const event = { safety: { turn: 1 } }
  stageTopic(event, db.business[0])
  assert.equal(currentTopic(session, { safety: { turn: 2 } }), undefined)
  send('我想比套餐')
  send('我是广东号码')
  assert.doesNotMatch(fixture().send('啥啊').reply, /广东/)
  send('广州天气')
  assert.equal(planHint(session), undefined)
  assert.doesNotMatch(send('啥啊').reply, /广东/)
  assert.equal(send('芒果卡和芒果包有什么区别').event.branch, 'general')
})
test('a model-picked pair cannot invent a second offer', async () => {
  const { missingComparisonTarget } = await import('../bridge/business-context.mjs')
  assert.equal(missingComparisonTarget('能帮我对照看看手机套餐哪个划算', db.business[0]), true)
  assert.equal(missingComparisonTarget('比下套餐和芒果包', db.business[0]), false)
  assert.equal(missingComparisonTarget('套餐选哪个', db.business[1]), false)
})
