import assert from 'node:assert/strict'
import test from 'node:test'

import {
  followBackRate,
  loadXOutcomeMetrics,
  netFollowerGain,
  normalizeXOutcomes,
  recordXOutcomes,
  replyReceivedRate,
} from '../../lib/x/actionOutcomes.js'
import { normalizeCommunityActionReport, recordCommunityActionReport } from '../../lib/community/communityActions.js'
import { OUTCOME_FOOTNOTE, agentReportState, presentOutcome } from '../../lib/x/workbench/observeCore.js'

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.UTC(2026, 11, 15, 6)
const BANNED = /不是.+而是|本页|本篇|下面|接下来/

test('outcomes 上报只收合法读数，重复项合并', () => {
  assert.equal(normalizeXOutcomes(null), null)
  assert.equal(normalizeXOutcomes({ followers: { count: 10, observedAt: NOW } }, { now: NOW }), null, '没有账号不收')
  assert.equal(normalizeXOutcomes({ accountHandle: 'other', followers: { count: 10, observedAt: NOW } }, { accountHandle: 'TuaranX', now: NOW }), null, '不收别的账号')
  const out = normalizeXOutcomes({
    accountHandle: '@TuaranX',
    followers: { count: 1234, following: 300, observedAt: NOW - 1000 },
    sightings: [
      { handle: '@Alice', seenAt: NOW - 5000 },
      { handle: 'alice', seenAt: NOW - 1000 },
      { handle: 'tuaranx', seenAt: NOW },
      { handle: 'bad handle!', seenAt: NOW },
      { handle: 'old', seenAt: NOW - 40 * DAY },
    ],
    posts: [
      { id: '1888000000000000001', postedAt: NOW - 2 * DAY, replies: 1, likes: 3, observedAt: NOW - 10 },
      { id: '1888000000000000001', replies: 0, likes: 5, observedAt: NOW },
      { id: 'abc', replies: 1, likes: 1, observedAt: NOW },
      { id: '1888000000000000002', replies: -1, likes: 1, observedAt: NOW },
    ],
  }, { accountHandle: 'TuaranX', now: NOW })
  assert.equal(out.accountHandle, 'tuaranx')
  assert.deepEqual(out.followers, { count: 1234, following: 300, observedAt: NOW - 1000 })
  assert.deepEqual(out.sightings, [{ handle: 'alice', firstSeenAt: NOW - 5000, lastSeenAt: NOW - 1000 }])
  assert.equal(out.posts.length, 1)
  assert.equal(out.posts[0].replies, 1)
  assert.equal(out.posts[0].likes, 5)
  assert.equal(out.posts[0].observedAt, NOW)
})

test('上报事件带 resultId，旧库缺列时退回旧插入', async () => {
  const report = {
    deviceId: 'device-12345678',
    platform: 'x',
    extensionVersion: '5.23.0',
    accountHandle: 'TuaranX',
    events: [
      { id: 'event-0000001', task: 'timeline-reply', result: 'success', targetId: '1777', resultId: '1888000000000000001', occurredAt: NOW },
      { id: 'event-0000002', task: 'timeline-reply', result: 'failed', targetId: '1778', resultId: '1888000000000000002', occurredAt: NOW },
    ],
    outcomes: { followers: { count: 50, observedAt: NOW } },
  }
  const normalized = normalizeCommunityActionReport(report, NOW)
  assert.equal(normalized.events[0].resultId, '1888000000000000001')
  assert.equal(normalized.events[1].resultId, '', '失败动作没有产出')
  assert.equal(normalized.outcomes.accountHandle, 'tuaranx')

  const inserts = []
  const legacyDb = {
    prepare(sql) {
      const text = String(sql)
      return {
        bind(...values) { this.values = values; return this },
        async run() {
          if (text.includes('community_action_events')) {
            if (text.includes('result_id')) throw new Error('D1_ERROR: table community_action_events has no column named result_id')
            inserts.push(this.values)
            return { meta: { changes: 1 } }
          }
          if (text.includes('x_follower_snapshots')) throw new Error('D1_ERROR: no such table: x_follower_snapshots')
          return { meta: { changes: 1 } }
        },
        async first() { return null },
        async all() { return { results: [] } },
      }
    },
  }
  const recorded = await recordCommunityActionReport(legacyDb, report, NOW)
  assert.equal(recorded.accepted, 2)
  assert.equal(inserts.length, 2)
  assert.equal(recorded.outcomesSaved, false)
})

test('回查数据写入汇总与带时间的观察表，粉丝快照按北京时间日期', async () => {
  const statements = []
  const db = {
    prepare(sql) { return { sql, bind(...values) { this.values = values; return this } } },
    async batch(list) { statements.push(...list) },
  }
  const outcomes = normalizeXOutcomes({
    accountHandle: 'tuaranx',
    followers: { count: 99, observedAt: Date.UTC(2026, 11, 14, 17), followersApproximate: true },
    sightings: [{ handle: 'bob', seenAt: NOW }],
    posts: [{ id: '1888000000000000001', replies: 2, likes: 0, observedAt: NOW }],
  }, { accountHandle: 'tuaranx', now: NOW })
  const saved = await recordXOutcomes(db, outcomes, { deviceId: 'd1', now: NOW })
  assert.deepEqual(saved, { saved: true, followers: 1, sightings: 1, posts: 1 })
  assert.equal(statements.length, 4)
  assert.equal(statements[0].values[1], '2026-12-15')
  assert.match(statements[0].sql, /followers_approximate/)
  assert.equal(statements[0].values[6], 1)
  assert.match(statements[1].sql, /MIN\(x_follower_sightings\.first_seen_at/)
  assert.match(statements[2].sql, /MAX\(x_post_outcomes\.replies/)
})

test('缩写粉丝数按约数保存并参与净增粉，展示带约数说明', () => {
  const out = normalizeXOutcomes({
    accountHandle: 'TuaranX',
    followers: { count: 10700, following: 8805, followersApproximate: true, observedAt: NOW },
  }, { accountHandle: 'TuaranX', now: NOW })
  assert.deepEqual(out.followers, {
    count: 10700, following: 8805, observedAt: NOW, followersApproximate: true,
  })
  const gain = netFollowerGain([
    { date: '2026-12-15', followers: 10700, followersApproximate: true },
    { date: '2026-12-08', followers: 10500 },
  ])
  assert.deepEqual(gain, { value: 200, days: 7, from: '2026-12-08', to: '2026-12-15', followers: 10700, approximate: true })
  assert.deepEqual(presentOutcome('netFollowers', gain), {
    value: '约 +200', sample: '2026-12-08 起 7 天（X 缩写读数）',
  })
})

test('净增粉取最接近 7 天前的读数，不够时为空', () => {
  assert.equal(netFollowerGain([{ date: '2026-12-15', followers: 100 }]), null)
  assert.equal(netFollowerGain([{ date: '2026-12-15', followers: 100 }, { date: '2026-11-30', followers: 80 }]), null)
  assert.deepEqual(netFollowerGain([
    { date: '2026-12-15', followers: 120 },
    { date: '2026-12-14', followers: 118 },
    { date: '2026-12-08', followers: 100 },
    { date: '2026-12-07', followers: 99 },
  ]), { value: 20, days: 7, from: '2026-12-08', to: '2026-12-15', followers: 120 })
  assert.equal(netFollowerGain([
    { date: '2026-12-15', followers: 90 },
    { date: '2026-12-12', followers: 95 },
  ]).value, -5)
})

test('回关率：关注前已是粉丝的不进分母，没有粉丝列表读数时为空', () => {
  const followedAt = NOW - 10 * DAY
  const rows = [
    { followedAt, firstSeenAt: followedAt + 2 * DAY },
    { followedAt, firstSeenAt: followedAt + 9 * DAY },
    { followedAt, firstSeenAt: null },
    { followedAt, firstSeenAt: followedAt - 3 * DAY },
  ]
  assert.deepEqual(followBackRate(rows), { value: 1 / 3, back: 1, total: 3 })
  assert.equal(followBackRate(rows, { covered: false }), null)
  assert.equal(followBackRate([]), null)
})

test('被回复率：发出不满一天就读到的不算', () => {
  const sentAt = NOW - 10 * DAY
  assert.deepEqual(replyReceivedRate([
    { sentAt, observedAt: sentAt + 2 * DAY, replies: 1 },
    { sentAt, observedAt: sentAt + 3 * DAY, replies: 0 },
    { sentAt, observedAt: sentAt + 60 * 1000, replies: 0 },
  ]), { value: 0.5, replied: 1, total: 2 })
  assert.equal(replyReceivedRate([]), null)
})

test('读取指标：缺表时标记 unavailable，不抛错', async () => {
  const db = {
    prepare() {
      return {
        bind() { return this },
        async all() { throw new Error('D1_ERROR: no such table: x_follower_snapshots') },
        async first() { return null },
      }
    },
  }
  const result = await loadXOutcomeMetrics(db, { handles: ['TuaranX'], now: NOW })
  assert.equal(result.unavailable, true)
})

test('读取指标：按账号算三项', async () => {
  const db = {
    prepare(sql) {
      const text = String(sql)
      return {
        bind(...values) { this.values = values; return this },
        async all() {
          if (text.includes('x_follower_snapshots')) {
            assert.match(text, /followers, following, observed_at AS observedAt/)
            assert.match(text, /ORDER BY snapshot_date DESC/)
            return { results: [{ date: '2026-12-15', followers: 30, following: 0, observedAt: NOW }, { date: '2026-12-08', followers: 25 }] }
          }
          if (text.includes('mutual-target-follow')) return { results: [{ followedAt: NOW - 10 * DAY, firstSeenAt: NOW - 9 * DAY }, { followedAt: NOW - 10 * DAY, firstSeenAt: null }] }
          if (text.includes('x_post_observations')) {
            assert.deepEqual(this.values.slice(0, 3), ['timeline-reply', 'kol-reply', 'tuaranx'])
            return { results: [{ sentAt: NOW - 9 * DAY, observedAt: NOW - 2 * DAY, replies: 3 }] }
          }
          throw new Error(`unexpected ${text}`)
        },
        async first() { return { n: 12 } },
      }
    },
  }
  const result = await loadXOutcomeMetrics(db, { handles: ['TuaranX'], now: NOW })
  const metrics = result.metrics.get('tuaranx')
  assert.deepEqual(result.audiences.get('tuaranx'), { followers: 30, following: 0, observedAt: NOW })
  assert.equal(metrics.netFollowers.value, 5)
  assert.deepEqual(metrics.followBackRate, { value: 0.5, back: 1, total: 2 })
  assert.deepEqual(metrics.replyRate, { value: 1, replied: 1, total: 1 })
})

test('读取指标：缩写快照在 audience 和净增粉上保留约数标记', async () => {
  const db = {
    prepare(sql) {
      const text = String(sql)
      return {
        bind() { return this },
        async all() {
          if (text.includes('x_follower_snapshots')) {
            return { results: [
              { date: '2026-12-15', followers: 10700, following: 8805, observedAt: NOW, followersApproximate: 1, followingApproximate: 0 },
              { date: '2026-12-08', followers: 10500, following: 8800, observedAt: NOW - 7 * DAY, followersApproximate: 0, followingApproximate: 0 },
            ] }
          }
          if (text.includes('mutual-target-follow')) return { results: [] }
          return { results: [] }
        },
        async first() { return { n: 0 } },
      }
    },
  }
  const result = await loadXOutcomeMetrics(db, { handles: ['TuaranX'], now: NOW })
  assert.deepEqual(result.audiences.get('tuaranx'), {
    followers: 10700, following: 8805, observedAt: NOW, followersApproximate: true,
  })
  assert.equal(result.metrics.get('tuaranx').netFollowers.approximate, true)
})

test('卡片状态区分未采集、零动作和已汇总；指标展示带样本', () => {
  assert.equal(agentReportState({}, { ready: false }), 'loading')
  assert.equal(agentReportState({ comments: null }), 'missing')
  assert.equal(agentReportState({ comments: 0, likes: 0, follows: 0, followBacks: 0 }), 'idle')
  assert.equal(agentReportState({ comments: 0, followBacks: 2 }), 'active')
  assert.deepEqual(presentOutcome('netFollowers', { value: 3, days: 7, from: '2026-12-08' }), { value: '+3', sample: '2026-12-08 起 7 天' })
  assert.deepEqual(presentOutcome('followBackRate', { value: 0.25, back: 1, total: 4 }), { value: '25%', sample: '1/4 个关注' })
  assert.deepEqual(presentOutcome('replyRate', null), { value: null, sample: '' })
  assert.equal(BANNED.test(OUTCOME_FOOTNOTE), false)
})
