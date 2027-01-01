// 文章摘要保护：任何平台摘要只取正文信息，不能拿文首作者介绍、作者署名或用户简介当摘要。
// 只处理摘要文本，不改正文；文首作者介绍仍按各平台手册保留在正文规定位置。

import { AUTHOR_INTRO_LEAD_RE, stripLeadingLineEmoji } from './authorIntroMarkdown.js'

const AUTHOR_INTRO_TEXT_RE = /(?:涂阿燃\s*·\s*(?:AI Agent|Agent 工程师)|涂阿燃\s*·\s*技术作者|持续出版多部(?:技术作品|\[技术作品\])|更多请关注个人.*?(?:网络日志|博主联盟))/u

function collapse(value) {
  return String(value || '').replace(/\s+/g, ' ').trim()
}

function plainLine(value) {
  return stripLeadingLineEmoji(String(value || '')
    .replace(/^>\s?/, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .trim())
}

/** 是否是文首作者介绍/作者署名，或把作者介绍包成 blockquote 的写法。 */
export function looksLikeAuthorIntro(value) {
  const text = String(value || '')
  if (!text.trim()) return false
  if (AUTHOR_INTRO_LEAD_RE.test(text)) return true
  if (AUTHOR_INTRO_TEXT_RE.test(collapse(text))) return true
  return text.split(/\r?\n/).some((line) => {
    const plain = plainLine(line)
    return !plain && /^>\s*(?:✨|📚|🔗)?\s*涂阿燃\s*·/u.test(line)
      || /^(?:涂阿燃\s*·|持续出版多部|更多请关注个人)/u.test(plain)
  })
}

function cleanSummaryLine(line) {
  let text = String(line || '').trim()
  if (!text) return ''
  text = text
    .replace(/^>\s?/, '')
    .replace(/^#{1,6}\s+/, '')
    .replace(/^[-*+]\s+/, '')
    .replace(/^\d+[.)]\s+/, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return text
}

/** 从 Markdown 或纯文本摘出摘要；跳过文首作者介绍、标题、图片、短链、代码块和 URL。 */
export function summaryFromText(text, { title = '', max = 280, markdown = false } = {}) {
  const titleText = cleanSummaryLine(title)
  const picked = []
  let inFence = false
  for (const rawLine of String(text || '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.trim()
    if (/^```/.test(line)) { inFence = !inFence; continue }
    if (inFence) continue
    if (!line) {
      if (picked.length) break
      continue
    }
    if (/^(?:[-*_]\s*){3,}$/.test(line)) continue
    if (/^#{1,6}\s+/.test(line)) continue
    if (markdown && /^\|/.test(line)) continue
    if (/^!\[[^\]]*\]\([^)]*\)\s*$/u.test(line)) continue
    if (/^https?:\/\/\S+$/i.test(line)) continue
    const cleaned = cleanSummaryLine(line)
    if (!cleaned) continue
    if (looksLikeAuthorIntro(line) || looksLikeAuthorIntro(cleaned)) continue
    if (titleText && cleaned === titleText) continue
    if (/^https?:\/\/(?:www\.)?2aran\.com\/s\/\S+$/i.test(cleaned)) continue
    if (/^(?:文章首发在|首发|短链)[：:]/u.test(cleaned)) continue
    picked.push(cleaned)
    if (picked.join(' ').length >= max) break
  }
  return picked.join(' ').replace(/\s+/g, ' ').trim().slice(0, max)
}

/** 文章摘要优先用给定摘要；给定为空或作者介绍时，从正文首段安全回退。 */
export function summaryFromArticle({ summary = '', markdown = '', plainText = '', title = '', max = 600 } = {}) {
  const given = collapse(summary)
  if (given && !looksLikeAuthorIntro(given)) return given.slice(0, max)
  const fromMarkdown = markdown ? summaryFromText(markdown, { title, max, markdown: true }) : ''
  if (fromMarkdown) return fromMarkdown
  return plainText ? summaryFromText(plainText, { title, max }) : ''
}
