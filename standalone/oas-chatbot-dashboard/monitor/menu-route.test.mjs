import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inspectMenu, menuDecoder } from '../bridge/menu-route.mjs'
import { menuRoutes, validPostback, postbackText } from '../lib/audit-postback.js'

const db = { play: [], business: [] }
for (const r of menuRoutes) {
  db[r.key.startsWith('P') ? 'play' : 'business'].push({ id: +r.key.slice(1), name: r.key })
}
const decode = menuDecoder(x => {
  const { p, k, type, invalid } = x.button
  delete x.button
  x.postback = { source: p, type, key: 'none', label: 'none',
    result: invalid ? 'invalid' : type === 'action' ? 'action' : k === '绑定龙虾' ? 'retired' : 'unknown' }
  return x
}, menuRoutes, db)
const click = (k, extra) => decode({ button: { p: 'menu', type: 'reply', k, ...extra } })

test('registered audit titles require an exact pair and correct source', () => {
  for (const r of menuRoutes) {
    const { postback: p, text } = click(r.keyword, { title: r.title })
    assert.equal(text, r.key)
    assert.ok(validPostback(p, 'accepted'))
    assert.ok(postbackText(p).detail.includes(r.title))
    assert.ok(postbackText(p).detail.includes(r.keyword))
    assert.equal(validPostback({ ...p, source: 'card' }, 'accepted'), false)
    assert.equal(validPostback({ ...p, label: 'private' }, 'accepted'), false)
    assert.equal(click(r.keyword, { title: 'other' }).postback.label, 'none')
  }
})
test('unknown menus never authorize a direct action or leak metadata', () => {
  for (const [k, result] of [['会员活动有哪些','semantic'], ['新的入口','clarify'],
    ['重置套餐','clarify'], ['套餐13800000000','clarify'], ['secret-unknown','unknown'], ['绑定龙虾','retired']]) {
    const { postback: p, text } = click(k, { title: '订单查询' })
    assert.equal(p.result, result)
    assert.ok(!JSON.stringify(p).includes(k))
    const routed = ['semantic','clarify'].includes(result)
    assert.ok(validPostback(p, routed ? 'queued' : 'silent'))
    if (routed) assert.equal(validPostback(p, 'silent'), false)
    if (result !== 'semantic') assert.notEqual(text, k)
  }
  assert.equal(click('订单查询', { type: 'action' }).postback.result, 'action')
  assert.equal(click('订单查询', { invalid: true }).postback.result, 'invalid')
  assert.equal(click('订单查询', { p: 'card' }).postback.result, 'unknown')
})
test('inventory flags menu changes without logging external labels', () => {
  const item = (k, displayText) => ({reply:{displayText,postback:{data:JSON.stringify({p:'menu',k})}}})
  const r = inspectMenu({menu:{entries:[item('订单查询','订单查询'),item('订单查询','新标题'),
    {menu:{entries:[item('private'),{reply:{}}]}}]}}, menuRoutes)
  assert.deepEqual(r, { replies:4, invalid:1, duplicate:1, unknown:1, renamed:1,
    missing:menuRoutes.filter(v=>v.key!=='B28').map(v=>v.key) })
})
