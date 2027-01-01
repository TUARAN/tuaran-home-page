// 小红书长文：一键排版前正文整理，避免第 1 张卡片空白（文首 blockquote 不会上图）。

import { renderMarkdown } from '../research/markdown.js'
import { summaryFromArticle } from '../site/articleSummary.js'

const BLOCKQUOTE_RE = /^(\s*<blockquote[\s>][\s\S]*?<\/blockquote>\s*)+/i

/** 站内 HTML 做小红书长文层级：h2→h1，h3/h4→h2。 */
export function normalizeXhsArticleHtml(html) {
  return String(html || '')
    .replace(/<h2\b/gi, '<h1')
    .replace(/<\/h2>/gi, '</h1>')
    .replace(/<h3\b/gi, '<h2')
    .replace(/<\/h3>/gi, '</h2>')
    .replace(/<h4\b/gi, '<h2')
    .replace(/<\/h4>/gi, '</h2>')
}

export function stripLeadingBlockquotes(html) {
  let body = String(html || '').trimStart()
  while (BLOCKQUOTE_RE.test(body)) {
    body = body.replace(BLOCKQUOTE_RE, '').trimStart()
  }
  return body
}

export function stripDuplicateLeadingH1(html, title) {
  const t = String(title || '').trim()
  if (!t) return html
  const re = new RegExp(`^\\s*<h1[^>]*>\\s*${escapeRegExp(t)}\\s*</h1>\\s*`, 'i')
  return String(html || '').replace(re, '')
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function plainFromHtml(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/h1>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * 生成粘贴进 `.tiptap.ProseMirror` 的 `{ html, text }`。
 * 不把 authorIntroHtml 放入 tiptap。长文页已有标题输入框，卡片会显示标题与阅读时长，tiptap 文首只放摘要首句，勿再粘同款 &lt;h1&gt; 标题（会重复）。
 */
export function buildXhsLongArticlePaste({ title, summary, articleHtml }) {
  const t = String(title || '').trim()
  const plain = plainFromHtml(articleHtml)
  const sum = summaryFromArticle({ summary, plainText: plain, title: t, max: 120 })
  const lead = sum.slice(0, 120)
  let body = stripLeadingBlockquotes(articleHtml)
  body = stripDuplicateLeadingH1(normalizeXhsArticleHtml(body), t)
  const coverHtml = lead ? `<p>${lead}</p>` : ''
  const html = coverHtml + body
  const text = plainFromHtml(html)
  return { html, text, lead, skippedAuthorIntroInTiptap: true }
}

/** 任务台 / 离线：从已整理的 Markdown 渲染并生成 tiptap 粘贴包。 */
export function buildXhsLongArticlePasteFromMarkdown({ title, summary, markdown }) {
  const articleHtml = renderMarkdown(String(markdown || '').trim(), { title: String(title || '').trim() })
  return buildXhsLongArticlePaste({ title, summary, articleHtml })
}