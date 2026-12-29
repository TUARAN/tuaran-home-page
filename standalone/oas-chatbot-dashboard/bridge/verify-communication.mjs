// Isolated router only. Never import a sender or allow network access.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { router } from './next.mjs'
import { guard } from './guard.mjs'
import { name, link, fallback } from './communication.mjs'
globalThis.fetch = async () => {
  throw Error('offline')
}
const run = guard(
  router('fixture', 'fixture', async () => 'CHAT'),
  'fixture',
)
for (const text of [
  '发消息给小王，提醒他开会',
  '帮我转发',
  '给小王发个消息',
  '个人通信智能体怎么开通',
  '帮我提醒小王开会，只发文字',
  '帮我写一条消息给同事',
  '发给我AI写真卡片',
  '帮我转发验证码',
]) {
  const e = { sender: 'trial-' + randomUUID(), started: Date.now(), text }
  const r = await run(e)
  const c = r.cardPlan?.items[0]
  console.log(e.branch, e.safety.calls, c?.variant, r.text === fallback)
  if (text.includes('只发文字')) {
    assert.equal(r.text, fallback)
    assert(!r.cards?.length)
  } else if (/写一条|写真|验证码/.test(text)) {
    assert(!r.cards?.includes(name))
  } else {
    assert.equal(e.safety.calls, 0)
    assert.equal(e.branch, 'play')
    assert.deepEqual(r.cards, [name])
    assert.match(c.variant, /^P18-[1-5]$/)
    assert.equal(c.button.host, new URL(link).host)
    assert.equal(c.button.label, '立即开通')
    assert.equal(r.cardPlan.floats.length, 0)
    assert.match(r.text, /还没发出/)
    assert.doesNotMatch(JSON.stringify(r), /小王/)
  }
}
