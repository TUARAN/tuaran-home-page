import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

import robots from '../../app/robots.js'
import { GEO_AI_CRAWLER_POLICY, geoCrawlerAgents } from '../../lib/site/geoGovernance.js'
import { buildSiteEntityGraph, PERSON_ID, personRef, WEBSITE_ID } from '../../lib/site/siteEntity.js'
import { buildFaqPageJsonLd, extractResearchFaq } from '../../lib/research/researchFaq.js'

test('robots.txt 的 AI 爬虫与 GEO 口径表完全一致', () => {
  const robotAgents = robots().rules.map((rule) => rule.userAgent).filter((agent) => agent !== '*')
  const policyAgents = GEO_AI_CRAWLER_POLICY.flatMap((row) => row.agents)
  assert.deepEqual([...robotAgents].sort(), [...policyAgents].sort())
  assert.equal(new Set(policyAgents).size, policyAgents.length, '同一 User-Agent 只能登记一次')
  for (const row of GEO_AI_CRAWLER_POLICY) assert.ok(row.agents.length > 0, row.bot)
  for (const rule of robots().rules) assert.ok(rule.disallow.includes('/admin/'))
})

test('检索类 AI 爬虫全部放行', () => {
  const allowed = new Set(geoCrawlerAgents('allow'))
  for (const agent of ['OAI-SearchBot', 'PerplexityBot', 'Claude-SearchBot', 'Applebot', 'Googlebot', 'Bingbot']) {
    assert.ok(allowed.has(agent), agent)
  }
})

test('Person / WebSite 只定义一次，personRef 以 @id 引用', () => {
  const graph = buildSiteEntityGraph({ sameAs: ['https://github.com/TUARAN'] })
  assert.deepEqual(graph['@graph'].map((node) => node['@id']), [PERSON_ID, WEBSITE_ID])
  assert.equal(personRef()['@id'], PERSON_ID)
  assert.equal(personRef().sameAs, undefined)
})

test('公开调研页用 personRef 引用作者，不内联 sameAs', {
  skip: process.env.ADMIN_PAGES_BUILD === '1' ? '后台构建已移除公开调研路由' : false,
}, () => {
  const research = readFileSync(new URL('../../app/(site)/articles/research/[category]/[slug]/page.jsx', import.meta.url), 'utf8')
  assert.ok(!research.includes('https://x.com/Anthony404'), '调研页不再内联 sameAs')
  assert.ok(research.includes('personRef()'))
})

test('FAQ 只从「常见问题」节抽取，少于两条不输出', () => {
  const md = [
    '# 标题', '', '### 正文里的问句？', '不算。', '',
    '## 常见问题', '', '### Skill 是什么？', '', '一个装着 **说明** 的文件夹，见 [文档](https://x.y)。', '',
    '### 和 MCP 有什么不同？', 'MCP 连接外部工具。', '多段也合并。', '',
    '## 来源', '### 不该进来？', '不该。',
  ].join('\n')
  const faq = extractResearchFaq(md)
  assert.deepEqual(faq, [
    { question: 'Skill 是什么？', answer: '一个装着 说明 的文件夹，见 文档。' },
    { question: '和 MCP 有什么不同？', answer: 'MCP 连接外部工具。 多段也合并。' },
  ])
  const ld = buildFaqPageJsonLd(faq, 'https://2aran.com/a')
  assert.equal(ld['@type'], 'FAQPage')
  assert.equal(ld.mainEntity.length, 2)
  assert.deepEqual(extractResearchFaq('## 常见问题\n\n### 只有一条？\n是。'), [])
  assert.equal(buildFaqPageJsonLd([], ''), null)
})

test('真实调研的常见问题节可以被抽取', () => {
  const md = readFileSync(new URL('../../research/topics/2026-12-09-openrouter-claude-skills.md', import.meta.url), 'utf8')
  assert.ok(extractResearchFaq(md).length >= 2)
})
