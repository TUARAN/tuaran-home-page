// 短文分发：按平台字数上限裁剪正文，可选文末原文链。

import { SITE_ORIGIN } from './harness.js'

const DEFAULT_LIMITS = {
  twitter: 280,
  juejin: 2000,
  zhihu: 2000,
  weibo: 2000,
  toutiao: 500,
  xiaohongshu: 1000,
}

function cleanBody(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function truncateBody(text, max) {
  const body = cleanBody(text)
  if (!max || body.length <= max) return body
  if (max < 8) return body.slice(0, max)
  return `${body.slice(0, max - 1)}…`
}

function appendLinkLine(body, url, { enabled = true, max } = {}) {
  if (!enabled || !url) return truncateBody(body, max)
  const line = `\n\n原文：${url}`
  const budget = Math.max(0, max - line.length)
  const core = budget ? truncateBody(body, budget) : ''
  const combined = core ? `${core}${line}` : truncateBody(line.trim(), max)
  return combined.length <= max ? combined : truncateBody(combined, max)
}

export function buildShortVariant(body, platformId, { url = '', appendSourceLink = true, limits = DEFAULT_LIMITS } = {}) {
  const max = limits[platformId] || 2000
  const core = truncateBody(body, max)
  const text = appendLinkLine(core, url, { enabled: appendSourceLink, max })
  return { text, chars: text.length, max }
}

export function buildShortDistributionPrep({
  bodyText,
  platformIds,
  url = '',
  appendSourceLink = true,
  limits = DEFAULT_LIMITS,
} = {}) {
  const body = cleanBody(bodyText)
  const variants = {}
  for (const platformId of platformIds) {
    variants[platformId] = buildShortVariant(body, platformId, { url, appendSourceLink, limits })
  }
  return { variants, bodyLength: body.length }
}

export function opinionPostToShortDraft(post, origin = SITE_ORIGIN) {
  const body = String(post?.viewpoint || post?.text || '').trim()
  if (!body) return null
  const id = String(post?.id || '').trim()
  if (!id) return null
  const site = String(origin).replace(/\/+$/, '')
  const url = /^https?:\/\//.test(post?.url || '') ? post.url : `${site}/public-opinion`
  const title = body.replace(/\s+/g, ' ').slice(0, 80)
  return {
    contentKey: `opinion:${id}`,
    title,
    url,
    summary: body.slice(0, 200),
    tags: [],
    bodyText: body,
    media: [],
  }
}

export function rssPickToShortDraft(pick, origin = SITE_ORIGIN) {
  const id = String(pick?.id || '').trim()
  if (!id) return null
  const title = String(pick?.title || '').trim()
  const summary = String(pick?.summary || '').trim()
  const link = String(pick?.link || '').trim()
  const body = summary || title
  if (!body) return null
  const site = String(origin).replace(/\/+$/, '')
  return {
    contentKey: `rss:${id}`,
    title: title || id,
    url: /^https?:\/\//.test(link) ? link : `${site}/resources/rss`,
    summary: body.slice(0, 200),
    tags: [],
    bodyText: body,
    media: [],
  }
}

export function feedItemToShortDraft(item, origin = SITE_ORIGIN) {
  const id = String(item?.id || '').trim()
  if (!id) return null
  const href = `${String(origin).replace(/\/+$/, '')}/feed/${id}`
  const tags = Array.isArray(item?.tags) ? item.tags : []
  let body = ''
  const title = String(item?.title || '').trim()
  const summary = String(item?.summary || '').trim()
  if (item?.type === 'quote') {
    body = String(item?.quote || summary || title).trim()
  } else if (summary) {
    body = summary
  } else if (title) {
    body = title
  }
  const media = []
  if (item?.src && (item.type === 'image' || item.type === 'video')) {
    const src = /^https?:\/\//.test(item.src) ? item.src : `${origin.replace(/\/+$/, '')}${item.src.startsWith('/') ? item.src : `/${item.src}`}`
    media.push({ kind: item.type, url: src, alt: title })
  }
  if (item?.image) {
    const src = /^https?:\/\//.test(item.image) ? item.image : `${origin.replace(/\/+$/, '')}${item.image.startsWith('/') ? item.image : `/${item.image}`}`
    media.push({ kind: 'image', url: src, alt: title })
  }
  return {
    contentKey: `feed:${id}`,
    title: title || id,
    url: href,
    summary: truncateBody(body, 600),
    tags,
    bodyText: body,
    media,
  }
}