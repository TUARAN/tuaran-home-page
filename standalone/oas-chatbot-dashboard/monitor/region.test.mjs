import test from 'node:test'
import assert from 'node:assert/strict'
import { regionReply } from '../bridge/region.mjs'

function session(code = 'B10', until = Date.now() + 600000) {
  const bank = new Map([['a', { code, until, turn: 3, root: 3 }]])
  return (text, turn = 4, user = 'a', postback) => {
    const event = { text, safety: { turn }, postback }
    const reply = regionReply(event, bank.get(user), bank, user, {
      key: code,
      kind: ['B10', 'B11'].includes(code) ? 'rights' : /^B[1-5]$/.test(code) ? 'plan' : 'service',
    })
    return { event, reply, saved: bank.get(user) }
  }
}
test('权益介绍后补充省份、重复、纠正，不改变有效期', () => {
  const until = Date.now() + 600000
  const ask = session('B10', until)
  const a = ask('我是广东号码')
  assert.match(a.reply.text, /广东.*会员.*我的权益.*可领权益/)
  assert.equal(a.event.branch, 'business_static')
  assert.equal(a.event.safety.history, true)
  assert.equal(a.saved.until, until)
  assert.equal(a.saved.code, 'B10')
  assert.match(ask('我是广东号码', 5).reply.text, /广东.*10086/)
  assert.match(ask('我的号码归属地是浙江省', 6).reply.text, /浙江.*可领权益/)
  assert.equal(ask('我是广东号码', 7, 'b').reply, undefined)
})
test('第三次补充同一省份，给出具体核实问法', () => {
  const ask = session()
  ask('我是广东号码')
  ask('我是广东号码', 5)
  assert.match(ask('我是广东号码', 6).reply.text, /10086.*广东.*在哪领/)
})
test('省份与套餐条件，不承诺当地价格或办理资格', () => {
  for (const text of ['我是广东移动的号码', '我是内蒙古号码', '上海移动呢', '广东号能办吗']) {
    const { reply } = session('B3')(text)
    assert.match(reply.text, /当地资费/)
    assert.doesNotMatch(reply.text, /\d+元/)
  }
})
test('不跨话题、过期、菜单、隐私及非业务问题', () => {
  for (const q of [
    '我是广东号码，查天气',
    '她是广东人',
    '我在广东',
    '广东号码13800000000',
    '广东号码怎么退订',
    '我是广东号码，帮我查余额',
  ])
    assert.equal(session()(q).reply, undefined)
  for (const code of ['P1', 'CURRENT', 'GENERAL', 'B35'])
    assert.equal(session(code)('我是广东号码').reply, undefined)
  assert.equal(session()('我是广东号码', 6).reply, undefined)
  assert.equal(session()('我是广东号码', 4, 'a', {}).reply, undefined)
  assert.equal(session('B10', Date.now() - 1)('我是广东号码').reply, undefined)
})

test('产品介绍和权益介绍两种路由都保留查询入口，不让用户重述', () => {
  for (const code of ['B1', 'B2', 'B3', 'B4', 'B5', 'B10', 'B11']) {
    const { reply } = session(code)('我是广东号码')
    assert.match(reply.text, /广东.*权益.*可领权益/)
    assert.doesNotMatch(reply.text, /关键词|稍后再试|我记得|你刚才说的/)
  }
})
