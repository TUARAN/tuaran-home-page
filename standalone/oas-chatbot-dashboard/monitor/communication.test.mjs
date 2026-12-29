import test from 'node:test'
import assert from 'node:assert/strict'
import { communicationIntent, checkPlaySnapshot, name, intro, fallback } from '../bridge/communication.mjs'

test('代传、提醒和开通走通信服务，答复明确消息未发出', () => {
  for (const q of [
    '发消息给小王，提醒他开会',
    '给小王发个消息',
    '把这个转发给同事',
    '帮我转发',
    '帮我通知一下老板',
    '提醒小王明天交材料',
    '个人通信智能体怎么开通',
  ])
    assert.ok(communicationIntent(q), q)
  for (const q of [
    '发给我AI写真卡片',
    '提醒功能怎么关',
    '通知书是什么',
    '别提醒小王了',
    '发消息给我看看',
    '帮我写一条消息给同事',
    '为什么发不出消息',
    '帮我查询消息记录',
    '帮我转发验证码',
  ])
    assert.equal(communicationIntent(q), false, q)
  for (const text of [intro, fallback]) assert.match(text, /还没发出/)
  assert.doesNotMatch(fallback, /点击|立即开通/)
})

test('同步前拒绝漏项、重复与换序，避免玩法编号对应错误', () => {
  const rows = [['AI写真'], [name]]
  checkPlaySnapshot(rows, rows)
  for (const data of [rows.slice(0, 1), [rows[1], rows[1]], rows.slice().reverse()])
    assert.throws(() => checkPlaySnapshot(rows, data), /不一致/)
})
