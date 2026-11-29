import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildXhsLongArticlePaste,
  buildXhsLongArticlePasteFromMarkdown,
  normalizeXhsArticleHtml,
} from '../lib/distribution/xhsLongArticlePrep.js'

test('normalizeXhsArticleHtml 降级标题', () => {
  const out = normalizeXhsArticleHtml('<h2>一</h2><h3>二</h3>')
  assert.ok(out.includes('<h1>一</h1>'))
  assert.ok(out.includes('<h2>二</h2>'))
})

test('buildXhsLongArticlePaste 去掉文首 blockquote 并只加摘要首句', () => {
  const title = '智能体走出聊天框：互联互通的两条路与可核验边界'
  const summary = '智能体要交付可追责的外部结果，必须接上真实系统。'
  const articleHtml =
    '<blockquote><p>作者</p></blockquote><h2>一、先给结论</h2><p>正文</p>'
  const { html, text, skippedAuthorIntroInTiptap } = buildXhsLongArticlePaste({
    title,
    summary,
    articleHtml,
  })
  assert.equal(skippedAuthorIntroInTiptap, true)
  assert.ok(html.startsWith(`<p>${summary.slice(0, 120)}</p>`))
  assert.ok(!html.includes(`<h1>${title}</h1>`))
  assert.ok(!html.includes('<blockquote>'))
  assert.ok(html.includes('<h1>一、先给结论</h1>'))
  assert.ok(text.includes(summary.slice(0, 20)))
  assert.ok(text.includes('一、先给结论'))
})

test('buildXhsLongArticlePasteFromMarkdown 渲染并去 blockquote', () => {
  const title = '演示标题'
  const summary = '智能体要交付可核验的外部结果。'
  const markdown = '> 作者\n\n## 一节\n\n段落。'
  const { html, lead } = buildXhsLongArticlePasteFromMarkdown({ title, summary, markdown })
  assert.ok(html.startsWith(`<p>${summary}</p>`))
  assert.equal(lead, summary.slice(0, 120))
  assert.ok(/<h1[^>]*>一节<\/h1>/.test(html))
  assert.ok(!html.includes('<blockquote>'))
})