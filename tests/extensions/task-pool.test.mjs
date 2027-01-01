import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const poolApi = require('../../tools/x-reply-clipboard-extension/taskPool.js')

const now = Date.parse('2027-01-01T12:00:00+08:00')

function samplePool(overrides = {}) {
  return poolApi.buildPool([
    { platform: 'x', account: 'tarsixseveneig1', tasks: [
      { taskId: 'notifications', label: '评论回复', priority: 10, alwaysFirst: true, lastRunAt: now - 60000 },
      { taskId: 'timeline', label: '评论首页', priority: 8, lastRunAt: now - 60000 },
      { taskId: 'likes-posts', label: '点赞帖子', priority: 4, lastRunAt: now - 4 * 60 * 60 * 1000, ...overrides.likes },
      { taskId: 'poster-mutual', label: '发布互关帖', priority: 7, nextAt: now + 60000, ...overrides.mutual },
    ] },
    { platform: 'juejin', account: '1521379823340792', tasks: [
      { taskId: 'feed-article-comment', label: '首页文章评论', priority: 6, ...overrides.juejin },
    ] },
  ], { now })
}

test('统一任务池归一化四平台任务卡并保留平台与账号边界', () => {
  const pool = samplePool()
  assert.equal(pool.version, 1)
  assert.equal(pool.generatedAt, now)
  assert.equal(pool.cards.length, 5)
  const card = pool.cards.find((item) => item.taskId === 'poster-mutual')
  assert.equal(card.platform, 'x')
  assert.equal(card.account, 'tarsixseveneig1')
  assert.equal(card.key, 'x:tarsixseveneig1:poster-mutual')
  assert.equal(poolApi.normalizeCard({ platform: 'unknown', taskId: 'x' }), null)
  assert.equal(poolApi.normalizeCard({ platform: 'x', taskId: '' }), null)
})

test('硬约束过滤掉未排班、冷却、额度、账号不匹配和平台占用', () => {
  const pool = samplePool({ mutual: { enabled: false } })
  assert.equal(poolApi.eligibleReason(pool.cards.find((item) => item.taskId === 'poster-mutual'), {}, now), '未参与排班')
  assert.equal(poolApi.eligibleReason(pool.cards.find((item) => item.taskId === 'timeline'), { pageReady: false }, now), '')
  const cooling = pool.cards.find((item) => item.taskId === 'poster-mutual')
  assert.equal(poolApi.eligibleReason({ ...cooling, enabled: true }, {}, now), '冷却中')
  const limited = pool.cards.find((item) => item.taskId === 'timeline')
  assert.equal(poolApi.eligibleReason({ ...limited, quotaReached: true }, {}, now), '额度已到')
  assert.equal(poolApi.eligibleReason(limited, { activePlatform: 'x' }, now), '平台执行位已占用')
  assert.equal(poolApi.eligibleReason(limited, { account: 'tuaran003' }, now), '不是当前账号')
})

test('默认选择评论回复优先，其他任务按分数与等待时长补偿', () => {
  const pool = samplePool()
  const first = poolApi.chooseNext(pool, {}, now)
  assert.equal(first.taskId, 'notifications')
  const noReply = poolApi.buildPool([{ platform: 'x', account: 'tarsixseveneig1', tasks: [
    { taskId: 'timeline', priority: 8, lastRunAt: now - 5 * 60000 },
    { taskId: 'likes-posts', priority: 4, lastRunAt: now - 4 * 60 * 60 * 1000 },
  ] }], { now })
  assert.equal(poolApi.chooseNext(noReply, {}, now).taskId, 'likes-posts')
  assert.equal(poolApi.chooseNext(pool, { platform: 'juejin' }, now).taskId, 'feed-article-comment')
})

test('Harness 选择经过统一校验，非法选择回退而不直接执行', () => {
  const pool = samplePool()
  const valid = poolApi.validateSelection(pool, { platform: 'x', account: 'tarsixseveneig1', taskId: 'timeline' }, {}, now)
  assert.equal(valid.ok, true)
  assert.equal(valid.taskId, 'timeline')
  const wrongAccount = poolApi.validateSelection(pool, { platform: 'x', account: 'tuaran003', taskId: 'timeline' }, {}, now)
  assert.equal(wrongAccount.ok, false)
  const cooling = poolApi.validateSelection(pool, { platform: 'x', account: 'tarsixseveneig1', taskId: 'poster-mutual' }, {}, now)
  assert.equal(cooling.ok, false)
  assert.equal(cooling.reason, '冷却中')
  const unknown = poolApi.validateSelection(pool, { platform: 'x', taskId: 'not-real' }, {}, now)
  assert.equal(unknown.ok, false)
})
