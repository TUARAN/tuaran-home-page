import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'

const loopApi = createRequire(import.meta.url)('../../tools/x-reply-clipboard-extension/loop.js')
const source = await readFile(new URL('../../tools/x-reply-clipboard-extension/content.js', import.meta.url), 'utf8')
const helpers = source.slice(source.indexOf('  function isPromoted('), source.indexOf('  if (typeof window', source.indexOf('  function currentAccountHandle(')))
const collect = source.match(/  function collectTweets\(\) \{[\s\S]*?\n  \}/)[0]
const textOf = source.match(/  function textOf\(node\) \{[\s\S]*?\n  \}/)[0]

// Each fixture declares the CSS selectors that apply to that element.
function element(selectors, attrs = {}, textContent = '', ...children) {
  const node = {
    textContent, children,
    matches: (selector) => selector.split(', ').some((part) => selectors.includes(part)),
    closest(selector) { return this.matches(selector) ? this : this.parentElement?.closest(selector) || null },
    getAttribute: (name) => attrs[name] ?? null,
    querySelectorAll(selector) {
      return this.children.flatMap((child) => [...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector)])
    },
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null },
    getBoundingClientRect: () => ({ top: 1 }),
  }
  for (const child of children) child.parentElement = node
  return node
}

function post(href, { quoted, ad, direct, reply = true, link = href, label = '2 Replies. Reply' } = {}) {
  const children = [
    element(['a[href*="/status/"]'], { href: link }, link === href ? '' : '3m'),
    element(['div[lang][dir="auto"]'], {}, 'Body ' + href),
    ...(ad ? [element(['[aria-label="Ad"]'], { 'aria-label': 'Ad' })] : []),
    ...(reply ? [element(['button[aria-label]'], { 'aria-label': label })] : []),
    ...(quoted ? [quoted] : []),
  ]
  const wrapper = '[role="article"][data-href]'
  const attrs = { role: 'article', 'data-href': href }
  return direct
    ? element(['article[role="article"]', wrapper], attrs, '', ...children)
    : element([wrapper], attrs, '', element(['article[role="none"]'], { role: 'none' }, '', ...children))
}

function timeline(posts, account = 'MySelf') {
  const main = element(['main'], {}, '', ...posts)
  const profile = element(['nav a[aria-label="Profile"]'], { href: '/' + account })
  const document = element([], {}, '', main, ...(account ? [profile] : []))
  document.body = document
  const context = vm.createContext({
    document, loopApi, URL, PANEL_ID: 'xrc-panel', lastKnownAccountHandle: '',
    state: { assistantMode: 'timeline' }, shanghaiDayKey: () => '2027-01-02',
    window: { location: { origin: 'https://x.com' }, scrollY: 0 },
  })
  vm.runInContext([textOf, helpers, collect].join('\n'), context)
  return context
}

test('X home reads a wrapper permalink without primaryColumn, tweet test IDs or a time element', () => {
  const outer = post('/author/status/123', { quoted: post('/quoted/status/456', { direct: true }) })
  const page = timeline([outer])
  assert.equal(page.timelineLoaded(), true)
  const tweets = page.collectTweets()
  assert.equal(tweets.length, 1)
  assert.equal(tweets[0].permalink, 'https://x.com/author/status/123')
  assert.equal(tweets[0].tweetText, 'Body /author/status/123')
  assert.equal(tweets[0].replyButton, outer.querySelector('button[aria-label]'))
})

test('mixed classic and semantic posts remain eligible in document order', () => {
  const time = element(['a[href*="/status/"] time', 'time[datetime]'], { datetime: '2026-12-31T08:20:00Z' })
  const classic = element(['article[data-testid="tweet"]'], { 'data-testid': 'tweet' }, '',
    element(['a'], { href: '/legacy/status/101' }, '', time), element(['[data-testid="reply"]']))
  const page = timeline([classic, post('/author/status/102', { direct: true, label: '1 Reply. Reply' })])
  assert.deepEqual(Array.from(page.collectTweets(), (tweet) => tweet.id), ['101', '102'])
})

test('loaded posts can all be ineligible without treating the timeline as missing', () => {
  const page = timeline([
    post('/myself/status/1'), post('/ad/status/2', { ad: true }),
    post('/author/status/3', { reply: false, quoted: post('/someone/status/4') }),
    post('/ambiguous/status/5', { link: '/different/status/6' }),
    post('/parent/status/9', { reply: false, quoted: element(['[role="article"][data-href]'],
      { role: 'article', 'data-href': '/quote/status/10' }, '', element(['button[aria-label]'], { 'aria-label': 'Reply' })) }),
    element(['[role="dialog"]'], {}, '', post('/popup/status/7')),
  ])
  assert.equal(page.timelineLoaded(), true)
  assert.equal(page.collectTweets().length, 0)
  assert.equal(timeline([post('/author/status/8')], '').collectTweets().length, 0)
  assert.equal(timeline([]).timelineLoaded(), false)
})
