import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import test from 'node:test'
import { isToolDirectoryItem } from '../../lib/content/resourceDirectory.js'

// Evaluate the real navigation modules without Next's extensionless import resolver.
const sources = await Promise.all(['site/engineeringWorks', 'content/communityTopics', 'site/siteNav'].map(async (name) =>
  (await readFile(new URL(`../../lib/${name}.js`, import.meta.url), 'utf8'))
    .replace(/^import .*$/gm, '').replace(/^export /gm, '')
))
const { SITE_CHANNELS, SITE_CONTENT_SHORTCUTS, getChannelNavSections, getActiveNavHref } = vm.runInNewContext(
  `${sources.join('\n')}\n;({ SITE_CHANNELS, SITE_CONTENT_SHORTCUTS, getChannelNavSections, getActiveNavHref })`,
  { URL, URLSearchParams, isToolDirectoryItem },
)
const sectionsFor = (key) => getChannelNavSections(SITE_CHANNELS.find((channel) => channel.key === key), null)

test('content shortcuts select interactive works and resources without claiming tool downloads', () => {
  const interactive = SITE_CONTENT_SHORTCUTS.find((item) => item.key === 'interactive')
  const resources = SITE_CONTENT_SHORTCUTS.find((item) => item.key === 'resources')
  assert.equal(interactive.match('/rich-pages'), true)
  for (const path of ['/resources/big-interaction-whitepaper', '/resources/big-interaction-whitepaper/roundtable', '/resources/big-interaction-whitepaper/calendar']) {
    assert.equal(interactive.match(path), true)
    assert.equal(resources.match(path, new URLSearchParams()), false)
  }
  assert.equal(interactive.match('/x-automation-retrospective'), true)
  assert.equal(resources.match('/articles', new URLSearchParams('group=resource')), true)
  assert.equal(resources.href, '/resources')
  assert.equal(resources.match('/resources', new URLSearchParams()), true)
  assert.equal(resources.match('/resources/rss', new URLSearchParams()), true)
  assert.equal(resources.match('/resources/codex-model-switcher', new URLSearchParams()), false)
  assert.equal(resources.match('/articles', new URLSearchParams('group=article')), false)
})

test('content dropdown pairs the core hub with browse by form and time', () => {
  const content = SITE_CHANNELS.find((channel) => channel.key === 'content')
  const visible = sectionsFor('content')
  const itemsIn = (sections, title) => sections.find((section) => section.title === title).items
  assert.equal(visible.some((section) => section.title === '内容主题'), false)
  assert.equal(content.match('/topics/ai-agents', new URLSearchParams()), true)
  assert.deepEqual(
    Array.from(itemsIn(visible, '入口'), (item) => item.label),
    ['全部内容', '主线'],
  )
  assert.deepEqual(
    Array.from(itemsIn(visible, '按体裁'), (item) => item.label),
    ['原创', '分析', '实践', '互动', '资源', '书籍馆藏'],
  )
  assert.deepEqual(
    Array.from(itemsIn(visible, '按时间'), (item) => item.label),
    ['最新灵感', '前端周看'],
  )
  assert.deepEqual(
    Array.from(itemsIn(visible, '更多观察'), (item) => item.label),
    ['市场与 Web3', '商业与市场', '公司调研', '产品与体验', '生活与家庭', '人文与历史'],
  )
  assert.ok(itemsIn(content.sections, '内容主题').some((item) => item.href === '/topics/books' && item.nav === false))
})

test('public opinion and Codex reset select their own analysis entries', () => {
  assert.equal(SITE_CHANNELS.find((channel) => channel.key === 'tools').direct, true)
  assert.equal(getActiveNavHref(sectionsFor('tools'), '/public-opinion'), '/public-opinion')
  assert.equal(getActiveNavHref(sectionsFor('tools'), '/codex-reset'), '/codex-reset')
  assert.equal(getActiveNavHref(sectionsFor('tools'), '/tools/github-trending'), '/tools/github-trending')
  assert.equal(getActiveNavHref(sectionsFor('tools'), '/tools'), '/tools')
  assert.equal(getActiveNavHref(sectionsFor('tools'), '/tools/multi-ip'), '/tools')
})

test('Web3 is a secondary entry owned by the content channel', () => {
  const content = SITE_CHANNELS.find((channel) => channel.key === 'content')
  const sections = sectionsFor('content')
  assert.equal(SITE_CHANNELS.some((channel) => channel.key === 'web3'), false)
  assert.equal(content.match('/web3', new URLSearchParams()), true)
  assert.equal(content.match('/a-share-research', new URLSearchParams()), true)
  assert.equal(content.match('/crypto-research', new URLSearchParams()), true)
  assert.equal(getActiveNavHref(sections, '/web3', new URLSearchParams()), '/web3')
})

test('Ranbi nav shows a check-in mark on the trigger', async () => {
  const header = await readFile(new URL('../../app/(site)/components/SiteHeader.jsx', import.meta.url), 'utf8')
  assert.match(header, /channel\.key === 'ranbi'[\s\S]*site-nav-checkin-badge/)
  assert.match(header, /IconCalendarCheck/)
})

test('Ranbi replaces the archived check-in channel after Circle', () => {
  const keys = Array.from(SITE_CHANNELS, (channel) => channel.key)
  const ranbi = SITE_CHANNELS[keys.indexOf('community') + 1]
  assert.equal(ranbi.key, 'ranbi')
  assert.equal(ranbi.label, '燃币')
  assert.equal(ranbi.href, '/ranbi')
  assert.equal(keys.includes('checkin'), false)
  assert.equal(ranbi.match('/ranbi'), true)
  assert.equal(ranbi.match('/checkin'), true)
  assert.deepEqual(Array.from(sectionsFor('ranbi')[0].items, (item) => item.label), [
    '每日签到',
    '燃币说明',
    '燃币账本',
    '账本链上记录',
  ])
  assert.equal(getActiveNavHref(sectionsFor('ranbi'), '/ranbi/ledger/onchain'), '/ranbi/ledger/onchain')
  assert.equal(getActiveNavHref(sectionsFor('ranbi'), '/ranbi/ledger'), '/ranbi/ledger')
  assert.equal(getActiveNavHref(sectionsFor('ranbi'), '/checkin'), '/checkin')
  assert.equal(getActiveNavHref(sectionsFor('ranbi'), '/ranbi'), '/ranbi')
  assert.equal(SITE_CHANNELS.find((channel) => channel.key === 'about').match('/ranbi'), false)
  assert.equal(SITE_CHANNELS.find((channel) => channel.key === 'community').match('/ranbi'), false)
})

test('x automation retrospective selects content interactives channel', () => {
  assert.equal(getActiveNavHref(sectionsFor('content'), '/x-automation-retrospective'), '/rich-pages')
})

test('legacy capability detail pages select the unified app center entry', () => {
  const sections = sectionsFor('systems')
  for (const path of ['/skill-center', '/skill-center/example', '/capabilities', '/mcp-center', '/prompt-center', '/workbuddy-publish-center']) {
    assert.equal(getActiveNavHref(sections, path), '/skill-center')
  }
})

test('all visible internal entries have exactly one owning channel and select themselves', () => {
  for (const channel of SITE_CHANNELS) {
    const sections = sectionsFor(channel.key)
    for (const item of sections.flatMap((section) => section.items)) {
      if (item.external) continue
      const url = new URL(item.href, 'https://2aran.com')
      const owners = SITE_CHANNELS.filter((candidate) => candidate.match(url.pathname, url.searchParams))
      assert.equal(owners.length, 1, item.href)
      assert.equal(owners[0].key, channel.key, item.href)
      assert.equal(getActiveNavHref(sections, url.pathname, url.searchParams), item.href)
    }
  }
})

test('query filters beat overview links and do not select unrelated filters', () => {
  const sections = sectionsFor('content')
  assert.equal(getActiveNavHref(sections, '/articles', new URLSearchParams('subject=ai_dev&q=test')), '/articles')
  assert.equal(getActiveNavHref(sections, '/articles', new URLSearchParams('group=resource')), '/articles')
  assert.equal(getActiveNavHref(sections, '/resources'), '/resources')
  assert.equal(getActiveNavHref(sections, '/resources/rss'), '/resources')
  assert.equal(getActiveNavHref(sections, '/articles', new URLSearchParams('group=analysis')), '/articles?group=analysis')
  assert.equal(getActiveNavHref(sections, '/articles', new URLSearchParams('q=test')), '/articles')
  assert.equal(getActiveNavHref(sections, '/articles/example'), '/articles')
})

test('matching respects path boundaries, trailing slashes, and longest nested entry', () => {
  const sections = [{ items: [{ href: '/tools' }, { href: '/tools/nested' }, { href: '/tools#analysis' }] }]
  assert.equal(getActiveNavHref(sections, '/tools/nested/detail'), '/tools/nested')
  assert.equal(getActiveNavHref(sections, '/tools/'), '/tools')
  assert.equal(getActiveNavHref(sections, '/tools-other'), null)
  assert.equal(getActiveNavHref(sections, null), null)
  assert.equal(getActiveNavHref([{ items: [{ href: 'https://example.com', external: true }] }], '/'), null)
})

test('desktop menu renders route state instead of featured styling', async () => {
  const header = await readFile(new URL('../../app/(site)/components/SiteHeader.jsx', import.meta.url), 'utf8')
  const css = await readFile(new URL('../../app/globals.css', import.meta.url), 'utf8')
  assert.doesNotMatch(header, /item\.featured|site-menu-item-featured/)
  assert.match(header, /item\.authorityHub/)
  assert.match(header, /item\.href === activeHref/)
  assert.match(header, /aria-current=\{active \? 'page' : undefined\}/)
  assert.match(css, /\.site-menu-item-active\s*\{/)
  assert.doesNotMatch(css, /site-menu-item-featured/)
})

test('homepage uses one header navigation with a recommendation group', async () => {
  const header = await readFile(new URL('../../app/(site)/components/SiteHeader.jsx', import.meta.url), 'utf8')
  const css = await readFile(new URL('../../app/globals.css', import.meta.url), 'utf8')
  const homepage = await readFile(new URL('../../app/(site)/page.jsx', import.meta.url), 'utf8')
  assert.match(header, /<nav ref=\{navWrapRef\} aria-label=\{pick\(locale, '主导航'/)
  assert.match(header, /site-header-recommendations/)
  assert.doesNotMatch(header, /site-header-recommendation-menu|site-nav-cluster-browse|site-nav-browse-tab/)
  assert.match(header, /新书出版发售/)
  assert.match(header, /X大互动/)
  assert.match(header, /site-header-recommendations flex shrink-0/)
  assert.doesNotMatch(header, /hidden 2xl:inline-flex|site-nav-cluster-other/)
  assert.match(header, /\['systems', 'community', 'ranbi', 'about'\]/)
  assert.match(header, /site-mobile-quick-nav/)
  assert.match(header, /site-mobile-shortcut-chip/)
  assert.doesNotMatch(header, /MOBILE_NAV_GROUPS|移动端主导航/)
  assert.doesNotMatch(css, /\.site-nav-cluster-other|\.site-mobile-quick-link \+ \.site-mobile-quick-link/)
  assert.match(header, /hidden min-w-0 flex-1 md:block xl:hidden[\s\S]*<SiteSearch mobile/)
  assert.match(header, /site-header-trailing flex shrink-0/)
  assert.doesNotMatch(header, /site-header-compact-picks/)
  assert.doesNotMatch(homepage, /HomeQuickNav|首页快捷入口/)
})
