import test from 'node:test'
import assert from 'node:assert/strict'
import { numberMatcher } from '../bridge/number-access.mjs'

const local = '13' + '0'.repeat(9)
const canonical = 'tel:+86' + local

test('统一本地与国际区号格式，精确匹配已校验的发送方', () => {
  const list = numberMatcher([local, '+86' + local, ' 86' + local + ' '])
  assert.equal(list.size, 1)
  assert.equal(list.matches(canonical), true)
  for (const sender of [canonical + '1', canonical.slice(0, -1), local, null, { text: canonical }])
    assert.equal(list.matches(sender), false)
  assert.doesNotMatch(JSON.stringify(list), /\d{7}/)
})

test('空名单无人命中，配置异常时整批拒绝且不回显号码', () => {
  assert.equal(numberMatcher([]).matches(canonical), false)
  for (const value of [null, '*', local.slice(1), 123, local + '\n' + local, local + '@example.org'])
    assert.throws(() => numberMatcher([local, value]), { message: 'Invalid number list entry' })
  assert.throws(() => numberMatcher(null))
})

test('名单变更重新构建快照，不受原输入后续修改影响', () => {
  const source = [local]
  const list = numberMatcher(source)
  source.length = 0
  assert.equal(list.matches(canonical), true)
  assert.equal(numberMatcher(source).matches(canonical), false)
})

import { provision, privateMatcher } from '../bridge/number-access.mjs'
import { gatedBridge } from '../bridge/prepare-number-access.mjs'
import { randomBytes } from 'node:crypto'
test('私有配置只保留匹配令牌，缺项或重复时拒绝启用', () => {
  const key = randomBytes(32).toString('hex')
  const config = provision([local], key, 1)
  assert(!JSON.stringify(config).includes(local))
  assert(privateMatcher(config).matches(canonical))
  assert(!privateMatcher(config).matches('tel:+8614' + '0'.repeat(9)))
  assert.throws(() => provision([local, local], key, 2))
  assert.throws(() => privateMatcher({ ...config, tokens: [] }))
})
test('只在校验真实上行后、排队前拦截，入口漂移时停止', () => {
  const source =
    "const event=normalize(parsed,req.headers.address)\n if(!event){count('invalid');return end(204)}\n const id=hash(event.sender+'|'+event.contributionID)"
  const path = './r05/number-access.mjs'
  const candidate = gatedBridge(source, path)
  assert(candidate.indexOf('allowedNumbers.matches') > candidate.indexOf('if(!event)'))
  assert(candidate.indexOf('allowedNumbers.matches') < candidate.indexOf('const id='))
  assert.throws(() => gatedBridge(candidate, path))
  assert.throws(() => gatedBridge(source.replace('normalize', 'other'), path))
})

test('名单外的文字和按钮都在入队前静默结束，回执和名单内保留原路径', () => {
  const source = `if(parsed.receipt)return 'receipt'
    const event=normalize(parsed,req.headers.address)
    if(!event){count('invalid');return end(204)}
    const id=hash(event.sender+'|'+event.contributionID)
    return 'queued'`
  const body = gatedBridge(source, './r05/number-access.mjs').split(
    'const allowedNumbers = privateMatcher()\n',
  )[1]
  const handle = Function('allowedNumbers', 'parsed', 'req', 'normalize', 'count', 'end', 'hash', body)
  const counts = []
  let queued = 0
  const run = (data) =>
    handle(
      numberMatcher([local]),
      data,
      { headers: {} },
      (x) => x.event,
      (k) => counts.push(k),
      (code) => code,
      () => queued++,
    )
  assert.equal(run({ receipt: true }), 'receipt')
  assert.equal(run({}), 204)
  for (const postback of [null, { result: 'matched' }]) {
    assert.equal(run({ event: { sender: 'tel:+8614' + '0'.repeat(9), text: local, postback } }), 204)
  }
  assert.equal(queued, 0)
  assert.deepEqual(counts, ['invalid', 'outsideList', 'outsideList'])
  assert.equal(run({ event: { sender: canonical } }), 'queued')
  assert.equal(queued, 1)
})
