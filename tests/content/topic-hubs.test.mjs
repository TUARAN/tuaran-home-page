import assert from 'node:assert/strict'
import { access, readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { TOPIC_HUB_GROUPS, TOPIC_HUB_LIST, getTopicHub } from '../../lib/content/topicHubs.js'
import { SUBJECT_KEYS } from '../../lib/content/contentTaxonomy.js'
import { RESEARCH_ENTRY_KEY_SET, RESEARCH_ENTRY_META } from '../../lib/research/catalog.js'
import { PUBLISHED_WORKS } from '../../lib/site/publishedWorks.js'

const root = fileURLToPath(new URL('../..', import.meta.url))
const viewSource = await readFile(new URL('../../app/(site)/topics/TopicHubView.jsx', import.meta.url), 'utf8')

const POSITIONING = {
  'ai-agents': '智能体实践总入口',
  'architecture-cloud': '架构与云工程总入口',
  books: '著作总入口',
  openclaw: 'OpenClaw 总入口',
  editorial: '内容说明总入口',
}

async function pageRoutes() {
  const routes = new Set()
  async function walk(dir, segments) {
    const entries = await readdir(dir, { withFileTypes: true })
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.next') continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        const next = entry.name.startsWith('(') && entry.name.endsWith(')') ? segments : [...segments, entry.name]
        await walk(full, next)
      } else if (/^page\.(jsx|js|mdx|tsx)$/.test(entry.name)) {
        routes.add(`/${segments.join('/')}`.replace(/\/$/, '') || '/')
      }
    }
  }
  await walk(path.join(root, 'app'), [])
  return routes
}

const routes = await pageRoutes()

test('topic hubs share one directory layout and keep the lead without standing', () => {
  assert.match(viewSource, /\{hub\.description\}/)
  assert.doesNotMatch(viewSource, /hub\.standing/)
  assert.match(viewSource, /text-\[1\.9rem\]/)
  assert.match(viewSource, /md:text-\[2\.3rem\]/)
  assert.match(viewSource, /py-6 md:py-8/)
  assert.doesNotMatch(viewSource, /py-8 md:py-10/)
  assert.match(viewSource, /主线目录/)
  assert.match(viewSource, /section\.items\.map/)
  assert.doesNotMatch(viewSource, /AgentReadingPath|CURATED READING PATH|EXPLORE FURTHER|clamp\(3rem/)
  for (const sentence of [
    'OpenClaw 改动已合并进主分支，书目在著作。',
    '这台站点跑在 Next.js 与 Cloudflare 上。',
    '已出版图书、电子小册和站内可读资源，目录在图书馆。',
    '贡献记录只收已经合并进 OpenClaw 主分支的改动。',
    '作者、选题、核对、更正和 AI 协助。',
  ]) {
    assert.equal(viewSource.includes(sentence), false, sentence)
  }
  assert.equal(TOPIC_HUB_LIST.length, 5)
})

test('each hub is the topic entry, with standing and existing links only', async () => {
  assert.deepEqual(TOPIC_HUB_LIST.map((hub) => hub.path), [
    '/topics/ai-agents',
    '/topics/architecture-cloud',
    '/topics/books',
    '/topics/openclaw',
    '/topics/editorial',
  ])

  for (const hub of TOPIC_HUB_LIST) {
    assert.equal(getTopicHub(hub.slug), hub)
    assert.match(hub.description, new RegExp(POSITIONING[hub.slug]))
    assert.equal(hub.standing.includes('不是'), false)
    assert.ok(hub.standing.length > 8)
    assert.ok(hub.leads.length >= 5, hub.slug)
    assert.equal(new Set(hub.leads.map((lead) => lead.href)).size, hub.leads.length, hub.slug)
    const groups = new Set(hub.leads.map((lead) => lead.group))
    assert.ok(groups.size >= 2, hub.slug)

    for (const lead of hub.leads) {
      assert.equal(lead.href.startsWith('/'), true, lead.href)
      assert.ok(TOPIC_HUB_GROUPS.some((group) => group.id === lead.group), lead.href)
      assert.equal(typeof lead.label, 'string')
      assert.ok(lead.label.length > 1, lead.href)
      assert.equal(typeof lead.note, 'string')
      assert.ok(lead.note.length >= 16, lead.href)
      assert.equal(typeof lead.section, 'string')
      assert.ok(lead.section.length > 0, lead.href)
      assert.equal(lead.href.includes('/diary') || lead.href.includes('year-summary'), false, lead.href)
      await assertLeadExists(lead)
    }
  }

  assert.ok(getTopicHub('openclaw').leads.some((lead) => lead.href === '/about#openclaw-contributions'))
  assert.ok(getTopicHub('books').leads.some((lead) => lead.href === '/books/llm-underlying-logic'))
  assert.ok(getTopicHub('editorial').leads.some((lead) => lead.href === '/editorial'))
  assert.ok(getTopicHub('architecture-cloud').leads.some((lead) => lead.href.includes('cloudflare-d1-free-tier-limit-enforcement')))
  assert.ok(getTopicHub('ai-agents').leads.filter((lead) => lead.group === 'essay').length > 4)
})

async function assertLeadExists(lead) {
  const pathname = lead.href.split(/[?#]/)[0]
  const research = /^\/articles\/research\/(companies|topics|people)\/([a-z0-9-]+)$/.exec(pathname)
  if (research) {
    const key = `${research[1]}/${research[2]}`
    assert.ok(RESEARCH_ENTRY_KEY_SET.has(key), lead.href)
    const meta = RESEARCH_ENTRY_META[key]
    assert.equal(lead.label, meta.title, lead.href)
    assert.equal(lead.note, meta.summary, lead.href)
    assert.equal(lead.date, meta.date, lead.href)
    return
  }

  const archive = /^\/articles\/([^/]+)$/.exec(pathname)
  if (archive && archive[1] !== 'published') {
    const article = JSON.parse(await readFile(path.join(root, 'public/data/article-archive', `${archive[1]}.json`), 'utf8'))
    assert.equal(lead.label, article.title, lead.href)
    assert.equal(lead.note, article.summary, lead.href)
    assert.equal(lead.date, article.date, lead.href)
    assert.ok(routes.has('/articles/[slug]'), lead.href)
    return
  }

  const subject = new URLSearchParams(lead.href.split('?')[1] || '').get('subject')
  if (subject) assert.ok(SUBJECT_KEYS.includes(subject), lead.href)
  assert.ok(routes.has(pathname), lead.href)

  if (lead.href.startsWith('/books/')) {
    const book = PUBLISHED_WORKS.find((item) => item.href === pathname)
    assert.ok(book, lead.href)
    assert.ok(lead.note.includes(book.description), lead.href)
  }

  if (lead.href.includes('#')) {
    const id = lead.href.split('#')[1]
    const candidates = {
      '/about': 'app/(site)/about/page.jsx',
      '/help': 'app/(site)/help/page.jsx',
    }
    const file = candidates[pathname]
    assert.ok(file, lead.href)
    const source = await readFile(path.join(root, file), 'utf8')
    assert.match(source, new RegExp(`id=["']${id}["']|id: '${id}'`))
  }
}

test('hash targets and directory filters stay on public pages', async () => {
  const about = await readFile(path.join(root, 'app/(site)/about/page.jsx'), 'utf8')
  const help = await readFile(path.join(root, 'app/(site)/help/page.jsx'), 'utf8')
  assert.match(about, /id="openclaw-contributions"/)
  assert.match(help, /id: 'editorial'/)
  assert.match(help, /id=\{item\.id\}/)
  await access(path.join(root, 'app/(web-llm)/web-llm/page.jsx'))
})

test('hub pages surface the newest research instead of only the curated list', async () => {
  const { listHubRecent } = await import('../../lib/content/topicHubRecent.js')
  const { selectHubRecent } = await import('../../lib/content/topicHubRecentMatch.js')
  const recent = listHubRecent('ai-agents')
  assert.ok(recent.length >= 3)
  const dates = recent.map((item) => item.date)
  assert.deepEqual([...dates].sort().reverse(), dates)
  assert.equal(RESEARCH_ENTRY_KEY_SET.has('topics/anthropic-engineers-ideas-to-ai-agents'), false)
  const synced = selectHubRecent('ai-agents', [
    ...Object.values(RESEARCH_ENTRY_META)
      .filter((meta) => meta.category === 'topics')
      .map((meta) => ({ ...meta, href: `/articles/research/${meta.category}/${meta.slug}` })),
    {
      title: 'Anthropic 的工程师如何把想法做成 AI 智能体',
      tags: ['MCP', '智能体'],
      date: '2026-12-08',
      time: '10:30:00',
      summary: '新发布的智能体文章应出现在主线最近更新。',
      href: '/articles/research/topics/anthropic-engineers-ideas-to-ai-agents',
    },
    {
      title: '日记里的智能体',
      tags: ['Agent'],
      date: '2026-12-09',
      summary: '日记不进主线最近更新。',
      href: '/diary',
    },
  ])
  assert.equal(synced[0].href, '/articles/research/topics/anthropic-engineers-ideas-to-ai-agents')
  assert.equal(synced.some((item) => item.href === '/diary'), false)
  assert.match(viewSource, /RecentStrip/)
  assert.match(viewSource, /最近更新/)
  assert.match(viewSource, /listLiveHubRecent/)
  assert.match(viewSource, /与已发布内容同步/)
  const runtimeSource = await readFile(new URL('../../lib/content/topicHubRecentRuntime.js', import.meta.url), 'utf8')
  assert.match(runtimeSource, /listRuntimeResearchByCategory\('topics'\)/)
  assert.match(runtimeSource, /listDiscoverablePosts/)
  for (const slug of ['ai-agents', 'architecture-cloud', 'books', 'openclaw', 'editorial']) {
    const page = await readFile(new URL(`../../app/(site)/topics/${slug}/page.jsx`, import.meta.url), 'utf8')
    assert.match(page, /export const runtime = 'edge'/, slug)
    assert.match(page, /export const dynamic = 'force-dynamic'/, slug)
    assert.doesNotMatch(page, /force-static/, slug)
  }
})

test('ai-agents hub reads as chapters with one pick each', () => {
  const hub = getTopicHub('ai-agents')
  assert.ok(hub.chapters.length >= 4)
  const hrefs = new Set(hub.leads.map((lead) => lead.href))
  for (const chapter of hub.chapters) {
    assert.ok(chapter.title.includes('：'), chapter.id)
    assert.ok(chapter.conclusion.length >= 20, chapter.id)
    assert.equal(/不是.{1,20}而是/.test(chapter.conclusion), false, chapter.id)
    assert.ok(hrefs.has(chapter.pick), chapter.pick)
    const pick = hub.leads.find((lead) => lead.href === chapter.pick)
    assert.equal(pick.chapter, chapter.id, chapter.pick)
  }
  const chapterIds = new Set(hub.chapters.map((chapter) => chapter.id))
  for (const lead of hub.leads) {
    if (lead.chapter) assert.ok(chapterIds.has(lead.chapter), lead.href)
  }
  // 兄弟主线由侧栏「主线目录」负责，不在条目里重复。
  assert.equal(hrefs.has('/topics/architecture-cloud'), false)
  assert.equal(hrefs.has('/topics/books'), false)
  assert.match(viewSource, /ChapterSection/)
  assert.match(viewSource, /先读/)
  assert.match(viewSource, /本页章节/)
})

test('recent updates keep full translations out of the author strip', async () => {
  const { selectHubExternal, selectHubRecent, isExternalHubEntry } = await import('../../lib/content/topicHubRecentMatch.js')
  const entries = [
    { title: '认识新的 Gemini 智能体', tags: ['AI 智能体'], date: '2026-12-22', contentType: 'archive', href: '/articles/research/topics/translated-agent' },
    { title: '另一篇智能体转译', tags: ['Agent'], date: '2026-12-21', assistance: '译文和分发助手', href: '/articles/research/topics/translated-agent-2' },
    { title: '编码智能体的记忆机制', tags: ['智能体'], date: '2026-12-20', contentType: 'analysis', href: '/articles/research/topics/own-agent' },
  ]
  assert.equal(isExternalHubEntry(entries[0]), true)
  assert.equal(isExternalHubEntry(entries[1]), true)
  assert.equal(isExternalHubEntry(entries[2]), false)
  assert.deepEqual(selectHubRecent('ai-agents', entries).map((item) => item.href), ['/articles/research/topics/own-agent'])
  assert.deepEqual(selectHubExternal('ai-agents', entries).map((item) => item.href), [
    '/articles/research/topics/translated-agent',
    '/articles/research/topics/translated-agent-2',
  ])
  assert.match(viewSource, /ExternalStrip/)
  assert.match(viewSource, /外部动态/)
  const runtimeSource = await readFile(new URL('../../lib/content/topicHubRecentRuntime.js', import.meta.url), 'utf8')
  assert.match(runtimeSource, /contentType: entry\.contentType/)
})

test('chapter cards and nested reading lists fit a single mobile column', () => {
  const chapter = viewSource.split('function ChapterSection(')[1].split('function ')[0]
  assert.match(chapter, /grid-cols-1.*md:grid-cols-/)
  assert.match(chapter, /<ul className="[^"]*grid-cols-1/)
  const row = viewSource.split('function ChapterRow(')[1].split('function ')[0]
  assert.match(row, /line-clamp-2 md:line-clamp-1/)
  assert.match(row, /overflow-wrap:anywhere/)
})
