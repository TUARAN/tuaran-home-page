import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const context = require('../../tools/x-reply-clipboard-extension/context.js')
const proof = require('../../tools/x-reply-clipboard-extension/threadProof.js')

function node(selectors, attrs = {}, text = '', ...children) {
  const element = {
    textContent: text,
    getAttribute: (name) => attrs[name] ?? null,
    setAttribute(name, value) { attrs[name] = String(value) },
    removeAttribute(name) { delete attrs[name] },
    matches: (selector) => selector.split(', ').some((key) => selectors.includes(key)),
    closest(selector) { return this.matches(selector) ? this : this.parentElement?.closest(selector) || null },
    querySelectorAll(selector) {
      return children.flatMap((child) => [...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector)])
    },
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null },
  }
  for (const child of children) child.parentElement = element
  return element
}

function post(handle, id, parent, { conversation = '101', created, time, quote, linkId = id, text = id } = {}) {
  const href = '/' + handle + '/status/'
  const article = node(['article[role="none"]'], { role: 'none' }, '',
    node(['a[href*="/status/"]', 'a'], { href: href + linkId }, '', ...(time ? [node(['time[datetime]'], { datetime: time })] : [])),
    ...(quote ? [quote] : []),
    node(['div[lang][dir="auto"]', 'div[lang]', 'div'], {}, text))
  const wrapper = node(['[role="article"][data-href]', 'div'], { 'data-href': href + id }, '', article)
  const legacy = { id_str: id, conversation_id_str: conversation, in_reply_to_status_id_str: parent, created_at: created }
  wrapper.__reactFiber$test = { memoizedProps: { tweet: { legacy } } }
  return { wrapper, article, legacy }
}

function read(posts, author = 'reader', page = '102') {
  const doc = node([], {}, '', node(['main'], {}, '', ...posts.map((post) => post.wrapper)))
  const count = proof.annotateDocument(doc)
  const articles = context.conversationTweetNodes(doc)
  const result = context.findConversation(articles, '102', 'me', author, page)
  return { count, articles, result }
}

test('semantic conversation checks wrapper props, article ownership, author, timestamp and page ID', () => {
  const quote = post('quoted', '44', null, { created: '2027-01-02T00:30:00Z', conversation: '44' })
  const root = post('me', '101', null, { time: '2027-01-01T00:00:00Z', quote: quote.wrapper, text: 'Replying to @reader is the body' })
  const reply = post('reader', '102', '101', { created: '2027-01-01T00:10:00Z' })
  const posts = [root, reply]
  const { count, articles, result } = read(posts)
  assert.equal(count, 2)
  assert.deepEqual(articles, [root.article, reply.article])
  assert.equal(result.rootPost.text, 'Replying to @reader is the body')
  assert.equal(result.rootPost.timestamp, Date.parse('2027-01-01T00:00:00Z'))
  assert.equal(result.reply.timestamp, Date.parse('2027-01-01T00:10:00Z'))
  assert.equal(context.allowsContinuedDialogue(result, 'me'), true)
  assert.equal(context.allowsContinuedDialogue(result, 'another'), false)
  assert.equal(read(posts, 'wrong').result, null)
  assert.equal(read(posts, 'reader', '999').result.rootSettled, false)
})

test('semantic conversations need an explicit parent chain even with adjacent posts and a known root', () => {
  const root = post('me', '101', null)
  const reply = post('reader', '102', '101')
  const posts = [root, reply]
  const matched = read(posts).result
  assert.equal(matched.reply.timestamp, null)
  assert.equal(matched.rootSettled, true)
  for (const parent of [undefined, '999', '102']) {
    reply.legacy.in_reply_to_status_id_str = parent
    assert.equal(read(posts).result.rootSettled, false)
  }
  reply.legacy.in_reply_to_status_id_str = '101'
  reply.legacy.conversation_id_str = '999'
  assert.equal(read(posts).result.rootSettled, false)
  delete reply.wrapper.__reactFiber$test
  assert.equal(read(posts).result.rootSettled, false)
  assert.equal(reply.article.getAttribute('data-xrc-conversation-id'), null)
})

test('conflicting status links, recycled rows, partial proof and impossible time order stay unverified', () => {
  const root = post('me', '101', null, { created: '2027-01-02T00:00:00Z' })
  const reply = post('reader', '102', '101', { created: '2027-01-01T00:00:00Z' })
  assert.equal(read([root, reply]).result.rootSettled, false)
  const conflict = post('reader', '102', '101', { linkId: '333' })
  assert.equal(read([root, conflict]).result, null)
  const mismatch = post('reader', '102', '101')
  mismatch.legacy.id_str = '333'
  assert.equal(read([root, mismatch]).result.rootSettled, false)
  const stale = post('reader', '102', '101')
  const { articles } = read([root, stale])
  stale.article.setAttribute('data-xrc-status-id', '999')
  assert.equal(context.findConversation(articles, '102', 'me', 'reader', '102').rootSettled, false)
})

function detail({ pathname = '/reader/status/102', links = [pathname], quote, ad, parent = '101', text = 'reply' } = {}) {
  const article = node(['article', 'main [data-navigation-stop][tabindex] > article:not([role]):not([data-testid])'], {}, '',
    ...(quote ? [quote] : []),
    node(['div[lang][dir="auto"]', 'div[lang]', 'div'], {}, text),
    ...links.map((href) => node(['a[href*="/status/"]', 'a'], { href })),
    node(['a[href*="/status/"]', 'a'], { href: '/reader/status/102/analytics' }),
    ...(ad ? [node(['[aria-label="Ad"]'], { 'aria-label': 'Ad' })] : []))
  article.ownerDocument = { location: { pathname } }
  const wrapper = node(['[data-navigation-stop][tabindex]'], { 'data-navigation-stop': '', tabindex: '-1' }, '', article)
  wrapper.__reactFiber$test = { memoizedProps: { tweet: { legacy: {
    id_str: '102', conversation_id_str: '101', in_reply_to_status_id_str: parent,
  } } } }
  return { article, wrapper }
}

test('focused roleless article requires its own exact page permalink and matching proof', () => {
  const root = post('me', '101', null)
  const quote = post('quoted', '333', null, { conversation: '333', text: 'quoted text' })
  const reply = detail({ quote: quote.wrapper })
  const { count, articles, result } = read([root, reply])
  assert.equal(count, 2)
  assert.deepEqual(articles, [root.article, reply.article])
  assert.equal(result.reply.id, '102')
  assert.equal(result.reply.authorHandle, 'reader')
  assert.equal(result.reply.text, 'reply')
  assert.equal(context.allowsContinuedDialogue(result, 'me'), true)
  assert.equal(read([root, detail({ parent: null })]).result.rootSettled, false)
  delete reply.wrapper.__reactFiber$test
  assert.equal(read([root, reply]).result.rootSettled, false)
})

test('a quote, analytics, ad, incorrect page or conflicting links cannot identify the focused article', () => {
  const root = post('me', '101', null)
  const quote = post('reader', '102', '101')
  for (const options of [
    { links: [] },
    { links: [], quote: quote.wrapper },
    { links: [], quote: node(['article'], {}, '', node(['a[href*="/status/"]', 'a'], { href: '/reader/status/102' })) },
    { links: ['/reader/status/102/photo/1'] },
    { links: ['https://example.com/reader/status/102'] },
    { links: ['/other/status/102'] },
    { links: ['/reader/status/102', '/reader/status/999'] },
    { pathname: '/other/status/102', links: ['/reader/status/102'] },
    { pathname: '/reader/status/999', links: ['/reader/status/102'] },
    { ad: true },
  ]) {
    const { count, articles, result } = read([root, detail(options)])
    assert.equal(count, 1)
    assert.equal(context.conversationObservation(articles, '102', 'me').targetSeen, false)
    assert.equal(result, null)
  }
  assert.equal(read([root, detail(), detail()]).result, null)
})
