import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { inspectPage, audit, sampleReport } from '../../tools/tony-audit/audit.mjs'
import { listStaticPageSitemapEntries } from '../../lib/site/staticPageRegistry.mjs'
import { TOOL_ITEMS } from '../../lib/site/toolItems.js'

const { parse } = createRequire(import.meta.url)('next/dist/compiled/node-html-parser')
const target = 'https://example.org/post?id=2'

test('SEO reports blocking directives, heading jumps, images and link destinations', () => {
  const data = inspectPage(parse(`
    <title>Test</title><meta name="ROBOTS" content="follow, noindex">
    <link rel="canonical" href="/post"><h1>Hello</h1><h3>World</h3>
    <img alt=""><img><a href="/other">More</a><a href="https://sub.example.org/">Sub</a>
    <a href="https://notexample.org">Other</a><a href="javascript:void(0)">Ignore</a>
  `), target)
  assert.deepEqual(data.links.map(link => link.kind), ['内链', '子域名', '外链'])
  assert.equal(data.missingAlt, 1)
  assert.equal(data.preferred, 'https://example.org/post')
  const failed = audit(data,'seo').filter(c => !c.ok).map(c => c.label)
  assert.deepEqual(failed, ['索引指令', '搜索摘要', '标题层级', '图片替代文本', '结构化数据'])
})

test('GEO checks visible article evidence and handles broken JSON-LD', () => {
  const data = inspectPage(parse(`
    <title>文章</title><meta name="author" content="Author">
    <script type="application/ld+json">{"@graph":[{"@type":"Article"}]}</script>
    <script type="application/ld+json">{</script>
    <article><h1>文章</h1><h2>问题</h2><p>${'答'.repeat(40)}</p>
    <time datetime="2026-12-01"></time><ol><li>一</li></ol>
    <a href="https://source.org">来源</a></article>
  `), target)
  assert.deepEqual(data.types, ['Article'])
  assert.deepEqual(audit(data,'geo').filter(c => !c.ok).map(c => c.label), ['结构化数据'])
})

test('sample coverage deduplicates questions, keeps article IDs and excludes partial entries', () => {
  const result = sampleReport(target, [
    { platform:'A', question:'Q', answer:'[来源](' + target + '&utm_source=test#title)' },
    { platform:'B', question:'Q', answer:'https://example.org/post?id=20。' },
    { platform:'A', question:'Q2', answer:'https://other.org/a' },
    { platform:'B', question:'Q3', answer:' ' },
  ])
  assert.deepEqual(result.rows.map(r => r.hit), [true,false,false])
  assert.equal(result.covered,1)
  assert.equal(result.questions,2)
  assert.deepEqual(result.domains,['example.org','other.org'])
  assert.equal(sampleReport(target,[]).hits,0)
})

test('catalog and sitemap expose both pages and the ZIP matches the local sources', () => {
  for (const mode of ['seo','geo']) {
    const href = '/tools/tony-' + mode
    assert.ok(TOOL_ITEMS.some(t => t.href === href))
    assert.ok(listStaticPageSitemapEntries().some(t => t.url === 'https://2aran.com' + href))
  }
  for (const file of ['manifest.json','audit.mjs','popup.html','popup.mjs']) {
    assert.deepEqual(execFileSync('unzip',['-p','public/downloads/tony-audit.zip',file]),readFileSync('tools/tony-audit/' + file))
  }
})
