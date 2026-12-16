import test from 'node:test'
import assert from 'node:assert/strict'

import { countLoginsToday } from '../../lib/admin/overviewLoginCounts.mjs'

const todayStart = 1_700_000_000_000

test('今天登录过的账号计入今日登录', () => {
  const count = countLoginsToday(
    [
      { id: 'acct_new', lastSeenAt: todayStart + 60_000 },
      { id: 'acct_old', lastSeenAt: todayStart - 1 },
    ],
    [],
    todayStart,
  )
  assert.equal(count, 1)
})

test('今天仍在登录态里阅读的人计入今日登录', () => {
  const count = countLoginsToday(
    [{ id: 'acct_tuaran', lastSeenAt: todayStart - 86_400_000 }],
    ['acct_tuaran'],
    todayStart,
  )
  assert.equal(count, 1)
})

test('同一个人登录和阅读只计一次', () => {
  const count = countLoginsToday(
    [
      { id: 'acct_tuaran', lastSeenAt: todayStart + 1_000 },
      { id: 'acct_other', lastSeenAt: todayStart + 2_000 },
    ],
    ['acct_tuaran', 'acct_reader', ''],
    todayStart,
  )
  assert.equal(count, 3)
})

test('没有登录、也没有登录读者时是 0', () => {
  assert.equal(countLoginsToday([], [], todayStart), 0)
  assert.equal(countLoginsToday(null, null, todayStart), 0)
})
