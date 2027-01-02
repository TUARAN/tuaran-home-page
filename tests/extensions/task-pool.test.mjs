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

test('忽略旧任务勾选，继续过滤暂停、冷却、额度、账号不匹配和平台占用', () => {
  const pool = samplePool({ mutual: { enabled: false } })
  assert.equal(poolApi.eligibleReason(pool.cards.find((item) => item.taskId === 'timeline'), { pageReady: false }, now), '')
  const cooling = pool.cards.find((item) => item.taskId === 'poster-mutual')
  assert.equal(poolApi.eligibleReason(cooling, {}, now), '冷却中')
  assert.equal(poolApi.eligibleReason(cooling, {}, now + 60000), '')
  assert.equal(poolApi.eligibleReason({ ...cooling, paused: true }, {}, now), '已手动停止')
  const limited = pool.cards.find((item) => item.taskId === 'timeline')
  assert.equal(poolApi.eligibleReason({ ...limited, quotaReached: true }, {}, now), '额度已到')
  assert.equal(poolApi.eligibleReason(limited, { activePlatform: 'x' }, now), '平台执行位已占用')
  assert.equal(poolApi.eligibleReason(limited, { account: 'tuaran003' }, now), '不是当前账号')
})

test('X 优先评论回复，其余任务按分数与等待时长补偿', () => {
  assert.equal(poolApi.chooseNext(samplePool(), {}, now).taskId, 'notifications')
  const pool = samplePool({ likes: { priority: 2 } })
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

test('账号目标优先于定位，负向偏好只降权，同名跨平台隔离，默认均衡', () => {
  const tasks = [{ taskId: 'poster', action: '创作', priority: 5 }, { taskId: 'comment', action: '对话', priority: 5 }]
  const pool = poolApi.buildPool([
    { platform: 'xhs', account: 'same', tasks, persona: { goal: '多评论，少发帖', role: '创作者' } },
    { platform: 'x', account: 'same', tasks, persona: { goal: '学习AI', role: '创作者' } },
    { platform: 'xhs', account: 'other', tasks },
  ], { now })
  assert.deepEqual(pool.cards.map(card => card.score), [1, 9, 9, 5, 5, 5])
  assert.equal(poolApi.eligibleTasks(pool, {}, now).length, 6)
  assert.equal(pool.cards[0].strategy, '对话优先 · 减少创作')
  assert.equal(pool.cards[4].strategy, '均衡轮换')
  assert.match(pool.cards[0].strategyReason, /账号目标/)
  assert.match(pool.cards[2].strategyReason, /账号定位/)
})

test('回执仅携带近期同账号同平台任务的策略和分数，隐藏人设和任务原文', () => {
  const pool = poolApi.buildPool([
    { platform: 'x', account: 'Alice', persona: { goal: '优先私信 个人内容' }, tasks: [
      { taskId: 'reply-dm', reason: '消息正文' },
      { taskId: 'poster', holdReason: 'X 排班已暂停' },
      { taskId: 'timeline', accountMatched: false },
    ] },
    { platform: 'csdn', account: 'Alice', tasks: [{ taskId: 'broadcast', blocked: true }] }
  ], { now })
  poolApi.remember(pool)
  assert.deepEqual(poolApi.reportFor('x', '@alice', now), {
    at: now, strategy: '私信优先', tasks: [
      { id: 'reply-dm', state: 'ready', score: 9, weight: 4 },
      { id: 'poster', state: 'paused', score: 5, weight: 0 },
    ],
  })
  assert.equal(poolApi.reportFor('csdn', 'Alice', now).tasks[0].state, 'blocked')
  assert.equal(poolApi.reportFor('x', 'other', now), null)
  assert.equal(poolApi.reportFor('x', 'alice', now + 120001), null)
})

test('优先关注作者、少回复私信只调整对应任务，不误伤其他评论和创作', () => {
  const pool = poolApi.buildPool([{ platform: 'x', account: 'one', persona: { goal: '优先关注作者，少回复私信' },
    tasks: [
      { taskId: 'mutual-targetFollow', action: '连接' }, { taskId: 'poster', action: '创作' },
      { taskId: 'reply-dm', action: '对话' }, { taskId: 'notifications', action: '对话' },
    ] }], { now })
  assert.deepEqual(pool.cards.map(card => card.strategyWeight), [4, 0, -4, 0])
  assert.equal(pool.cards[0].strategy, '连接优先 · 减少私信')
})

test('群发粉丝私信属于对话，分发、评论和一对一私信偏好不改变群发权重', () => {
  const cards = goal => poolApi.buildPool([
    { platform: 'csdn', account: 'writer', persona: { goal }, tasks: [
      { taskId: 'broadcast', action: '对话' }, { taskId: 'article-comment', action: '对话' },
    ] },
    { platform: 'x', account: 'writer', persona: { goal }, tasks: [
      { taskId: 'community-share', action: '传播' }, { taskId: 'reply-dm', action: '对话' },
    ] },
  ], { now }).cards
  const weights = goal => cards(goal).map(card => card.strategyWeight)
  assert.deepEqual(weights('优先分发'), [0, 0, 4, 0])
  assert.equal(weights('多评论')[0], 0)
  assert.deepEqual(weights('少群发粉丝私信'), [-4, 0, 0, 0])
  assert.deepEqual(weights('优先回复私信，减少群发'), [-4, 0, 0, 4])
  assert.equal(cards('群发私信优先')[0].strategy, '群发优先')
})
