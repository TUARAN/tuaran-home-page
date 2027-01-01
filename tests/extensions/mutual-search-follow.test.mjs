import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const extension = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)
const read = (file) => readFileSync(new URL(file, extension), 'utf8')
const background = require('../../tools/x-reply-clipboard-extension/background.js')
const mutual = require('../../tools/x-reply-clipboard-extension/mutual.js')
const content = read('content.js')
const docs = readFileSync(new URL('../../app/(site)/resources/x-reply-clipboard-extension/docs/ManualChapters.jsx', import.meta.url), 'utf8')
const shelf = readFileSync(new URL('../../lib/community/xExtensionTaskShelf.js', import.meta.url), 'utf8')

test('搜索互关是 X 的独立连接任务，打开 #互关 搜索并纳入共享关注节奏', () => {
  assert.equal(background.validTaskMode('mutual-searchFollow'), 'mutual-searchFollow')
  assert.equal(background.taskTabUrl('mutual-searchFollow', 'https://x.com/home', { start: true }), 'https://x.com/search?q=%23%E4%BA%92%E5%85%B3&src=typed_query&f=live&xrcAssistant=mutual-searchFollow&xrcStart=1')
  assert.equal(background.taskPageUrl('mutual-searchFollow', 'https://x.com/home'), 'https://x.com/search?q=%23%E4%BA%92%E5%85%B3&src=typed_query&f=live')
  assert.equal(background.onTaskPath('mutual-searchFollow', 'https://x.com/search?q=%23%E4%BA%92%E5%85%B3&src=typed_query&f=live'), true)
  assert.equal(background.onTaskPath('mutual-searchFollow', 'https://x.com/search?q=hello&src=typed_query&f=live'), false)
  assert.equal(background.onTaskPath('mutual-searchFollow', 'https://x.com/aifs2025'), true)
  const rules = background.normalizedTaskRules({})
  assert.equal(rules['mutual-searchFollow'].enabled, true)
  assert.equal(rules['mutual-searchFollow'].priority, 7)
  assert.equal(rules['mutual-searchFollow'].pace, 'fast')
  assert.equal(rules['mutual-searchFollow'].minGapMs, background.TARGET_FOLLOW_MIN_GAP_MS)
  assert.equal(background.sliceMsForMode('mutual-searchFollow', { sliceSeconds: 30 }), background.TARGET_FOLLOW_SLICE_MS)
  assert.equal(mutual.searchFollowTarget(), 15)
  assert.equal(mutual.targetPath('searchFollow'), '/search?q=%23%E4%BA%92%E5%85%B3&src=typed_query&f=live')
  assert.match(read('background.js'), /const SHARED_FOLLOW_MODES = \[[^\]]*"mutual-searchFollow"/)
})

test('搜索互关只从 #互关 推文作者里取候选人，跳过自己、保留账号和重复作者', () => {
  const previousDocument = globalThis.document
  const previousSessionStorage = globalThis.sessionStorage
  try {
    globalThis.document = { querySelector: () => null }
    const storage = new Map()
    globalThis.sessionStorage = {
      getItem: (key) => storage.has(key) ? storage.get(key) : null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key)
    }
    const link = (href) => ({ href, getAttribute: () => href })
    const card = (hrefs) => {
      const links = hrefs.map(link)
      const userName = { querySelectorAll: () => links }
      return { querySelector: (selector) => selector === '[data-testid="User-Name"]' ? userName : null }
    }
    const scope = {
      querySelectorAll: (selector) => selector === '[data-testid="tweet"]' ? [
        card(['https://x.com/alice', 'https://x.com/alice/status/1']),
        card(['/search?q=x']),
        card(['/bob']),
        card(['/alice']),
        card(['/@charlie'])
      ] : []
    }
    assert.deepEqual(mutual.searchFollowAuthorHandles(scope), ['alice', 'bob'])
    mutual.writeSearchFollowQueue({ handles: ['alice', 'bob'], index: 1, followed: 4, skipped: 2, scans: 1, seen: ['alice', 'bob'] })
    const queue = mutual.readSearchFollowQueue()
    assert.deepEqual(queue.handles, ['alice', 'bob'])
    assert.equal(queue.index, 1)
    assert.equal(queue.followed, 4)
    assert.equal(queue.skipped, 2)
    assert.equal(queue.scans, 1)
  } finally {
    globalThis.document = previousDocument
    globalThis.sessionStorage = previousSessionStorage
  }
})

test('X 面板、任务货架和大互动理论都登记搜索互关任务卡', () => {
  assert.match(content, /"mutual-searchFollow": "搜索互关"/)
  assert.match(content, /data-xrc-mutual-tab="searchFollow"/)
  assert.match(content, /data-xrc-mutual-card="searchFollow"/)
  assert.match(content, /data-xrc-mutual-action="searchFollow"/)
  assert.match(content, /搜索 #互关 标签推文，每次最多关注 15 人/)
  assert.match(content, /"xrc-docs-mutual-search"/)
  assert.match(shelf, /id: 'mutual-searchFollow', label: '搜索互关'/)
  assert.match(shelf, /#互关/)
  assert.match(docs, /id="mutual-search"/)
  assert.match(docs, /#互关/)
  assert.match(docs, /搜索互关/)
  const connect = docs.split('<ActionSection id="task-connect">')[1].split('</ActionSection>')[0]
  assert.match(connect, /id="mutual-search"[\s\S]*每轮最多关注 15 人/)
  assert.doesNotMatch(connect, /id="mutual-unfollow"/)
})

test('搜索互关先收 #互关 推文作者，再逐个资料页关注并保留队列进度', async () => {
  const vm = await import('node:vm')
  const source = read('mutual.js')
  class Event { constructor(type) { this.type = type } }
  class MouseEvent extends Event {}
  class PointerEvent extends Event {}
  const store = new Map()
  const local = new Map()
  const links = (href) => ({ href, getAttribute: () => href })
  const tweet = (handle) => ({
    querySelector: (sel) => sel.includes('User-Name') ? { querySelectorAll: () => [links(`/${handle}`)] } : null
  })
  const tweets = Array.from({ length: 15 }, (_, index) => tweet(`user${index}`))
  let clicked = false
  const followButton = {
    'aria-label': '关注 @user0',
    innerText: '关注',
    textContent: '关注',
    getAttribute(name) { return name === 'aria-label' ? this['aria-label'] : null },
    querySelectorAll() { return [] },
    scrollIntoView() {},
    focus() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 10, height: 10 } },
    dispatchEvent() {},
    click() {
      clicked = true
      this['aria-label'] = '正在关注 @user0'
      this.innerText = '正在关注'
      this.textContent = '正在关注'
    }
  }
  const profile = {
    querySelector(sel) {
      if (sel.includes('unfollow')) return null
      if (sel.includes('-follow')) return clicked ? null : followButton
      return null
    },
    querySelectorAll(sel) { return sel.includes('button') ? [followButton] : [] }
  }
  const doc = {
    querySelectorAll(sel) { return sel.includes('tweet') ? tweets : [] },
    querySelector(sel) { return sel.includes('primaryColumn') ? profile : null },
  }
  const ctx = vm.createContext({
    console, URL, URLSearchParams, Promise, setTimeout, clearTimeout, Event, MouseEvent, PointerEvent,
    window: { setTimeout, clearTimeout },
    location: { pathname: '/search', search: '?q=%23%E4%BA%92%E5%85%B3&src=typed_query&f=live' },
    document: doc,
    sessionStorage: {
      getItem: (key) => store.has(key) ? store.get(key) : null,
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key)
    },
    chrome: { storage: { local: {
      async get(key) { const out = {}; if (typeof key === 'string') out[key] = local.get(key); return out },
      async set(value) { for (const [key, item] of Object.entries(value)) local.set(key, item) }
    } } },
    scrollY: 0, innerHeight: 800, scrollBy() {},
    Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Map, Set, WeakMap, parseInt, isFinite,
    XInteractionTimer: null,
  })
  ctx.globalThis = ctx
  vm.runInContext(source, ctx)
  const api = ctx.XInteractionMutual
  const searchResult = await api.run('searchFollow', () => {}, { pace: 'fast' })
  assert.equal(searchResult.navigate, '/user0')
  let queue = api.readSearchFollowQueue()
  assert.equal(queue.handles.length, 15)
  assert.equal(queue.index, 0)
  assert.equal(queue.scans, 1)
  ctx.location.pathname = '/user0'
  ctx.location.search = ''
  const profileResult = await api.run('searchFollow', () => {}, { pace: 'fast' })
  assert.equal(profileResult.navigate, '/user1')
  assert.equal(clicked, true)
  queue = api.readSearchFollowQueue()
  assert.equal(queue.followed, 1)
  assert.equal(queue.index, 1)
})
