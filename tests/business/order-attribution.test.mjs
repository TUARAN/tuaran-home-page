import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  ATTRIBUTION_COOKIE,
  buildDistributionSourceLinks,
  captureFirstTouch,
  decodeTouch,
  encodeTouch,
  forwardUtmParams,
  readTouchFromCookieHeader,
  resolveTouch,
  withDistributionUtm,
} from '../../lib/site/attribution.mjs'
import { ATTRIBUTION_SQL, attributionRows, readAttribution } from '../../lib/business/funnel.mjs'

const NOW = Date.parse('2026-12-22T08:00:00Z')

test('utm 优先于 referrer，路径去掉查询串', () => {
  const touch = resolveTouch({
    href: 'https://2aran.com/articles/research/x?utm_source=Juejin&utm_medium=distribution&email=a@b.c#top',
    referrer: 'https://x.com/home',
    now: NOW,
  })
  assert.deepEqual(touch, { v: 1, source: 'juejin', medium: 'distribution', campaign: '', path: '/articles/research/x', at: NOW })
})

test('referrer 映射到平台 id 与媒介，站内跳转不写', () => {
  assert.equal(resolveTouch({ href: 'https://2aran.com/', referrer: 'https://t.co/abc' }).source, 'twitter')
  assert.equal(resolveTouch({ href: 'https://2aran.com/', referrer: 'https://www.google.com.hk/' }).medium, 'search')
  assert.equal(resolveTouch({ href: 'https://2aran.com/', referrer: 'https://chatgpt.com/' }).medium, 'ai')
  assert.equal(resolveTouch({ href: 'https://2aran.com/', referrer: 'https://news.example.org/a' }).source, 'news.example.org')
  assert.equal(resolveTouch({ href: 'https://2aran.com/a', referrer: 'https://2aran.com/b' }), null)
  assert.equal(resolveTouch({ href: 'https://2aran.com/a', referrer: '' }).source, 'direct')
})

test('cookie 编解码往返，畸形值返回 null', () => {
  const touch = resolveTouch({ href: 'https://2aran.com/a?utm_source=x&utm_campaign=Week 52', now: NOW })
  const decoded = decodeTouch(encodeTouch(touch))
  assert.deepEqual(decoded, touch)
  assert.equal(decodeTouch('garbage'), null)
  assert.equal(decodeTouch(encodeURIComponent('2|x|y|z|/a|1')), null)
  assert.equal(decodeTouch('%E0%A4%A'), null)
  const header = `foo=1; ${ATTRIBUTION_COOKIE}=${encodeTouch(touch)}; bar=2`
  assert.equal(readTouchFromCookieHeader(header).source, 'x')
  assert.equal(readTouchFromCookieHeader('foo=1'), null)
})

test('服务端不信任 cookie 中的路径与来源原文', () => {
  const forged = encodeURIComponent('1|<script>|none||//evil.com/x|abc')
  const decoded = decodeTouch(forged)
  assert.equal(decoded.source, 'script')
  assert.equal(decoded.path, '')
  assert.equal(decoded.at, 0)
})

test('首次触达不覆盖已有来源', () => {
  const doc = { cookie: '', referrer: 'https://juejin.cn/post/1' }
  const loc = { href: 'https://2aran.com/articles/a', protocol: 'https:' }
  // 模拟浏览器 cookie：写入时只保留键值对
  let jar = ''
  Object.defineProperty(doc, 'cookie', {
    get: () => jar,
    set: (value) => { jar = String(value).split(';')[0] },
  })
  assert.equal(captureFirstTouch(doc, loc).source, 'juejin')
  doc.referrer = 'https://x.com/'
  assert.equal(captureFirstTouch(doc, { href: 'https://2aran.com/?utm_source=twitter', protocol: 'https:' }).source, 'juejin')
})

test('分发回链只给站内链接加 utm，已有 utm 不覆盖', () => {
  assert.equal(
    withDistributionUtm('https://2aran.com/s/abc', 'juejin'),
    'https://2aran.com/s/abc?utm_source=juejin&utm_medium=distribution&utm_campaign=distribution',
  )
  assert.equal(withDistributionUtm('https://example.com/a', 'juejin'), 'https://example.com/a')
  assert.equal(withDistributionUtm('https://2aran.com/a?utm_source=x', 'juejin'), 'https://2aran.com/a?utm_source=x')
  assert.deepEqual(Object.keys(buildDistributionSourceLinks('https://2aran.com/a', ['juejin', 'twitter'])), ['juejin', 'twitter'])
})

test('短链跳转转交 utm，目标已有 utm 时保留目标', () => {
  const dest = forwardUtmParams('https://2aran.com/s/abc?utm_source=juejin&utm_medium=distribution', new URL('https://2aran.com/articles/a'))
  assert.equal(dest.searchParams.get('utm_source'), 'juejin')
  const kept = forwardUtmParams('https://2aran.com/s/abc?utm_source=juejin', new URL('https://2aran.com/a?utm_source=x'))
  assert.equal(kept.searchParams.get('utm_source'), 'x')
  const none = forwardUtmParams('https://2aran.com/s/abc', new URL('https://2aran.com/a'))
  assert.equal(none.search, '')
})

test('来源统计 SQL：空来源单列、迟到付款不计', () => {
  const script = `import sqlite3,sys
c=sqlite3.connect(':memory:')
c.execute('CREATE TABLE paid_orders(status TEXT,created_at INTEGER,paid_at INTEGER,amount_fen INTEGER,entry_source TEXT,entry_medium TEXT)')
c.executemany('INSERT INTO paid_orders VALUES (?,?,?,?,?,?)', [('paid',100,110,1000,'juejin','distribution'),('pending',100,None,1000,'juejin','distribution'),('paid',100,150,1000,'juejin','distribution'),('paid',100,105,500,None,None),('paid',300,301,1000,'x','social')])
rows=c.execute(sys.stdin.read(),(100,200,20)).fetchall()
assert rows == [('juejin','distribution',3,1,1000),('','',1,1,500)],rows
`
  const result = spawnSync('python3', ['-c', script], { input: ATTRIBUTION_SQL, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  const rows = attributionRows([{ entry_source: '', entry_medium: '', total: 2, paid: 1, revenue: 100 }])
  assert.equal(rows[0].recorded, false)
})

test('迁移未执行时标记未接入而不是 0', async () => {
  const db = { prepare: () => ({ bind: () => ({ all: async () => { throw new Error('no such column: entry_source') } }) }) }
  const result = await readAttribution(db, { start: 0, end: 1 }, 7)
  assert.equal(result.status, 'unavailable')
})
