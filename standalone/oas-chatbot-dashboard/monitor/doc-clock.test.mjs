import test from 'node:test'
import assert from 'node:assert/strict'
import { syncClock } from '../public/doc-clock.js'

const start = Date.parse('2026-12-29T17:45:57.019+08:00')
const minute = 60000

test('首次计划前没有记录或有手动记录，均按定时任务倒计时', () => {
  for (const latest of [null, start - 121 * minute]) {
    assert.deepEqual(syncClock(start - 250, latest), {
      next: start,
      countdown: '00:00:01',
      waiting: false,
      delayed: false,
    })
  }
})

test('计划到点后等待记录，半小时超时，迟到的记录不重置计划', () => {
  assert.deepEqual(syncClock(start, null), {
    next: start + 120 * minute,
    countdown: '02:00:00',
    waiting: true,
    delayed: false,
  })
  assert.ok(syncClock(start + 30 * minute, start - 1).delayed)
  assert.deepEqual(syncClock(start + 31 * minute, start + 30 * minute), {
    next: start + 120 * minute,
    countdown: '01:29:00',
    waiting: false,
    delayed: false,
  })
})

test('跨日和标签页休眠后按当前时间恢复', () => {
  const clock = syncClock(Date.parse('2026-12-29T23:59:59.380+08:00'), start)
  assert.equal(clock.next, Date.parse('2026-12-30T01:45:57.019+08:00'))
  assert.equal(clock.countdown, '01:45:58')
})
