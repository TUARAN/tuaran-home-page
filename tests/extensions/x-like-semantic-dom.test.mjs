import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const { parse } = require('next/dist/compiled/node-html-parser')
const { createController, likeButton, tweetId } = require('../../tools/x-reply-clipboard-extension/autoLike.js')

const button = (label = '2 Likes. Like', pressed = false) =>
  `<button aria-label="${label}" aria-pressed="${pressed}"></button>`
const post = (id, body, link = true) => `<div role="article" data-href="/author/status/${id}">
  <article role="none"><div lang="en" dir="auto">Post ${id}</div>
    ${link ? `<a href="/author/status/${id}">1h</a>` : ''}${body}
  </article></div>`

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
    const doc = parse(`<main>${post('123', button('2 Bookmarks. Bookmark') + button(before), false)}</main>`)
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
    post('1', `<div role="link">${button()}</div>`),
    post('2', `<span>Ad</span>${button()}`),
    post('3', `<span>广告</span>${button()}`),
    `<div data-testid="placementTracking">${post('4', button())}</div>`,
    `<aside>${post('5', button())}</aside>`,
    post('6', quoted),
    post('7', button() + button()),
    post('8', button('Unlike') + button('Like', true)),
    post('9', button('You might Like') + button('Likes') + button('2 Likes. Unlike', true)),
    post('10', `<button aria-label="Like"></button><button aria-label="Like" aria-pressed="false" disabled></button>`),
    post('11', button()).replace('/author/status/11', 'https://elsewhere.invalid/author/status/11'),
  ]
  const doc = parse(`<main>${ignored.join('')}</main>`)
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
    const doc = parse(`<main>${post('123', button())}</main>`)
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
  const doc = parse(`<main>${post('123', post('456', button()) + button())}</main><a href="/home">Home</a>`)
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
    main.insertAdjacentHTML('beforeend', post('789', button()))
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
  const doc = parse(`<main>${post('123', button())}</main><a href="/home">Home</a>`)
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
  const doc = parse(`<main><article data-testid="tweet">
    <a href="/author/status/123"><time>1h</time></a>
    <article data-testid="tweet"><button data-testid="unlike"></button></article>
    <button data-testid="like"></button>
  </article></main>`)
  const control = doc.querySelector('[data-testid="like"]')
  control.click = () => control.setAttribute('data-testid', 'unlike')
  const result = await run(doc)
  assert.deepEqual(result.reported, ['123'])
})
