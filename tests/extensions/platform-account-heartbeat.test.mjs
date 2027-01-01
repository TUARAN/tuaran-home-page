import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'

const require = createRequire(import.meta.url)
const root = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)
const read = (file) => readFileSync(new URL(file, root), 'utf8')

function node(value = {}) {
  return {
    textContent: value.textContent || '',
    alt: value.alt || '',
    src: value.src || '',
    href: value.href || '',
    visible: value.visible !== false,
    inFeed: Boolean(value.inFeed),
    top: value.top ?? 20,
    closest(selector) {
      if (!this.inFeed) return null
      return String(selector).includes('article') || String(selector).includes('feed') || String(selector).includes('ContentItem') ? {} : null
    },
    getAttribute(name) { return name === 'href' ? this.href : name === 'alt' ? this.alt : '' },
    getBoundingClientRect() { return { top: this.top } },
    querySelectorAll() { return [] }
  }
}

function headerNode({ anchors = [], display = [], avatars = [] } = {}) {
  return {
    querySelectorAll(selector) {
      const sel = String(selector)
      if (sel.includes('/people/') || sel.includes('/c/user/') || sel.includes('/user/token/') || sel.includes('/user/')) return anchors
      if (sel.includes('avatar') || sel.includes('img')) return avatars
      if (sel.includes('user-name') || sel.includes('userInfo') || sel.includes('nickname')) return display
      return []
    }
  }
}

function captureContent(platform, document) {
  let captured = null
  const ctx = vm.createContext({
    document,
    location: { href: `https://www.${platform}.com/` },
    URL,
    console,
    ZhihuInteractionCore: { PREFIX: 'zhia', PLATFORM: 'zhihu', RECEIPT_GLOBAL: 'ZhihuCommunityReceipt', TASKS: [] },
    ToutiaoInteractionCore: { PREFIX: 'tia', PLATFORM: 'toutiao', RECEIPT_GLOBAL: 'ToutiaoCommunityReceipt', TASKS: [] },
    XrcFeedPlatformContent: {
      mount(_core, config) { captured = config },
      helpers: {
        isVisible: () => true,
        textOf: (value) => String(value?.textContent || '').replace(/\s+/g, ' ').trim(),
        findActionButton: () => null,
        fillEditable: () => false
      }
    }
  })
  vm.runInContext(read('interactionAgentPool.js'), ctx)
  vm.runInContext(read(`${platform}/content.js`), ctx)
  return captured
}

function zhihuDocument({ initialData = null, avatar = null, header = null, ownLink = null } = {}) {
  return {
    cookie: '',
    querySelector(selector) {
      if (selector === '#js-initialData') return initialData ? node({ textContent: initialData }) : null
      if (selector.includes('a.AppHeader-profileEntry') || selector.includes('a.AppHeader-profileAvatar')) return ownLink
      if (selector.includes('profileEntry img') || selector.includes('profileAvatar') || selector.includes('header img')) return avatar
      if (selector === "header, [role='banner'], .AppHeader") return header
      return null
    },
    querySelectorAll() { return [] }
  }
}

function toutiaoDocument({ header = null, allAnchors = [], cookie = '' } = {}) {
  return {
    cookie,
    querySelector(selector) {
      if (selector.includes("header, [role='banner']")) return header
      return null
    },
    querySelectorAll(selector) {
      if (String(selector).includes('a[href')) return allAnchors
      return []
    }
  }
}

test('简介只看知乎本人的 ID 和头条页头的账号链接，不认昵称、推荐作者或未确认的 cookie', () => {
  const id = 'c713c11cc0a78319d77fb47a1382e7d8'
  const initialData = JSON.stringify({ initialState: { currentUser: { id, urlToken: 'public-alias' } } })
  const zhihu = captureContent('zhihu', zhihuDocument({ initialData }))
  assert.equal(zhihu.accountHandle(), 'public-alias')
  assert.equal(zhihu.getCopyAccount(), id)
  const byName = captureContent('zhihu', zhihuDocument({ avatar: node({ alt: '点击打开' + id + '的主页' }) }))
  assert.equal(byName.getCopyAccount(), '')
  const publicHandle = 'sample-author'
  const links = [node({ href: 'https://www.toutiao.com/c/user/token/' + publicHandle + '/' })]
  assert.equal(captureContent('toutiao', toutiaoDocument({ allAnchors: links, cookie: 'uid_tt=' + publicHandle })).getCopyAccount(), '')
  assert.equal(captureContent('toutiao', toutiaoDocument({ header: headerNode({ anchors: links }) })).getCopyAccount(), publicHandle)
})

test('知乎从 js-initialData 识别当前登录账号，不误取信息流作者', () => {
  const initialData = JSON.stringify({
    initialState: {
      currentUser: {
        urlToken: 'zhihu-anton',
        name: '知乎安东尼',
        avatarUrl: 'https://pic.example/avatar.jpg',
        followerCount: 128,
        followingCount: 36
      }
    }
  })
  const config = captureContent('zhihu', zhihuDocument({ initialData }))
  assert.equal(config.accountHandle(), 'zhihu-anton')
  assert.equal(config.displayName(), '知乎安东尼')
  const profile = config.accountProfile()
  assert.equal(profile.profileUrl, 'https://www.zhihu.com/people/zhihu-anton')
  assert.equal(profile.avatarUrl, 'https://pic.example/avatar.jpg')
  assert.equal(profile.followers, 128)
  assert.equal(profile.following, 36)

  const feedAuthor = node({ href: 'https://www.zhihu.com/people/some-author', textContent: '某个作者', inFeed: true })
  const fallback = captureContent('zhihu', zhihuDocument({
    avatar: node({ alt: '点击打开代码ai弗森的主页', src: 'https://pic.example/me.jpg' }),
    header: headerNode({ anchors: [feedAuthor] })
  }))
  assert.equal(fallback.accountHandle(), '代码ai弗森')
  assert.equal(fallback.displayName(), '代码ai弗森')
  assert.equal(fallback.accountProfile().profileUrl, '')
  assert.notEqual(fallback.accountHandle(), 'some-author')

  const hydrated = JSON.stringify({ initialState: { currentUser: 'internal-id', entities: { users: { 'internal-id': { uid: 'internal-id', id: 'internal-id', userType: 'people' } } } } })
  const ownLink = node({ href: 'https://www.zhihu.com/people/tu-tu-tu-tu-tu-25-1' })
  const avatar = node({ alt: '点击打开undefined的主页', src: 'https://pic.example/me.jpg' })
  const page = captureContent('zhihu', zhihuDocument({ initialData: hydrated, ownLink, avatar }))
  assert.equal(page.accountHandle(), 'internal-id')
  assert.equal(page.displayName(), '')
  assert.equal(page.accountProfile().displayName, '')
  assert.equal(page.accountProfile().profileUrl, 'https://www.zhihu.com/people/tu-tu-tu-tu-tu-25-1')
})

test('今日头条从头部账号链接与登录 cookie 识别当前账号，忽略信息流作者', () => {
  const me = node({ href: 'https://www.toutiao.com/c/user/token/MS4wLjABAAAA_me/', textContent: '头条作者' })
  const config = captureContent('toutiao', toutiaoDocument({
    header: headerNode({
      anchors: [me],
      display: [node({ textContent: '头条测试号' })],
      avatars: [node({ src: 'https://pic.example/tt.jpg' })]
    }),
    allAnchors: [me]
  }))
  assert.equal(config.accountHandle(), 'MS4wLjABAAAA_me')
  assert.equal(config.displayName(), '头条测试号')
  assert.equal(config.accountProfile().profileUrl, 'https://www.toutiao.com/c/user/token/MS4wLjABAAAA_me/')

  const feedAuthor = node({ href: 'https://www.toutiao.com/c/user/token/author-only/', textContent: '别人', inFeed: true })
  const cookieOnly = captureContent('toutiao', toutiaoDocument({
    header: headerNode({ display: [node({ textContent: '头条昵称' })] }),
    allAnchors: [feedAuthor],
    cookie: 'uid_tt=123456789; s_v_web_id=test'
  }))
  assert.equal(cookieOnly.accountHandle(), '123456789')
  assert.equal(cookieOnly.displayName(), '头条昵称')
  assert.notEqual(cookieOnly.accountHandle(), 'author-only')

  const loggedOut = captureContent('toutiao', toutiaoDocument({ allAnchors: [feedAuthor] }))
  assert.equal(loggedOut.accountHandle(), '')
  assert.equal(loggedOut.accountProfile(), null)
})

test('资讯流内容脚本在启动后重试心跳，覆盖 SPA 延迟加载的登录信息', () => {
  const shared = read('feedPlatformContent.js')
  assert.match(shared, /setTimeout\(reportLogin, 3000\)/)
  assert.match(shared, /setTimeout\(reportLogin, 10000\)/)
  assert.match(shared, /setInterval\(reportLogin, 120000\)/)
})

test('平台回执在资料变化时立即补报，资料未变才按 24 小时节流', async () => {
  const previousChrome = globalThis.chrome
  const previousFetch = globalThis.fetch
  const previousAccess = globalThis.XrcModelAccess
  const storage = { zhiaCommunityReport: { secret: 'secret-value', deviceId: 'device-12345678', queue: [] } }
  const bodies = []
  globalThis.XrcModelAccess = undefined
  globalThis.chrome = {
    storage: { local: {
      async get(key) { return { [key]: structuredClone(storage[key]) } },
      async set(patch) { Object.assign(storage, structuredClone(patch)) }
    } },
    runtime: { getManifest: () => ({ version: '5.53.3' }) }
  }
  globalThis.fetch = async (_url, options) => {
    bodies.push(JSON.parse(options.body))
    return { ok: true }
  }
  try {
    delete require.cache[require.resolve('../../tools/x-reply-clipboard-extension/platformReceipt.js')]
    const createReceipt = require('../../tools/x-reply-clipboard-extension/platformReceipt.js')
    const receipt = createReceipt('zhihu', 'zhia', ['zhihu-like'])
    await receipt.heartbeatFromBackground('writer', { displayName: '', profileUrl: 'https://www.zhihu.com/people/writer' })
    await new Promise((resolve) => setTimeout(resolve, 0))
    await receipt.heartbeatFromBackground('writer', { displayName: '', profileUrl: 'https://www.zhihu.com/people/writer' })
    await new Promise((resolve) => setTimeout(resolve, 0))
    await receipt.heartbeatFromBackground('writer', { displayName: '三十而立方', profileUrl: 'https://www.zhihu.com/people/writer' })
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.equal(bodies.length, 3)
    assert.equal(bodies[0].accountProfile.displayName, '')
    assert.equal(bodies[1].accountProfile, null)
    assert.equal(bodies[2].accountProfile.displayName, '三十而立方')
  } finally {
    globalThis.chrome = previousChrome
    globalThis.fetch = previousFetch
    globalThis.XrcModelAccess = previousAccess
  }
})

test('GitHub 页面打开后发送账号心跳并补报账号资料', () => {
  const content = read('github/content.js')
  const background = read('github/background.js')
  assert.match(content, /ghia-heartbeat/)
  assert.match(content, /reportHeartbeat\(login\)/)
  assert.match(content, /setInterval\(\(\) => reportHeartbeat\(login, true\), 120000\)/)
  assert.match(background, /msg\.type === "ghia-heartbeat"/)
  assert.match(background, /accountProfile\(login\)[\s\S]*?heartbeatFromBackground\(login, profile\)/)
})
