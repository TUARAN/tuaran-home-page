import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as codexResets from '../../lib/ai/codexResets.js'
import * as rotation from '../../app/(site)/components/useHomeRotation.mjs'
import * as engine from '../../lib/home/homeRecommendationEngine.js'
import * as contactChannels from '../../lib/site/contactChannels.js'
import * as shopCatalog from '../../lib/shop/shopCatalog.js'
import { SECONDARY_SITES } from '../../lib/site/secondarySites.js'

const require = createRequire(import.meta.url)
const { transform } = require('next/dist/build/swc')
const Link = ({ href, children, ...props }) => React.createElement('a', { href, ...props }, children)
const dependencies = {
  react: React,
  'react/jsx-runtime': require('react/jsx-runtime'),
  'next/link': Link,
  'next/image': () => null,
  'react-dom': require('react-dom'),
  './useHomeRotation.mjs': rotation,
  './HomeCardCarousel.module.css': { slide: 'slide', controls: 'controls' },
  './HomeFilm.module.css': { nodes: 'nodes', sweep: 'sweep' },
  './HomeRechargeCard.module.css': { card: 'card' },
  '../../../lib/ai/codexResets': codexResets,
  '../../../lib/shop/shopCatalog': shopCatalog,
  '../../../lib/transit/transitSource': { TRANSIT_OVERVIEW_PATH: '/transit-overview' },
  '../../../lib/transit/transitSource.js': { TRANSIT_OVERVIEW_PATH: '/transit-overview' },
  '../../../lib/site/contactChannels': contactChannels,
  '../../../lib/site/i18n': { pick: (_, zh) => zh },
  'next/navigation': { useRouter: () => ({ push() {} }) },
  '@tabler/icons-react': new Proxy({}, { get: () => () => null }),
  '../../../lib/home/homeRecommendationEngine': engine,
  '../../../lib/site/siteAnalytics': { trackSiteEvent() {} },
  '../../../lib/home/homeAuthority': { HOME_OBSERVATION_ENTRY_LINKS: [] },
  './H5PullToRefresh': ({ children }) => children,
  './HomeSectionCouplet': () => null,
  './HomeSectionIconAction': {
    HomeSectionIconButton: ({ children }) => React.createElement('button', null, children),
    HomeSectionIconGlyph: () => null,
    HomeSectionIconLink: ({ children, href, title, 'aria-label': ariaLabel }) => React.createElement(
      'a',
      { href, title, 'aria-label': ariaLabel },
      children || title,
    ),
  },
  './LocaleProvider': { T: ({ zh }) => zh, useLocale: () => ({ locale: 'zh' }) },
  './HomeReadingListSkeleton': ({ previewCount = 6 } = {}) => (
    React.createElement('div', { className: 'home-reading-skeleton', 'data-skeleton-count': previewCount })
  ),
}

async function loadComponent(name) {
  const source = await readFile(new URL(`../../app/(site)/components/${name}.jsx`, import.meta.url), 'utf8')
  const { code } = await transform(source, {
    jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'automatic' } } },
    module: { type: 'commonjs' },
  })
  const loadedModule = { exports: {} }
  new Function('require', 'module', 'exports', code)((id) => {
    assert.ok(Object.hasOwn(dependencies, id), `Unexpected dependency: ${id}`)
    return dependencies[id]
  }, loadedModule, loadedModule.exports)
  return loadedModule.exports
}

test('桌面首页智充社和日历共用轮播，点击前不请求外站资源', async () => {
  const page = await readFile(new URL('../../app/(site)/page.jsx', import.meta.url), 'utf8')
  assert.match(page, /<HomeMasonry>\s*<div className="home-masonry-item home-recharge-desktop">\s*<HomeCardCarousel\s+rechargeSite=\{rechargeSite\}\s+recharge=\{<HomeRechargeCard site=\{rechargeSite\} \/>\}\s+calendar=\{<HomeCodexResetCard \/>\}/)
  assert.doesNotMatch(page, /低价 Codex 直充/)
  dependencies['./WeChatContact'] = (await loadComponent('WeChatContact')).default
  const Card = (await loadComponent('HomeRechargeCard')).default
  const site = SECONDARY_SITES.find((item) => item.id === 'gptplus')
  const html = renderToStaticMarkup(React.createElement(Card, { site }))
  assert.match(html, /东尼智充社/)
  assert.match(html, /推广/)
  assert.match(html, /复制微信号 atar24/)
  assert.doesNotMatch(html, /<a\b[^>]*>(?:(?!<\/a>)[\s\S])*?<button/)
  assert.match(html, /站长力荐、价格更优、服务更稳/)
  assert.match(html, /rel="sponsored noopener noreferrer"/)
  assert.deepEqual(
    [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]),
    ['/transit-overview', shopCatalog.findShopItem(site.id).href],
  )
  assert.match(html, /aria-label="中转服务总览"/)
  assert.match(html, /中转总览/)
  assert.doesNotMatch(html, /<(?:link|iframe|script|img|video|form)\b|[¥￥]/)
  assert.equal(renderToStaticMarkup(React.createElement(Card, { site: { id: 'unavailable' } })), '')
})

test('手机首页默认展示博主联盟，智充社共用卡片并保留推广入口', async () => {
  const css = await readFile(new URL('../../app/globals.css', import.meta.url), 'utf8')
  assert.match(css, /@media \(max-width: 767px\) \{\s*\.home-main-grid \.home-recharge-desktop,\s*\.home-alliance-banner \{\s*display: none/)
  dependencies['./WeChatContact'] = (await loadComponent('WeChatContact')).default
  const Card = (await loadComponent('HomeRechargeCard')).default
  dependencies['./HomeRechargeCard'] = Card
  dependencies['./HomeCodexResetCard'] = (await loadComponent('HomeCodexResetCard')).default
  dependencies['./HomeFilm'] = (await loadComponent('HomeFilm')).default
  dependencies['./HomeCarouselArrows'] = (await loadComponent('HomeCarouselArrows')).default
  const Banner = (await loadComponent('HomeAllianceBanner')).default
  const site = SECONDARY_SITES.find((item) => item.id === 'gptplus')
  const renderBanner = (rechargeSite) => renderToStaticMarkup(React.createElement(Banner, { rechargeSite }))
  const initial = renderBanner(site)
  assert.match(initial, /上一张.*下一张/)
  assert.doesNotMatch(initial, /暂停轮播|继续轮播/)
  assert.doesNotMatch(initial, /aria-pressed/)
  const slides = initial.split('class="home-alliance-h5-card"')
  assert.equal(slides.length, 5)
  assert.match(slides[4], /^ aria-hidden="true" inert=""[^]*播放短片[^]*class="controls"/)
  assert.doesNotMatch(initial, /<video|\.mp4|home-promo-pause/)
  assert.match(slides[1], /^ aria-hidden="false"[^]*博主联盟/)
  assert.match(slides[2], /^ aria-hidden="true" inert=""[^]*东尼智充社/)
  assert.match(slides[3], /^ aria-hidden="true" inert=""[^]*href="\/codex-reset"[^]*查看日历/)
  const fallback = renderBanner({ id: 'unavailable' })
  assert.equal(fallback.split('class="home-alliance-h5-card"').length, 4)
  assert.match(fallback, /博主联盟[^]*Codex 重置日历[^]*播放短片[^]*上一张[^]*下一张/)
  assert.doesNotMatch(fallback, /home_recharge/)
  const mobile = renderToStaticMarkup(React.createElement(Card, { site, mobile: true }))
  assert.match(mobile, /复制微信号 atar24/)
  assert.match(mobile, /data-analytics-surface="home_recharge"/)
  assert.match(mobile, /查看套餐和价格/)
  assert.deepEqual([...mobile.matchAll(/href="([^"]+)"/g)].map((match) => match[1]),
    ['/transit-overview', shopCatalog.findShopItem(site.id).href])
})

test('桌面轮播仅展示一项，智充社下架时跳过，短片仅在轮播内展示', async () => {
  const page = await readFile(new URL('../../app/(site)/page.jsx', import.meta.url), 'utf8')
  assert.doesNotMatch(page, /<HomeFilm\b/)
  const styles = await readFile(new URL('../../app/(site)/components/HomeFilm.module.css', import.meta.url), 'utf8')
  assert.match(styles, /aspect-ratio: 16 \/ 9/)
  assert.doesNotMatch(styles, /url\(/)
  assert.doesNotMatch(styles.slice(styles.indexOf('.film {')), /infinite/)
  dependencies['./HomeFilm'] = (await loadComponent('HomeFilm')).default
  dependencies['./HomeCarouselArrows'] = (await loadComponent('HomeCarouselArrows')).default
  const Carousel = (await loadComponent('HomeCardCarousel')).default
  const render = rechargeSite => renderToStaticMarkup(React.createElement(Carousel, {
    rechargeSite, recharge: 'recharge-card', calendar: 'calendar-card',
  }))
  const html = render(SECONDARY_SITES.find(site => site.id === 'gptplus'))
  assert.match(html, /播放短片.*class="controls".*上一张.*下一张/)
  assert.doesNotMatch(html, /暂停轮播|继续轮播|aria-current/)
  assert.doesNotMatch(html, /aria-pressed/)
  const slides = html.split('class="slide"').slice(1)
  assert.equal(slides.length, 3)
  assert.match(slides[0], /^ aria-hidden="false">recharge-card/)
  assert.match(slides[1], /^ aria-hidden="true" inert="">calendar-card/)
  assert.match(slides[2], /^ aria-hidden="true" inert="">.*播放短片/)
  assert.doesNotMatch(html, /<video|\.mp4/)
  const fallback = render({ id: 'unavailable' })
  assert.doesNotMatch(fallback, /recharge-card/)
  assert.match(fallback, /aria-hidden="false">calendar-card/)
})

test('刊头分支默认持续流动，悬停高亮和常驻亮点都从左向右', async () => {
  const Branch = (await loadComponent('HomeBranchTrace')).default
  const html = renderToStaticMarkup(React.createElement(Branch))
  assert.match(html, /^<div[^>]*aria-hidden="true">/)
  assert.doesNotMatch(html, /<(?:img|image|canvas|video|script)\b/)
  const nodes = html.match(/<path d="([^"]+)" class="nodes"/)?.[1]
  assert.equal(nodes.match(/M/g).length, 5)
  assert.equal(html.match(/<animateMotion\b/g).length, 1)
  const motion = html.match(/<animateMotion path="([^"]+)"[^>]*repeatCount="indefinite"/)?.[1]
  const sweep = [...html.slice(html.indexOf('<g class="sweep"')).matchAll(/<path d="([^"]+)"/g)].map(([, d]) => d)
  assert.equal(sweep.length, 3)
  assert.equal(motion, sweep[1] + sweep[2])
  for (const d of sweep) assert.match(d, /^M0 32.*H1000$/)

  const css = await readFile(new URL('../../app/(site)/components/HomeFilm.module.css', import.meta.url), 'utf8')
  const idle = css.match(/@media \(prefers-reduced-motion: no-preference\) \{([\s\S]*?)\n\}/)?.[1]
  assert.match(idle, /\.flow \{ opacity: 1/)
  assert.doesNotMatch(idle, /:hover/)
  const highlight = css.match(/@keyframes sweep \{([\s\S]*?)\n\}/)?.[1]
  const offsets = [...highlight.matchAll(/stroke-dashoffset: ([-.\d]+)/g)].map(([, n]) => Number(n))
  assert.ok(offsets[0] > offsets.at(-1), '沿 SVG 路径向右移动要求偏移量递减')
  assert.match(css, /\.branch:hover \.sweep \{ animation: sweep /)
  assert.match(css, /\.branch:hover \.arrival \{ animation: arrive /)
  assert.doesNotMatch(css, /data-reading[^{}]*\.flow/)
})

test('短片封面使用内联线稿，点击前没有播放器、外部海报或视频地址', async () => {
  const Film = (await loadComponent('HomeFilm')).default
  const html = renderToStaticMarkup(React.createElement(Film))
  assert.match(html, /<button[^>]*aria-haspopup="dialog".*播放短片/)
  assert.match(html, /<svg\b/)
  assert.match(html, /0:15/)
  assert.doesNotMatch(html, /<(?:dialog|video|source|img|image|canvas|link|a)\b|\.mp4|poster=/)
})

test('视频卡片在播放按钮外标明生成模型和原始提示语', async () => {
  const Film = (await loadComponent('HomeFilm')).default
  const html = renderToStaticMarkup(React.createElement(Film))
  const credit = html.match(/<\/button>\s*<figcaption\b[^>]*>(.*?)<\/figcaption>/)?.[1]
  assert.match(credit, /由 GPT-6\.3 Astra Ultra 生成/)
  assert.match(credit, /提示语.*“基于站点，出15秒宣传片”/)
})

const Reading = (await loadComponent('HomeFeaturedReadingClient')).default
dependencies['./HomeFeaturedReadingClient'] = Reading
const { default: Columns, HomeInspirations } = await loadComponent('HomePrimaryColumnsClient')
const catalog = Array.from({ length: 24 }, (_, index) => ({
  id: `column:entry-${index}`, section: 'column', sectionLabel: '创作',
  title: `首屏文章 ${index}`, summary: `文章摘要 ${index}`, href: `/articles/entry-${index}`,
  date: '2026-09-10', sortKey: '2026-09-10',
}))
const props = {
  catalog,
  inspirations: [{ id: 'first-spark', date: '2026-09-10', title: '首屏灵感', summary: '无需等待推荐接口', category: 'ai' }],
}

function readingProps(overrides = {}) {
  const batchCatalog = overrides.catalog ?? catalog
  const initialSettings = overrides.initialSettings ?? {}
  const initialItems = overrides.initialItems ?? engine.chooseHomeRecommendationBatch(
    batchCatalog,
    initialSettings,
    0,
    [],
    { includeHighlights: true },
  )
  return {
    catalog: batchCatalog,
    initialSettings,
    initialItems,
    recommendationPrimed: overrides.recommendationPrimed ?? true,
    initialRuntimeCatalogReady: overrides.initialRuntimeCatalogReady ?? true,
    ...overrides,
  }
}

function renderHomeColumns({ reading = null, inspirations: sparks = props.inspirations } = {}) {
  return renderToStaticMarkup(React.createElement(React.Fragment, null,
    React.createElement(Columns, {
      featuredReading: reading || React.createElement(Reading, readingProps()),
    }),
    React.createElement(HomeInspirations, { items: sparks }),
  ))
}

test('server HTML contains article loading state and readable inspirations without a baked catalog', () => {
  const html = renderHomeColumns(props)
  assert.doesNotMatch(html, /首屏文章/)
  assert.match(html, /首屏灵感/)
  assert.match(html, /href="\/feed\/first-spark"/)
  assert.match(html, /home-reading-skeleton/)
})

test('inspirations remain readable even when the recommendation catalog is empty', () => {
  const html = renderHomeColumns({ reading: React.createElement(Reading, { catalog: [] }) })
  assert.match(html, /首屏灵感/)
  assert.match(html, /aria-busy="true"/)
})

test('homepage inspiration preview keeps two mobile items and shows more on desktop', () => {
  const items = Array.from({ length: 3 }, (_, index) => ({
    id: `spark-${index}`,
    date: '2026-09-10',
    title: `灵感 ${index}`,
    summary: '首页精选',
    category: 'ai',
  }))
  const mobileHtml = renderToStaticMarkup(React.createElement(HomeInspirations, { items, instance: 'mobile' }))
  const desktopHtml = renderToStaticMarkup(React.createElement(HomeInspirations, { items }))
  assert.match(mobileHtml, /灵感 0/)
  assert.match(mobileHtml, /灵感 1/)
  assert.doesNotMatch(mobileHtml, /灵感 2/)
  assert.match(desktopHtml, /灵感 2/)
})

test('home inspiration card has a direct feed link without tabs or a subtitle', () => {
  const html = renderToStaticMarkup(React.createElement(HomeInspirations, { items: props.inspirations }))
  assert.match(html, /href="\/feed"/)
  assert.match(html, /查看全部灵感/)
  assert.doesNotMatch(html, /tablist|tabpanel|随手记下的发现|首页灵感范围/)
})

test('initial recommendations are deterministic for matching server and hydration renders', () => {
  const first = renderToStaticMarkup(React.createElement(Reading, readingProps()))
  const second = renderToStaticMarkup(React.createElement(Reading, readingProps()))
  assert.equal(first, second)
})

test('home latest list does not show admin pins before recommendation settings load', () => {
  const batchCatalog = [
    {
      id: 'research:topics:workbuddy-tutorial-resources',
      section: 'research',
      sectionLabel: '实践',
      tagLabel: 'WorkBuddy',
      title: '腾讯 WorkBuddy 免费学习资源',
      summary: '10 份 PDF、50 节视频',
      href: '/articles/research/topics/workbuddy-tutorial-resources',
      date: '2026-08-28',
      sortKey: '2026-08-28T11:18:00',
    },
    ...catalog,
  ]
  const html = renderToStaticMarkup(React.createElement(Reading, readingProps({
    catalog: batchCatalog,
    initialSettings: {},
    recommendationPrimed: false,
    initialRuntimeCatalogReady: false,
  })))
  assert.match(html, /home-article-scope-latest[^>]*aria-selected="true"/)
  assert.doesNotMatch(html, /置顶|home-badge-pinned/)
  assert.doesNotMatch(html, /腾讯 WorkBuddy 免费学习资源/)
})

test('home article list ignores obsolete server catalog props including pinned items', () => {
  const pinnedId = 'research:topics:workbuddy-tutorial-resources'
  const workbuddy = {
    id: pinnedId,
    section: 'research',
    sectionLabel: '实践',
    tagLabel: 'WorkBuddy',
    title: '腾讯 WorkBuddy 免费学习资源',
    summary: '10 份 PDF、50 节视频',
    href: '/articles/research/topics/workbuddy-tutorial-resources',
    date: '2026-08-28',
    sortKey: '2026-08-28T11:18:00',
  }
  const batchCatalog = [workbuddy, ...catalog]
  const initialSettings = { pinnedIds: [pinnedId] }
  const initialItems = engine.chooseHomeLatestInitialBatch(batchCatalog, initialSettings)
  const html = renderToStaticMarkup(React.createElement(Reading, {
    catalog: batchCatalog,
    initialSettings,
    initialRuntimeCatalogReady: true,
    recommendationPrimed: true,
    initialItems,
  }))
  assert.doesNotMatch(html, /home-badge-pinned/)
  assert.doesNotMatch(html, /腾讯 WorkBuddy 免费学习资源/)
})

test('home article list defaults to latest, hides core tab, and does not render a latest badge', () => {
  const html = renderToStaticMarkup(React.createElement(Reading, readingProps()))
  assert.doesNotMatch(html, /首屏文章/)
  assert.match(html, /最新/)
  assert.match(html, /资源/)
  assert.match(html, /home-article-scope-ai_dev/)
  assert.match(html, />AI</)
  assert.match(html, /home-article-scope-more/)
  assert.ok(html.indexOf('home-article-scope-latest') < html.indexOf('home-article-scope-ai_dev'))
  assert.match(html, /home-article-scope-latest[^>]*aria-selected="true"/)
  assert.doesNotMatch(html, /home-article-scope-recommended/)
  assert.doesNotMatch(html, />主线</)
  assert.doesNotMatch(html, /home-badge-latest/)
})

test('home featured reading keeps the first painted batch after the recommendation API returns', async () => {
  const [clientSource, catalogSource, knowledgeSource] = await Promise.all([
    readFile(new URL('../../app/(site)/components/HomeFeaturedReadingClient.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../lib/home/homeRecommendationCatalogCore.js', import.meta.url), 'utf8'),
    readFile(new URL('../../lib/research/researchKnowledgeItem.js', import.meta.url), 'utf8'),
  ])
  assert.doesNotMatch(clientSource, /mergeHomeRecommendationCatalog/)
  assert.match(clientSource, /selectHomeRecommendationItems/)
  assert.match(clientSource, /firstBatchLockedRef/)
  assert.match(clientSource, /runtimeCatalogReady/)
  assert.match(clientSource, /recommendationPrimed/)
  assert.doesNotMatch(clientSource, /initialItems|initialCatalog|initialSettings/)
  assert.match(clientSource, /HomeReadingListSkeleton/)
  assert.match(clientSource, /home-article-list-pending/)
  assert.doesNotMatch(clientSource, /home-badge-latest/)
  assert.match(clientSource, /getHomeRecommendationRotateDelayMs/)
  assert.doesNotMatch(clientSource, /syncAutomaticBatch/)
  assert.doesNotMatch(clientSource, /if \(Array\.isArray\(data\?\.catalog\)\) setCatalog\(data\.catalog\)/)
  assert.match(catalogSource, /researchPublicSummary\(entry\)/)
  assert.match(knowledgeSource, /researchPublicSummary\(entry\)/)
})

test('首页日历整卡链接到日历，Beta 图解提供微信联系且没有任务表单', async () => {
  const Calendar = (await loadComponent('HomeCodexResetCard')).default
  const card = renderToStaticMarkup(React.createElement(Calendar))
  assert.equal(card.match(/<a /g)?.length, 1)
  assert.match(card, /href="\/codex-reset"[^>]*>[\s\S]*?Codex 重置日历[\s\S]*?查看日历<\/span>/)
  dependencies['../../components/WeChatContact'] = (await loadComponent('WeChatContact')).default
  const Market = (await loadComponent('../codex-reset/market/Market')).default
  const guide = renderToStaticMarkup(React.createElement(Market))
  assert.match(guide, /Beta 版/)
  assert.match(guide, /<figure>[\s\S]*?提出需求[\s\S]*?补测试[\s\S]*?核对结果[\s\S]*?<\/figure>/)
  assert.match(guide, /复制微信号/)
  assert.doesNotMatch(guide, /<(form|input|select|textarea)\b|任务大厅/)
})

test('首页轮播在 prefers-reduced-motion 下不自动轮播，联盟文案也不轮转', async () => {
  const rotationSource = await readFile(new URL('../../app/(site)/components/useHomeRotation.mjs', import.meta.url), 'utf8')
  const bannerSource = await readFile(new URL('../../app/(site)/components/HomeAllianceBanner.jsx', import.meta.url), 'utf8')
  assert.match(rotationSource, /prefers-reduced-motion: reduce/)
  assert.match(bannerSource, /if \(reduceMotion\) return undefined/)
})

test('轮播进出场同步横移，方向由左右操作决定，不切换透明度', () => {
  for (const step of [1, -1]) {
    const card = { animate: (frames, options) => ({ frames, options }) }
    const [exit, enter] = rotation.slideCards(card, card, step)
    assert.deepEqual(exit.options, enter.options)
    assert.deepEqual(exit.frames.map(f => f.transform), ['translateX(0%)', `translateX(${-100 * step}%)`])
    assert.deepEqual(enter.frames.map(f => f.transform), [`translateX(${100 * step}%)`, 'translateX(0%)'])
    for (const frame of [...exit.frames, ...enter.frames]) {
      assert.equal(frame.visibility, 'visible')
      assert.ok(!('opacity' in frame))
    }
  }
})
