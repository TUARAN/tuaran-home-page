// 分发前 Markdown 整理：去重标题、边界说明挪文末、列出外链图，供任务存储与智能体核对。

import { COLLAPSIBLE_NOTE_LABEL_RE } from '../research/markdown.js'
import { AUTHOR_INTRO_MARKDOWN, stripLeadingLineEmoji } from '../site/authorIntroMarkdown.js'
import { SITE_ORIGIN } from './harness.js'

const SOURCES_HEADING_RE = /^##\s+(?:信息来源|来源)/
const DISTRIBUTION_SOURCE_SECTION_RE = /^##\s+(?:信息来源[^\n]*|来源[^\n]*)$/m
const FIRST_PUBLISH_SHORT_LINK_RE = /https?:\/\/(?:www\.)?2aran\.com\/s\/[A-Za-z0-9_-]+\/?/gi
const SITE_ORIGIN_HOST_RE = /^https?:\/\/(?:www\.)?2aran\.com(?:\/|$)/i
const SOURCE_BULLET_LABEL_RE =
  /^(?:原创|首发|一手来源|转译原文|转载原文|原文出处|参考原文|参考来源|原文链接|原文|出处|参考|来源)[：:]\s*/u
const OFF_SITE_ORIGINAL_DISCLAIMER_RE = /[。．,，、\s]*非站内原创[。．]?/gu

function resetShortLinkRegex() {
  FIRST_PUBLISH_SHORT_LINK_RE.lastIndex = 0
}

function containsFirstPublishShortLink(text) {
  resetShortLinkRegex()
  return FIRST_PUBLISH_SHORT_LINK_RE.test(String(text || ''))
}

function externalHttpUrls(text) {
  const urls = String(text || '').match(/https?:\/\/[^\s)<>\]]+/gi) || []
  return urls.filter((url) => {
    if (SITE_ORIGIN_HOST_RE.test(url) && /\/s\/[A-Za-z0-9_-]+/i.test(url)) return false
    if (SITE_ORIGIN_HOST_RE.test(url)) return false
    return true
  })
}

function stripBulletPrefix(line) {
  const match = String(line || '').trim().match(/^[-*+]\s+(.+)$/)
  return match ? match[1].trim() : ''
}

function stripSourceBulletLabel(body) {
  return String(body || '')
    .replace(SOURCE_BULLET_LABEL_RE, '')
    .trim()
}

function isOriginalOrShortLinkBullet(body) {
  const raw = String(body || '').trim()
  if (/^原创[：:]/u.test(raw)) return true
  if (/^2aran\.com\/s\/[A-Za-z0-9_-]+/i.test(stripSourceBulletLabel(raw))) return true
  if (containsFirstPublishShortLink(raw)) {
    const withoutShort = raw.replace(FIRST_PUBLISH_SHORT_LINK_RE, '').replace(SOURCE_BULLET_LABEL_RE, '').trim()
    resetShortLinkRegex()
    if (!withoutShort || /^[（(]?首发|短链[)）]?$/u.test(withoutShort)) return true
    if (!externalHttpUrls(withoutShort).length) return true
  }
  return false
}

function sanitizeDistributionExternalSourceLine(body) {
  let line = stripSourceBulletLabel(body)
  line = line.replace(OFF_SITE_ORIGINAL_DISCLAIMER_RE, '').trim()
  line = line.replace(/转译/gu, '').trim()
  line = line.replace(/^来源[：:]\s*/u, '').trim()
  return line
}

function extractExternalSourceBullet(body) {
  const labeled = stripSourceBulletLabel(body)
  if (!labeled || isOriginalOrShortLinkBullet(body)) return ''
  if (externalHttpUrls(labeled).length) return labeled
  if (/[a-z0-9][a-z0-9-]*\.[a-z]{2,}\//i.test(labeled)) return labeled
  if (SOURCE_BULLET_LABEL_RE.test(String(body || '').trim())) return labeled
  if (/[`\[\]]/.test(labeled) && /(\d{4}-\d{2}-\d{2}|\d{4}\s*年)/.test(labeled)) return labeled
  return ''
}

function splitDistributionSourceSection(markdown) {
  const text = String(markdown || '').trim()
  const match = text.match(DISTRIBUTION_SOURCE_SECTION_RE)
  if (!match || match.index == null) return { before: text, after: '' }
  const before = text.slice(0, match.index).trimEnd()
  const tail = text.slice(match.index + match[0].length).replace(/^\s+/, '')
  const nextHeading = tail.search(/^##\s+/m)
  const sectionBody = nextHeading < 0 ? tail : tail.slice(0, nextHeading)
  const after = nextHeading < 0 ? '' : tail.slice(nextHeading).trimStart()
  return { before, sectionBody, after }
}

/** 分发文末节标题统一为「## 来源」，不改动站内已公开正文。 */
export function normalizeDistributionSourcesHeading(markdown) {
  return String(markdown || '').replace(/^##\s+信息来源[^\n]*$/gim, '## 来源')
}

/**
 * 文末「来源」只保留外部原文出处一行；去掉「原创」「转译原文」标签、节内重复的「来源：」与「非站内原创」、重复首发短链。
 * 无外部出处时删除整节。
 */
export function normalizeDistributionSourcesSection(markdown) {
  const text = normalizeDistributionSourcesHeading(markdown)
  const { before, sectionBody, after } = splitDistributionSourceSection(text)
  if (!sectionBody && text === before) return text

  let externalLine = ''
  for (const line of sectionBody.split(/\r?\n/)) {
    const bullet = stripBulletPrefix(line)
    if (!bullet) continue
    const candidate = extractExternalSourceBullet(bullet)
    if (!candidate) continue
    externalLine = sanitizeDistributionExternalSourceLine(candidate)
    if (!externalLine) continue
    break
  }

  if (!externalLine) {
    return [before, after].filter(Boolean).join('\n\n').trim()
  }

  const section = `## 来源\n\n- ${externalLine}`
  return [before, section, after].filter(Boolean).join('\n\n').trim()
}


export const FIRST_PUBLISH_SHORT_LINK_PREFIX = '文章首发在：'

export function parseFirstPublishShortUrl(line) {
  const text = String(line || '').trim()
  if (!text) return ''
  const match = text.match(/https?:\/\/(?:www\.)?2aran\.com\/s\/[A-Za-z0-9_-]+\/?/i)
  return match ? match[0].replace(/\/+$/, '') : ''
}

function isFirstPublishShortLinkLine(line) {
  return Boolean(parseFirstPublishShortUrl(line))
}

/** 去掉文首（第一个 ## 之前）的首发短链行，返回提取到的 URL。 */
export function stripHeadFirstPublishShortLink(markdown) {
  const text = String(markdown || '').trim()
  const firstHeading = text.search(/^##\s+/m)
  const head = firstHeading < 0 ? text : text.slice(0, firstHeading)
  const rest = firstHeading < 0 ? '' : text.slice(firstHeading)
  const lines = head.split(/\r?\n/)
  let shortUrl = ''
  const kept = []
  for (const line of lines) {
    const url = parseFirstPublishShortUrl(line)
    if (url && !shortUrl) {
      shortUrl = url
      continue
    }
    kept.push(line)
  }
  const headOut = kept.join('\n').replace(/(\n){3,}/g, '\n\n').trim()
  const out = rest ? (headOut ? `${headOut}\n\n${rest.trimStart()}` : rest.trimStart()) : headOut
  return { markdown: out.trim(), shortUrl }
}

export function formatFirstPublishShortLinkLine(url) {
  const parsed = parseFirstPublishShortUrl(url)
  return parsed ? `${FIRST_PUBLISH_SHORT_LINK_PREFIX}${parsed}` : ''
}

export function extractFirstPublishShortLinkFromMarkdown(markdown) {
  const text = String(markdown || '').trim()
  const firstHeading = text.search(/^##\s+/m)
  const head = firstHeading < 0 ? text : text.slice(0, firstHeading)
  for (const line of head.split(/\r?\n/)) {
    if (/^>/.test(line)) continue
    const url = parseFirstPublishShortUrl(line)
    if (url) return url
  }
  return ''
}

function isTranslationOpenerParagraph(para) {
  const t = String(para || '').trim()
  if (!t || /^#/.test(t) || /^>/.test(t)) return false
  const compact = t.replace(/\s+/g, '')
  if (/(写了|发表了|发布了)/.test(compact) && /(\d{4}\s*年|\d{1,2}\s*月\s*\d{1,2}\s*日)/.test(t)) return true
  if (/原文作者/.test(compact) && /(说了|写道|表示|写到)/.test(compact)) return true
  return false
}

function stripLeadingTranslationOpeners(chunk) {
  const paras = String(chunk || '').trim().split(/\n\n+/)
  let skip = 0
  while (skip < paras.length && isTranslationOpenerParagraph(paras[skip])) skip += 1
  if (!skip) return String(chunk || '').trim()
  return paras.slice(skip).join('\n\n').trim()
}

export function stripDistributionTranslationOpener(markdown) {
  const text = String(markdown || '').trim()
  const firstHeading = text.search(/^##\s+/m)
  if (firstHeading < 0) return stripLeadingTranslationOpeners(text)
  const head = stripLeadingTranslationOpeners(text.slice(0, firstHeading))
  const rest = text.slice(firstHeading).trimStart()
  return head ? `${head}\n\n${rest}`.trim() : rest
}

function cleanCompareText(value) {
  return String(value || '')
    .replace(/\s+/g, '')
    .replace(/[：:·•·\-—–|｜]/g, '')
    .toLowerCase()
}

function titlesMatch(heading, title) {
  const a = cleanCompareText(heading)
  const b = cleanCompareText(title)
  if (!a || !b) return false
  return a === b || a.startsWith(b) || b.startsWith(a)
}

/** 平台编辑器已有标题框时，去掉正文开头与 title 相同的首条 H1。 */
export function stripDuplicateTitleHeading(markdown, title) {
  const body = String(markdown || '').trimStart()
  const normalizedTitle = String(title || '').trim()
  if (!body || !normalizedTitle) return body
  const match = body.match(/^(#{1,2})\s+(.+?)(?:\n|$)/)
  if (!match) return body
  if (!titlesMatch(match[2], normalizedTitle)) return body
  return body.slice(match[0].length).trimStart()
}

const IMAGE_MARKDOWN = /!\[([^\]]*)]\(([^)\s]+)(?:\s+"[^"]*")?\)/g

export function listMarkdownImageUrls(markdown, siteOrigin = SITE_ORIGIN) {
  const origin = String(siteOrigin || SITE_ORIGIN).replace(/\/+$/, '')
  const urls = []
  for (const match of String(markdown || '').matchAll(IMAGE_MARKDOWN)) {
    const url = String(match[2] || '').trim()
    if (url) urls.push(url)
  }
  return [...new Set(urls)].map((url) => {
    try {
      const parsed = new URL(url, origin)
      const onSite = parsed.origin === new URL(origin).origin
      return { url: parsed.href, onSite }
    } catch {
      return { url, onSite: false }
    }
  })
}

export function containsInlineSvgOrHtmlFigure(markdown) {
  return /<figure[\s>]|<svg[\s>]/i.test(String(markdown || ''))
}

function blockquoteFirstPlainLine(block) {
  for (const line of String(block || '').split(/\r?\n/)) {
    const text = line.replace(/^>\s?/, '').trim()
    if (text) return text
  }
  return ''
}

function isBoundaryNoteBlockquote(block) {
  return COLLAPSIBLE_NOTE_LABEL_RE.test(blockquoteFirstPlainLine(block))
}

/** 文首顺序：作者介绍 → 单独一行首发短链 → 其余前言/正文。短链误放在介绍前时自动挪到介绍后。 */
export function ensureDistributionHeaderOrder(markdown, { firstPublishShortUrl = '' } = {}) {
  const text = String(markdown || '').trim()
  const firstHeading = text.search(/^##\s+/m)
  const head = firstHeading < 0 ? text : text.slice(0, firstHeading)
  const rest = firstHeading < 0 ? '' : text.slice(firstHeading).trimStart()

  const lines = head.split(/\r?\n/)
  const introLines = []
  const middleLines = []
  let shortUrl = formatFirstPublishShortLinkLine(firstPublishShortUrl)

  for (const line of lines) {
    if (isAuthorIntroLine(line) || (/^>\s*$/.test(line) && introLines.length && introLines[introLines.length - 1].startsWith('>'))) {
      introLines.push(line)
      continue
    }
    const url = parseFirstPublishShortUrl(line)
    if (url) {
      if (!shortUrl) shortUrl = formatFirstPublishShortLinkLine(url)
      continue
    }
    if (/^>\s*$/.test(line) && introLines.length) {
      introLines.push(line)
      continue
    }
    middleLines.push(line)
  }

  const intro = introLines.join('\n').replace(/(\n){3,}/g, '\n\n').trimEnd()
  const middle = middleLines.join('\n').replace(/(\n){3,}/g, '\n\n').trim()
  const headParts = [intro, shortUrl, middle].filter(Boolean)
  const headOut = headParts.join('\n\n').trimEnd()
  if (!rest) return headOut
  return `${headOut}\n\n${rest}`.trim()
}

/** 领取或入库前再次整理文首顺序，并刷新旧任务里的作者介绍与首发短链写法。 */
export function finalizeDistributionMarkdown(markdown, options = {}) {
  const text = unifyIntroBlockquoteLines(String(markdown || '').trim())
  const withoutIntro = stripHeadAuthorIntro(text)
  const refreshed = withoutIntro ? `${AUTHOR_INTRO_MARKDOWN}\n\n${withoutIntro}` : AUTHOR_INTRO_MARKDOWN
  return ensureDistributionHeaderOrder(refreshed, options)
}

/** 文首（第一个 ## 之前）的边界说明引用块挪到文末，优先贴在「## 来源」前。与站内 research 渲染口径一致。 */
export function relocateBoundaryNotesToEnd(markdown) {
  const text = String(markdown || '').trim()
  if (!text) return text

  const firstHeading = text.search(/^##\s+/m)
  const intro = firstHeading < 0 ? text : text.slice(0, firstHeading)
  const rest = firstHeading < 0 ? '' : text.slice(firstHeading).trimStart()
  if (!intro.trim()) return text

  const lines = intro.split(/\r?\n/)
  const kept = []
  const boundaryBlocks = []
  let i = 0

  while (i < lines.length) {
    while (i < lines.length && !lines[i].trim()) {
      kept.push(lines[i])
      i += 1
    }
    if (i >= lines.length) break
    if (!lines[i].startsWith('>')) {
      kept.push(...lines.slice(i))
      break
    }
    const start = i
    while (i < lines.length && lines[i].startsWith('>')) {
      i += 1
    }
    const block = lines.slice(start, i).join('\n').replace(/\s+$/, '')
    if (isBoundaryNoteBlockquote(block)) boundaryBlocks.push(block)
    else kept.push(block)
  }

  if (!boundaryBlocks.length) return text

  const introOut = kept
    .join('\n')
    .replace(/(\n){3,}/g, '\n\n')
    .trimEnd()
  const notes = boundaryBlocks.join('\n\n')
  let body = rest
  if (!body) body = ''
  else body = body.trimStart()

  const sourcesIdx = body.search(/^##\s+(?:信息来源|来源)/m)
  if (sourcesIdx >= 0) {
    body = `${body.slice(0, sourcesIdx).trimEnd()}\n\n${notes}\n\n${body.slice(sourcesIdx).trimStart()}`
  } else if (body) {
    body = `${body.trimEnd()}\n\n${notes}`
  } else {
    body = notes
  }

  return introOut ? `${introOut}\n\n${body}`.trim() : body.trim()
}

/** 文首连续 `>` 行之间去掉空行，使多行作者介绍呈现为单块引用。 */
export function unifyIntroBlockquoteLines(markdown) {
  const text = String(markdown || '').trim()
  if (!text) return text

  const firstHeading = text.search(/^##\s+/m)
  const intro = firstHeading < 0 ? text : text.slice(0, firstHeading)
  const rest = firstHeading < 0 ? '' : text.slice(firstHeading)
  if (!/^>/m.test(intro)) return text

  const lines = intro.split(/\r?\n/)
  const out = []
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    if (!line.trim()) {
      const prev = out[out.length - 1]
      let nextIdx = i + 1
      while (nextIdx < lines.length && !lines[nextIdx].trim()) nextIdx += 1
      const next = lines[nextIdx]
      if (prev?.startsWith('>') && next?.startsWith('>')) continue
    }
    out.push(line)
  }

  const introOut = out.join('\n').replace(/(\n){3,}/g, '\n\n').trimEnd()
  if (!rest) return introOut
  return `${introOut}\n\n${rest.trimStart()}`.trim()
}

// 作者介绍三行的开头（去掉 `>` 与 Markdown 链接后比较）。
const AUTHOR_INTRO_LINE_PREFIXES = ['涂阿燃 ·', '涂阿燃·', '持续出版多部', '更多请关注个人']

function plainQuoteLine(line) {
  const stripped = String(line || '')
    .replace(/^>\s?/, '')
    .replace(/\[([^\]]*)]\([^)]*\)/g, '$1')
  return stripLeadingLineEmoji(stripped).trim()
}

function isAuthorIntroLine(line) {
  if (!/^>/.test(line)) return false
  const text = plainQuoteLine(line)
  return AUTHOR_INTRO_LINE_PREFIXES.some((prefix) => text.startsWith(prefix))
}

/** 去掉文首（第一个 ## 之前）所有作者介绍行与空引用行，重复粘进来的多份介绍一并清掉。 */
export function stripHeadAuthorIntro(markdown) {
  const text = String(markdown || '').trim()
  const firstHeading = text.search(/^##\s+/m)
  const head = firstHeading < 0 ? text : text.slice(0, firstHeading)
  const rest = firstHeading < 0 ? '' : text.slice(firstHeading)
  const lines = head.split(/\r?\n/)
  const kept = lines.filter((line) => !isAuthorIntroLine(line) && !/^>\s*$/.test(line))
  const headOut = kept.join('\n').replace(/(\n){3,}/g, '\n\n').trim()
  const out = rest ? (headOut ? `${headOut}\n\n${rest.trimStart()}` : rest.trimStart()) : headOut
  return out.trim()
}

/**
 * 建任务入库前整理 Markdown：
 * 1. 去掉文首已有的作者介绍（含重复的多份），
 * 2. 去掉与 title 相同的首条标题，
 * 3. 在文首补一份标准作者介绍（单块三行），
 * 4. 边界说明挪文末，「来源」节只留外部原文出处，
 * 5. 文首连续引用合成一块。
 * 相对图片链接由 absolutizeMarkdownUrls 处理。
 */
/**
 * 建任务入库前整理 Markdown：
 * 1. 去掉文首已有的作者介绍与错位首发短链，
 * 2. 去掉转译开场、重复标题，文末「来源」只留外部原文出处（#774/#775），
 * 3. 文首：作者介绍 → 单独一行首发短链 → 正文，
 * 4. 边界说明挪文末，文首连续引用合成一块。
 */
export function prepareDistributionMarkdown(markdown, { title, firstPublishShortUrl = '' } = {}) {
  let working = stripHeadAuthorIntro(markdown)
  const strippedShort = stripHeadFirstPublishShortLink(working)
  working = strippedShort.markdown
  const shortUrl = formatFirstPublishShortLinkLine(firstPublishShortUrl || strippedShort.shortUrl)
  working = stripDistributionTranslationOpener(working)
  working = stripDuplicateTitleHeading(working, title)
  working = normalizeDistributionSourcesSection(working)
  const body = working.trim()
  const withIntro = body ? `${AUTHOR_INTRO_MARKDOWN}\n\n${body}` : AUTHOR_INTRO_MARKDOWN
  const ordered = ensureDistributionHeaderOrder(withIntro, { firstPublishShortUrl: shortUrl })
  const stepped = relocateBoundaryNotesToEnd(ordered)
  return unifyIntroBlockquoteLines(stepped)
}

