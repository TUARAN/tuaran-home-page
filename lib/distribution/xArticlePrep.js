// X Articles（Draft.js）专用粘贴包：正文与首发短链在前，作者介绍放最末尾，缩略简介单独取正文。

import {
  AUTHOR_ALLIANCE_URL,
  AUTHOR_LIBRARY_URL,
  AUTHOR_LINE_1,
  AUTHOR_LINE_2_BEFORE_PRACTICE,
  AUTHOR_LINE_2_EMOJI,
  AUTHOR_LINE_2_TAIL,
  AUTHOR_LINE_3_EMOJI,
  AUTHOR_PRACTICE_URL,
  AUTHOR_SITE_URL,
} from '../site/authorIntroMarkdown.js'
import { FIRST_PUBLISH_SHORT_LINK_PREFIX, formatFirstPublishShortLinkLine, parseFirstPublishShortUrl } from './markdownPrep.js'
import { plainFromHtml, normalizeXhsArticleHtml } from './xhsLongArticlePrep.js'

/** 正文没有图时的 banner：站点分享卡。 */
export const X_ARTICLE_FALLBACK_COVER_URL = `${AUTHOR_SITE_URL}/og.png`

const link = (href, label) => `<a href="${href}">${label}</a>`

/** 作者介绍三段（独立 `<p>`，不用 blockquote：Draft.js 不渲染引用块，会和正文粘成一段）。 */
export const X_ARTICLE_AUTHOR_INTRO_HTML = [
  `<p>${AUTHOR_LINE_1}</p>`,
  `<p>${AUTHOR_LINE_2_EMOJI} 持续出版多部${link(AUTHOR_LIBRARY_URL, '技术作品')}${AUTHOR_LINE_2_BEFORE_PRACTICE}${link(AUTHOR_PRACTICE_URL, '工程实践')}${AUTHOR_LINE_2_TAIL}</p>`,
  `<p>${AUTHOR_LINE_3_EMOJI} 更多请关注个人${link(AUTHOR_SITE_URL, '网络日志')}；推广合作在${link(AUTHOR_ALLIANCE_URL, '博主联盟')}。</p>`,
].join('')

function stripTags(html) {
  return String(html || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
}

function cellsOf(rowHtml, tag) {
  return [...rowHtml.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'gi'))].map((m) => m[1].trim())
}

/** 表格改列表：每行一条，首列加粗，其余写成「列名：值」用「；」分隔。 */
export function tableToList(tableHtml) {
  const rows = [...String(tableHtml).matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) => m[1])
  if (!rows.length) return ''
  const head = cellsOf(rows[0], 'th')
  const headers = head.length ? head.map(stripTags) : []
  const body = head.length ? rows.slice(1) : rows
  const items = body
    .map((row) => cellsOf(row, 'td'))
    .filter((cells) => cells.length)
    .map((cells) => {
      const [first, ...rest] = cells
      const tail = rest
        .map((cell, i) => (headers[i + 1] ? `${headers[i + 1]}：${cell}` : cell))
        .join('；')
      return `<li><strong>${stripTags(first)}</strong>${tail ? `：${tail}` : ''}</li>`
    })
  return items.length ? `<ul>${items.join('')}</ul>` : ''
}

/**
 * 站内正文 HTML → X Article 粘贴 HTML。
 * 返回 `{ html, images }`：图片换成 `[[IMGn]]` 占位段落，images[n-1] 是对应原图。
 */
export function toXArticleBodyHtml(articleHtml) {
  const images = []
  let html = String(articleHtml || '')
  html = html.replace(/<div class="table-scroll">\s*(<table[\s\S]*?<\/table>)\s*<\/div>/gi, '$1')
  html = html.replace(/<table[\s\S]*?<\/table>/gi, (table) => tableToList(table))
  html = html.replace(/<p>\s*(<figure[\s\S]*?<\/figure>)\s*<\/p>/gi, '$1')
  html = html.replace(/<figure\b[^>]*>([\s\S]*?)<\/figure>|<img\b[^>]*>/gi, (match) => {
    const img = match.match(/<img\b[^>]*>/i)?.[0] || ''
    const src = img.match(/\bsrc="([^"]+)"/i)?.[1]
    if (!src) return ''
    const alt = img.match(/\balt="([^"]*)"/i)?.[1] || ''
    const caption = stripTags(match.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i)?.[1] || '') || alt
    images.push({ src, caption })
    return `\u0000${images.length}\u0000`
  })
  // 段内图片拆成独立占位段落，避免 <p> 嵌套；段外图片直接成段。
  const placeholder = (n) => `<p>[[IMG${n}]]</p>`
  html = html.replace(/<p>([\s\S]*?)<\/p>/gi, (match, inner) => {
    if (!inner.includes('\u0000')) return match
    return inner
      .split(/\u0000(\d+)\u0000/)
      .map((part, i) => (i % 2 ? placeholder(part) : part.trim() ? `<p>${part.trim()}</p>` : ''))
      .join('')
  })
  html = html.replace(/\u0000(\d+)\u0000/g, (_, n) => placeholder(n))
  html = normalizeXhsArticleHtml(html)
    .replace(/\s(?:id|class|target|rel|loading|decoding|role|tabindex|data-[\w-]+)="[^"]*"/gi, '')
    .replace(/<hr\s*\/?>/gi, '<hr>')
  return { html: html.trim(), images }
}

/** X 卡片缩略简介：只取正文首段，不含作者介绍、短链或首发短链。 */
export function bodyCardSummaryFromHtml(bodyHtml, { max = 280 } = {}) {
  const paragraphs = [...String(bodyHtml).matchAll(/<p>([\s\S]*?)<\/p>/gi)].map((match) => stripTags(match[1]))
  const first = paragraphs.find((part) => part && !/^(?:文章首发在：)?https?:\/\//i.test(part) && !/^✨\s*涂阿燃/.test(part))
  return first ? first.slice(0, max) : ''
}

/**
 * X 领取包：正文 → 单独一行首发短链（若有）→ 分隔线 → 文末作者介绍三段；`cardSummary` 供缩略简介字段，取正文首段。
 * `bodyHtml` 应已去掉文首作者 blockquote 与重复标题（即 richArticleBodyPaste.html）。
 */
export function buildXArticlePaste({ bodyHtml, subtitle = '', firstPublishShortUrl = '' }) {
  const { html: body, images } = toXArticleBodyHtml(bodyHtml)
  const shortLine = formatFirstPublishShortLinkLine(firstPublishShortUrl)
  const shortUrl = parseFirstPublishShortUrl(shortLine)
  const shortHtml = shortLine && shortUrl ? `<p>${FIRST_PUBLISH_SHORT_LINK_PREFIX}${link(shortUrl, shortUrl)}</p>` : ''
  const html = `${body}${shortHtml}<hr>${X_ARTICLE_AUTHOR_INTRO_HTML}`
  const cardSummary = bodyCardSummaryFromHtml(body)
  return {
    html,
    text: plainFromHtml(html.replace(/<\/(?:li|ul|h2)>/gi, '$&\n').replace(/<hr>/gi, '\n\n---\n\n')),
    images,
    coverImageUrl: images[0]?.src || X_ARTICLE_FALLBACK_COVER_URL,
    subtitle,
    cardSummary,
    authorIntroAtEnd: true,
  }
}
