import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { mountTree } from './helpers/dom-tree.mjs'

const require = createRequire(import.meta.url)
const { createController, likeButton, tweetId } = require('../../tools/x-reply-clipboard-extension/autoLike.js')

const el = (tag, attrs, ...children) => ({ tag, attrs, children: children.flat() })
const button = (label = '2 Likes. Like', pressed = false) =>
  el('button', { 'aria-label': label, 'aria-pressed': String(pressed) })
const home = () => el('a', { href: '/home' })
const timeline = (posts, ...other) => mountTree(el('body', {}, el('main', {}, posts), ...other))

function post(id, body, { link = true, href = '/author/status/' + id } = {}) {
  return el('div', { role: 'article', 'data-href': href },
    el('article', { role: 'none' },
      el('div', { lang: 'en', dir: 'auto' }),
      link ? el('a', { href: '/author/status/' + id }) : [], body))
}

function confirm(node, label = '3 Likes. Unlike') {
  node.setAttribute('aria-pressed', 'true')
  node.setAttribute('aria-label', label)
}

async function run(doc, { target = 'posts', location = { pathname: '/home' }, tick = () => {} } = {}) {
  const reported = []
  const saved = {}
  let waits = 0
  const controller = createController({
    document: doc, target,
    window: {
      location, scrollBy() {},
      setTimeout(callback, ms) {
        if (++waits >= 55) controller.stop()
        tick(ms)
        queueMicrotask(callback)
      },
    },
    storage: { async get() { return saved }, async set(data) { Object.assign(saved, data) } },
    onLike(id) { reported.push(id) },
    onUpdate({ posts, running }) { if (running && posts === 1) controller.stop() },
  })
  await controller.start()
  return { ...controller.snapshot(), reported, saved }
}

test('X reads the outer post id and confirms the same semantic like control in English and Chinese', async () => {
  for (const [before, after] of [
    ['2 Likes. Like', '3 Likes. Unlike'], ['1 Like. Like', '2 Likes. Unlike'],
    ['Like', '1 Like. Unlike'], ['2 次喜欢。喜欢', '3 次喜欢。取消喜欢'], ['点赞', '取消点赞'],
  ]) {
    const doc = timeline(post('123', [button('2 Bookmarks. Bookmark'), button(before)], { link: false }))
    const article = doc.querySelector('article')
    assert.equal(tweetId(article), '123')
    const control = article.querySelectorAll('button')[1]
    assert.equal(likeButton(article), control)
    let clicks = 0
    control.click = () => { clicks += 1; confirm(control, after) }
    const result = await run(doc)
    assert.equal(clicks, 1)
    assert.deepEqual(result.reported, ['123'])
    assert.equal(likeButton(article), null)
  }
})

test('X ignores nested quotes, promoted posts, sidebars and unclear buttons', async () => {
  const quoted = post('456', button())
  const ignored = [
    post('1', el('div', { role: 'link' }, button())),
    post('2', [{ tag: 'span', text: 'Ad' }, button()]),
    post('3', [{ tag: 'span', text: '广告' }, button()]),
    el('div', { 'data-testid': 'placementTracking' }, post('4', button())),
    el('aside', {}, post('5', button())),
    post('6', quoted),
    post('7', [button(), button()]),
    post('8', [button('Unlike'), button('Like', true)]),
    post('9', [button('You might Like'), button('Likes'), button('2 Likes. Unlike', true)]),
    post('10', [
      el('button', { 'aria-label': 'Like' }),
      el('button', { 'aria-label': 'Like', 'aria-pressed': 'false', disabled: '' }),
    ]),
    post('11', button(), { href: 'https://elsewhere.invalid/author/status/11' }),
  ]
  const doc = timeline(ignored)
  const clicked = []
  for (const control of doc.querySelectorAll('button')) control.click = () => clicked.push(control)
  for (const article of doc.querySelectorAll('article').slice(0, -1)) assert.equal(likeButton(article), null)
  assert.equal(tweetId(doc.querySelectorAll('article').at(-1)), '')
  const result = await run(doc)
  assert.equal(result.count, 0)
  assert.deepEqual(clicked, [])
})

test('X never counts a changed label, a pressed flag, a different button, or a brief optimistic change alone', async () => {
  for (const kind of ['label', 'pressed', 'replacement', 'rollback', 'recycled']) {
    const doc = timeline(post('123', button()))
    const control = doc.querySelector('button')
    let clicks = 0
    control.click = () => {
      clicks += 1
      if (kind === 'label') control.setAttribute('aria-label', '3 Likes. Unlike')
      if (kind === 'pressed') control.setAttribute('aria-pressed', 'true')
      if (kind === 'replacement') control.replaceWith(button('3 Likes. Unlike', true))
      if (kind === 'rollback' || kind === 'recycled') confirm(control)
      if (kind === 'recycled') doc.querySelector('div').setAttribute('data-href', '/other/status/888')
    }
    const result = await run(doc, { tick(ms) {
      if (ms === 500 && kind === 'rollback') control.setAttribute('aria-pressed', 'false')
    } })
    assert.equal(clicks, 1)
    assert.equal(result.unconfirmed, 1, kind)
    assert.deepEqual(result.reported, [])
    assert.deepEqual(result.saved['xrcAutoLikeSeen:default:posts'], ['123'])
  }
})

test('X enters the matching thread without a time element and skips its root and nested quotes', async () => {
  const location = { pathname: '/home' }
  const doc = timeline(post('123', [post('456', button()), button()]), home())
  const clicked = []
  const main = doc.querySelector('main')
  const register = () => {
    for (const control of main.querySelectorAll('button')) {
      control.click = () => { clicked.push(tweetId(control.closest('article'))); confirm(control) }
    }
  }
  register()
  doc.querySelector('a[href="/author/status/123"]').click = () => {
    location.pathname = '/author/status/123'
    main.append(post('789', button()))
    register()
  }
  doc.querySelector('a[href="/home"]').click = () => { location.pathname = '/home' }
  const result = await run(doc, { target: 'replies', location })
  assert.deepEqual(clicked, ['789'])
  assert.deepEqual(result.reported, ['789'])
  assert.equal(location.pathname, '/home')
})

test('X skips an unconfirmed root when the same post reappears on the thread page', async () => {
  const location = { pathname: '/home' }
  const doc = timeline(post('123', button()), home())
  let clicks = 0
  doc.querySelector('button').click = () => { clicks += 1 }
  doc.querySelector('a[href="/author/status/123"]').click = () => { location.pathname = '/author/status/123' }
  doc.querySelector('a[href="/home"]').click = () => { location.pathname = '/home' }
  const result = await run(doc, { target: 'both', location })
  assert.equal(clicks, 1)
  assert.equal(result.unconfirmed, 1)
  assert.deepEqual(result.reported, [])
  assert.deepEqual(result.saved['xrcAutoLikeSeen:default'], ['123'])
})

test('X continues to confirm legacy test ids without using the unlike button in a quoted post', async () => {
  const doc = timeline(el('article', { 'data-testid': 'tweet' },
    el('a', { href: '/author/status/123' }, el('time')),
    el('article', { 'data-testid': 'tweet' }, el('button', { 'data-testid': 'unlike' })),
    el('button', { 'data-testid': 'like' })))
  const control = doc.querySelector('[data-testid="like"]')
  control.click = () => control.setAttribute('data-testid', 'unlike')
  const result = await run(doc)
  assert.deepEqual(result.reported, ['123'])
})
