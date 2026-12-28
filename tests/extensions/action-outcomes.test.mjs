import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const { createOutcomeStore } = require('../../tools/x-reply-clipboard-extension/outcomeStore.js')
const { createOutcomeObserver, exactCount, approximateCount, pageKind } = require('../../tools/x-reply-clipboard-extension/outcomeObserver.js')

const NOW = Date.UTC(2026, 11, 15, 6)

function memoryStorage() {
  const values = {}
  return {
    values,
    async get(key) { return { [key]: values[key] } },
    async set(patch) { Object.assign(values, JSON.parse(JSON.stringify(patch))) },
  }
}

test('回查暂存：只收已知评论 id，确认后删掉已送出的部分', async () => {
  let now = NOW
  const store = createOutcomeStore(memoryStorage(), () => now)
  assert.equal(await store.rememberResult({ task: 'timeline-reply', result: 'success', resultId: '1888000000000000001', accountHandle: '@TuaranX', occurredAt: NOW }), true)
  assert.equal(await store.rememberResult({ task: 'mutual-target-follow', result: 'success', resultId: '1888000000000000002', accountHandle: 'tuaranx' }), false)
  assert.deepEqual(await store.knownResultIds('TuaranX'), ['1888000000000000001'])

  await store.recordObservation({
    accountHandle: 'TuaranX',
    followers: { count: 321, following: 100, observedAt: NOW },
    sightings: [{ handle: 'Alice', seenAt: NOW - 1000 }, { handle: 'tuaranx', seenAt: NOW }],
    posts: [
      { id: '1888000000000000001', replies: 2, likes: 1, observedAt: NOW },
      { id: '1999999999999999999', replies: 9, likes: 9, observedAt: NOW },
    ],
  })
  const pending = await store.pendingOutcomes('tuaranx')
  const wire = store.wireOutcomes(pending)
  assert.deepEqual(wire.followers, { count: 321, following: 100, observedAt: NOW })
  assert.deepEqual(wire.sightings, [{ handle: 'alice', firstSeenAt: NOW - 1000, seenAt: NOW - 1000 }])
  assert.deepEqual(wire.posts.map((post) => post.id), ['1888000000000000001'])
  assert.equal('_sightingsLastSeen' in wire, false)

  // 送出后又读到更新的评论数据，确认时保留新读数。
  now += 5000
  await store.recordObservation({ accountHandle: 'tuaranx', posts: [{ id: '1888000000000000001', replies: 3, likes: 1, observedAt: now }] })
  await store.ackOutcomes(pending)
  const left = store.wireOutcomes(await store.pendingOutcomes('tuaranx'))
  assert.equal(left.followers, undefined)
  assert.equal(left.sightings, undefined)
  assert.equal(left.posts[0].replies, 3)

  await store.recordObservation({
    accountHandle: 'tuaranx',
    followers: { count: 10700, following: 8805, followersApproximate: true, observedAt: now + 5000 },
  })
  assert.deepEqual(store.wireOutcomes(await store.pendingOutcomes('tuaranx')).followers, {
    count: 10700, following: 8805, followersApproximate: true, observedAt: now + 5000,
  })
})

test('只收完整数字；缩写数字单独解析；页面类型按自己的账号判断', () => {
  assert.equal(exactCount('1,234 Followers'), 1234)
  assert.equal(exactCount('321粉丝'), 321)
  assert.equal(exactCount('1.2K Followers'), null)
  assert.equal(exactCount('1.2万 粉丝'), null)
  assert.equal(exactCount('10K'), null)
  assert.equal(approximateCount('10.7K Followers'), 10700)
  assert.equal(approximateCount('1.2万 粉丝'), 12000)
  assert.equal(approximateCount('2M'), 2000000)
  assert.equal(approximateCount('10.7 followers'), null)
  assert.equal(pageKind('/TuaranX', 'tuaranx'), 'profile')
  assert.equal(pageKind('/TuaranX/verified_followers', 'tuaranx'), 'followers')
  assert.equal(pageKind('/someone/followers', 'tuaranx'), '')
  assert.equal(pageKind('/TuaranX/with_replies', 'tuaranx'), '')
})

function fakeDoc({ links = [], cells = [], account = '@TuaranX' } = {}) {
  const node = (text, attrs = {}) => ({ innerText: text, getAttribute: (name) => attrs[name] ?? null })
  return {
    querySelector(selector) {
      return selector.includes('SideNav_AccountSwitcher_Button') ? node(`Tuaran ${account}`) : null
    },
    querySelectorAll(selector) {
      if (selector === 'a[href]') return links.map(([href, text]) => node(text, { href }))
      if (selector.includes('UserCell')) return cells.map((text) => node(text))
      return []
    },
  }
}

test('观察器：主页读粉丝数，粉丝列表读账号，同一读数不重复发送', async () => {
  const sent = []
  const send = async (message) => {
    sent.push(message)
    return message.type === 'xrc-outcome-known-results' ? { ok: true, ids: [] } : { ok: true }
  }
  const profile = createOutcomeObserver({
    doc: fakeDoc({ links: [['/TuaranX/verified_followers', '1,024 Followers'], ['/TuaranX/following', '88 Following']] }),
    location: { pathname: '/TuaranX' },
    send,
    clock: () => NOW,
  })
  const first = await profile.scan()
  assert.deepEqual(first.followers, { count: 1024, following: 88, observedAt: NOW })
  assert.equal(await profile.scan(), null)

  const compact = createOutcomeObserver({
    doc: fakeDoc({ links: [['/TuaranX/verified_followers', '10.7K Followers'], ['/TuaranX/following', '8,805 Following']] }),
    location: { pathname: '/TuaranX' },
    send,
    clock: () => NOW,
  })
  const compactObservation = await compact.scan()
  assert.deepEqual(compactObservation.followers, {
    count: 10700, following: 8805, followersApproximate: true, observedAt: NOW,
  })
  assert.equal(compactObservation.profile.followersApproximate, true)
  assert.equal(compactObservation.profile.followers, 10700)
  assert.equal(compactObservation.profile.following, 8805)

  const followers = createOutcomeObserver({
    doc: fakeDoc({ cells: ['Alice @alice Follows you', 'Bob @Bob', 'Me @TuaranX'] }),
    location: { pathname: '/tuaranx/followers' },
    send,
    clock: () => NOW,
  })
  const seen = await followers.scan()
  assert.deepEqual(seen.sightings, [{ handle: 'alice', seenAt: NOW }, { handle: 'bob', seenAt: NOW }])
  assert.equal(sent.filter((message) => message.type === 'xrc-outcome-observation').length, 3)
})

test('插件接线：后台载入回查暂存，清单载入观察器，评论成功带 resultId', async () => {
  const root = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)
  const [manifest, background, content, receipt] = await Promise.all([
    readFile(new URL('manifest.json', root), 'utf8').then(JSON.parse),
    readFile(new URL('background.js', root), 'utf8'),
    readFile(new URL('content.js', root), 'utf8'),
    readFile(new URL('receipt.js', root), 'utf8'),
  ])
  const scripts = manifest.content_scripts.flatMap((entry) => entry.js)
  assert.ok(scripts.indexOf('outcomeObserver.js') > scripts.indexOf('prunePosts.js'))
  assert.match(background, /importScripts\([^)]*"outcomeStore\.js"/)
  assert.match(background, /xrc-outcome-observation/)
  assert.match(content, /resultId: takeSentReplyId\(\)/)
  assert.match(receipt, /payload\?\.outcomesSaved === true/)
})

test('观察器 ACK 失败会重试；跨北京时间日期会补相同粉丝快照', async () => {
  let now = NOW
  let accepted = false
  const observer = createOutcomeObserver({
    doc: fakeDoc({ links: [['/TuaranX/followers', '88 Followers']] }),
    location: { pathname: '/tuaranx' }, clock: () => now,
    send: async message => message.type === 'xrc-outcome-known-results' ? { ok: true, ids: [] } : { ok: accepted },
  })
  assert.equal(await observer.scan(), null)
  accepted = true
  assert.equal((await observer.scan()).followers.count, 88)
  assert.equal(await observer.scan(), null)
  now += 86400000
  assert.equal((await observer.scan()).followers.count, 88)
})

test('只读回看页账号不匹配时不采集', async () => {
  const observer = createOutcomeObserver({
    doc: fakeDoc({ links: [['/TuaranX/followers', '88 Followers']] }),
    location: { pathname: '/tuaranx', search: '?xrcOutcomeReadOnly=other' },
    send: async () => { throw new Error('must not send') },
  })
  assert.equal(await observer.scan(), null)
})
