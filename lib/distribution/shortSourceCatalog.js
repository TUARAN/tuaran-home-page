// 观点帖建任务可选来源：灵感流、首页舆情、RSS 精选（与首页口径一致）。

import { FEED_ITEMS } from '../../app/(site)/feed/data.js'
import {
  interleaveRssPicks,
  normalizeAiHotItems,
  normalizeRuanYifengEntries,
  normalizeV2exEntries,
} from '../home/homeRssPicks.mjs'
import { selectHomeOpinionPosts } from '../home/homeOpinionSignals.js'
import { OPINION_POSTS } from '../publicOpinion/publicOpinionData.js'
import { feedItemToShortDraft, opinionPostToShortDraft, rssPickToShortDraft } from './shortPrep.js'
import { SITE_ORIGIN } from './harness.js'

const AI_HOT_URL = 'https://aihot.news/api/v1/items?mode=selected&window=7d&limit=20'
const RSS_FETCH_TIMEOUT_MS = 12_000

function formatOpinionTime(value) {
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(value))
  } catch {
    return ''
  }
}

export function listFeedShortSourceOptions(origin = SITE_ORIGIN) {
  return FEED_ITEMS.map((item) => {
    const draft = feedItemToShortDraft(item, origin)
    if (!draft?.bodyText) return null
    return {
      id: item.id,
      kind: 'feed',
      title: draft.title,
      subtitle: `${item.type} · ${item.date || ''}`.trim(),
      bodyLength: draft.bodyText.length,
      draft,
    }
  }).filter(Boolean)
}

export async function listOpinionShortSourceOptions(db, { limit = 24, origin = SITE_ORIGIN } = {}) {
  let posts = []
  if (db) {
    try {
      const { results } = await db
        .prepare(
          `SELECT id, topic_id, platform, published_at, text, viewpoint, url
           FROM public_opinion_posts ORDER BY published_at DESC LIMIT 160`,
        )
        .all()
      posts = (results || []).map((row) => ({
        id: row.id,
        topicId: row.topic_id,
        platform: row.platform,
        publishedAt: row.published_at,
        time: formatOpinionTime(row.published_at),
        text: row.text,
        viewpoint: row.viewpoint,
        url: row.url,
      }))
    } catch {
      posts = []
    }
  }
  if (!posts.length) posts = OPINION_POSTS
  const picks = selectHomeOpinionPosts(posts, limit)
  return picks
    .map((post) => {
      const draft = opinionPostToShortDraft(post, origin)
      if (!draft?.bodyText) return null
      return {
        id: String(post.id),
        kind: 'opinion',
        title: draft.title,
        subtitle: [post.platform, post.time].filter(Boolean).join(' · '),
        bodyLength: draft.bodyText.length,
        draft,
      }
    })
    .filter(Boolean)
}

const RSS_PICK_SUBTITLES = {
  'ai-hot': 'AI HOT',
  ruanyifeng: '阮一峰周刊',
  v2ex: 'V2EX',
}

async function fetchRuanYifengEntries(origin) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), RSS_FETCH_TIMEOUT_MS)
  try {
    const base = String(origin || SITE_ORIGIN).replace(/\/+$/, '')
    const response = await fetch(`${base}/api/rss-fetch?id=ruanyifeng`, { signal: controller.signal })
    if (!response.ok) return []
    const data = await response.json()
    return normalizeRuanYifengEntries(data.entries || [])
  } catch {
    return []
  } finally {
    clearTimeout(timer)
  }
}

async function fetchV2exEntries(origin) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), RSS_FETCH_TIMEOUT_MS)
  try {
    const base = String(origin || SITE_ORIGIN).replace(/\/+$/, '')
    const response = await fetch(`${base}/api/rss-fetch?id=v2ex`, { signal: controller.signal })
    if (!response.ok) return []
    const data = await response.json()
    return normalizeV2exEntries(data.entries || [])
  } catch {
    return []
  } finally {
    clearTimeout(timer)
  }
}

async function fetchAiHotEntries() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), RSS_FETCH_TIMEOUT_MS)
  try {
    const response = await fetch(AI_HOT_URL, { signal: controller.signal })
    if (!response.ok) return []
    const data = await response.json()
    return normalizeAiHotItems(data.items || [])
  } catch {
    return []
  } finally {
    clearTimeout(timer)
  }
}

export async function listRssShortSourceOptions({ limit = 20, origin = SITE_ORIGIN } = {}) {
  const [aiHot, ruanyifeng, v2ex] = await Promise.all([
    fetchAiHotEntries(),
    fetchRuanYifengEntries(origin),
    fetchV2exEntries(origin),
  ])
  const picks = interleaveRssPicks(aiHot, ruanyifeng, v2ex, limit)
  return picks
    .map((pick) => {
      const draft = rssPickToShortDraft(pick, origin)
      if (!draft?.bodyText) return null
      return {
        id: pick.id,
        kind: 'rss',
        title: draft.title,
        subtitle: RSS_PICK_SUBTITLES[pick.source] || pick.source,
        bodyLength: draft.bodyText.length,
        draft,
      }
    })
    .filter(Boolean)
}

export async function buildShortSourceCatalog(db, { origin = SITE_ORIGIN } = {}) {
  const [opinion, rss] = await Promise.all([
    listOpinionShortSourceOptions(db, { origin }),
    listRssShortSourceOptions({ origin }),
  ])
  return {
    feed: listFeedShortSourceOptions(origin),
    opinion,
    rss,
  }
}