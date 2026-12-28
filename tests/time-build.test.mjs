import test from 'node:test'
import assert from 'node:assert/strict'
import { compare, measure } from '../scripts/time-build.mjs'

test('失败保留原始退出码且不执行后续步骤', async () => {
  const steps = await measure(['node -v', 'node -e "process.exit(7)"', 'exit 9'])
  assert.deepEqual(steps.map(s => s.code), [0,7])
  assert.ok(steps.every(s => s.ms >= 0))
})
test('中断保留信号及退出码', { skip: process.platform === 'win32' }, async () => {
  const steps = await measure(['kill -TERM $$','exit 9'])
  assert.equal(steps.length, 1)
  assert.equal(steps[0].signal, 'SIGTERM')
  assert.equal(steps[0].code, 143)
})
test('按命令比较上轮成功数据，缺失及失败不给虚构耗时差', () => {
  const current = [{ command:'a', code:0, ms:25 }, { command:'b', code:0, ms:7 }]
  assert.deepEqual(compare(current).map(s => s.deltaMs), [null,null])
  assert.deepEqual(compare(current,[{command:'b',code:1,ms:4},{command:'a',code:0,ms:30}]).map(s => s.deltaMs),[-5,null])
})
