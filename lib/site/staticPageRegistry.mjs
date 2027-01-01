/**
 * 普通静态页面的 SEO 注册表。
 *
 * 这里只保存路由与索引策略，供 sitemap 的服务端构建和 Node 审计脚本复用。
 * 富页面、文章、调研和动态参数页面各自由已有内容注册表管理。
 * 本文件不得被客户端组件导入。
 */

const INDEXABLE_PATHS = [
  '/',
  '/a-share-research',
  '/about',
  '/about/resume',
  '/about/resume/agent',
  '/about/resume/general',
  '/articles',
  '/articles/published',
  '/articles/year-summary',
  '/books/seedance-guide',
  '/books/llm-underlying-logic',
  '/books/programmer-growth-notes',
  '/books/ai-bots-guide',
  '/bookmarks',
  '/bookmarks/ai-tools',
  '/bookmarks/dev-resources',
  '/bookmarks/llm-tutorials',
  '/bookmarks/twitter',
  '/bookmarks/youtube',
  '/capabilities',
  '/china-politics',
  '/classical-masterpieces',
  '/circles',
  '/codex-reset/market',
  '/community',
  '/contact',
  '/crypto-research',
  '/crypto-research/rss',
  '/dad-stack',
  '/diary',
  '/donate',
  '/editorial',
  '/feed',
  '/frontend-weekly',
  '/gpt',
  '/help',
  '/honors',
  '/history/ming-qing',
  '/kids-english-roadmap',
  '/mcp-center',
  '/onchain-blog',
  '/onchain-blog/whitepaper',
  '/products/domain-service',
  '/project-manager',
  '/prompt-center',
  '/checkin',
  '/ranbi',
  '/ranbi/ledger',
  '/ranbi/ledger/onchain',
  '/reading',
  '/resources',
  '/resources/books',
  '/resources/2aran-desktop',
  '/resources/ai-learning-library',
  '/resources/ai-music',
  '/resources/codex-learning-resource-map-yichen',
  '/resources/codex-model-switcher',
  '/resources/cz-memoirs',
  '/resources/edge-agent-development',
  '/resources/ethereum-whitepaper',
  '/resources/jianguo-fanglye',
  '/resources/the-crowd',
  '/resources/liang-wenfeng-investor-meeting',
  '/resources/nano-banana-gallery',
  '/resources/niu-lai-movie',
  '/resources/protal-todo-assistant',
  '/resources/rss',
  '/resources/shen-zhi-ding-nei',
  '/resources/speedrun-investing',
  '/resources/tapeout-protocol',
  '/resources/wallpapers',
  '/resources/workbuddy-opc-whitepaper',
  '/resources/workbuddy-smart-hardware-whitepaper',
  '/resources/xiaohongshu-community',
  '/rich-pages',
  '/ru-shi-dao',
  '/services',
  '/shop',
  '/skill-center',
  '/spacex',
  '/tapeout-xiangqi',
  '/topics/ai-agents',
  '/topics/architecture-cloud',
  '/topics/books',
  '/topics/editorial',
  '/topics/openclaw',
  '/tools',
  '/tools/2fa',
  '/tools/auto-commit',
  '/tools/code-miner',
  '/tools/dddd',
  '/tools/digital-human',
  '/tools/github-follow',
  '/tools/github-trending',
  '/tools/html-to-pdf',
  '/tools/image-hosting',
  '/tools/multi-ip',
  '/tools/openclaw-pr-helper',
  '/tools/short-link',
  '/tools/tony-geo',
  '/tools/tony-seo',
  '/tools/aran-distributor',
  '/tools/workbuddy-acp-bridge',
  '/tools/workbuddy-desktop-pet',
  '/tools/workbuddy-desktop-pet/hardware-roadmap',
  '/web3',
  '/web3/us-stocks',
  '/workbuddy-publish-center',
  '/works',
  '/writing-monetization-2026',
]

const NOINDEX_PATHS = [
  '/account',
  '/archives/agent-world-cup',
  '/articles/creation-calendar',
  '/changelog',
  '/x-automation-retrospective',
  '/context-memory',
  '/login',
  '/forgot-password',
  '/reset-password',
  '/messages',
  '/notifications',
  '/oauth/authorize',
  '/oauth/authorize/complete',
  '/public-opinion',
  '/register',
  '/traffic',
  '/voice-tasks',
  '/x-workbench/ops',
]

// X 子站页面：源码在主站路由下，对外地址是 x.2aran.com 短路径，主域访问会 308 过去。
// 可以收录，但不进主站 sitemap，canonical 用 x.2aran.com 绝对地址。
const X_SITE_PAGES = [
  ['/resources/big-interaction-whitepaper', '/theory'],
  ['/resources/big-interaction-whitepaper/roundtable', '/roundtable'],
  ['/resources/x-reply-clipboard-extension', '/extension'],

]

function entry(path, indexable) {
  return Object.freeze({
    path,
    canonical: path,
    indexable,
    sitemap: indexable,
    kind: 'static',
  })
}

export const STATIC_PAGE_REGISTRY = Object.freeze([
  ...INDEXABLE_PATHS.map((path) => entry(path, true)),
  ...NOINDEX_PATHS.map((path) => entry(path, false)),
  ...X_SITE_PAGES.map(([path, shortPath]) => Object.freeze({ path, canonical: `https://x.2aran.com${shortPath}`, indexable: true, sitemap: false, kind: 'static' })),
  Object.freeze({ path: '/resources/x-reply-clipboard-extension/docs', canonical: 'https://x.2aran.com/theory', indexable: false, sitemap: false, kind: 'static' }),
  Object.freeze({ path: '/resources/big-interaction-whitepaper/calendar', canonical: 'https://x.2aran.com/roundtable', indexable: false, sitemap: false, kind: 'static' }),
  Object.freeze({ path: '/resources/big-interaction-whitepaper/grokbot', canonical: 'https://x.2aran.com/theory', indexable: false, sitemap: false, kind: 'static' }),
  Object.freeze({ path: '/rank', canonical: 'https://rank.2aran.com/', indexable: true, sitemap: false, kind: 'static' }),
  Object.freeze({ path: '/x-workbench', canonical: 'https://x.2aran.com/', indexable: false, sitemap: false, kind: 'static' }),
  Object.freeze({ path: '/web-llm/embed', canonical: '/web-llm', indexable: false, sitemap: false, kind: 'static' }),
].sort((a, b) => a.path.localeCompare(b.path)))

export function getStaticPage(pathname) {
  return STATIC_PAGE_REGISTRY.find((page) => page.path === pathname)
}

export function listStaticPageSitemapEntries(siteUrl = 'https://2aran.com') {
  return STATIC_PAGE_REGISTRY
    .filter((page) => page.sitemap)
    .map((page) => ({ url: `${siteUrl}${page.path === '/' ? '' : page.path}` }))
}
