import { XMLParser } from 'fast-xml-parser'

import { callDeepSeekJson } from '../ai/deepseek.js'
import { OPINION_TOPICS, getSentimentBucket } from './publicOpinionData.js'
import { classifyOpinionTopic } from './topicClassification.js'
import {
  buildLocalizationMessages,
  localizePublicOpinionPosts,
} from './localization.js'
import {
  HOT_BOARDS,
  fetchHotBoardItems,
  hotItemKey,
  normalizeHotHeat,
} from './hotBoards.js'

const HN_ENDPOINT = 'https://hn.algolia.com/api/v1/search_by_date'
const DEFAULT_AIHOT_ENDPOINT = 'https://aihot.news/api/v1/items?mode=selected&window=24h&limit=100'
const NEWS_FEEDS = [
  { name: 'InfoQ', url: 'https://feed.infoq.com/' },
  { name: 'VentureBeat AI', url: 'https://venturebeat.com/category/ai/feed/' },
  { name: 'TechCrunch AI', url: 'https://techcrunch.com/category/artificial-intelligence/feed/' },
]
const RETENTION_SECONDS = 14 * 24 * 60 * 60
const FETCH_TIMEOUT_MS = 18_000

const POSITIVE_WORDS = [
  'advance',
  'breakthrough',
  'faster',
  'gain',
  'growth',
  'improve',
  'launch',
  'open source',
  'record',
  'success',
  '支持',
  '增长',
  '提升',
  '发布',
  '开源',
  '突破',
]

const NEGATIVE_WORDS = [
  'attack',
  'ban',
  'breach',
  'concern',
  'crash',
  'fail',
  'lawsuit',
  'risk',
  'scam',
  'vulnerability',
  '下跌',
  '争议',
  '失败',
  '担忧',
  '漏洞',
  '风险',
]

function stableId(value) {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return `po_${(hash >>> 0).toString(16).padStart(8, '0')}`
}

function cleanText(value, maxLength = 500) {
  return String(value || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
}

function scoreSentiment(text) {
  const normalized = text.toLowerCase()
  const positive = POSITIVE_WORDS.reduce(
    (count, word) => count + (normalized.includes(word.toLowerCase()) ? 1 : 0),
    0,
  )
  const negative = NEGATIVE_WORDS.reduce(
    (count, word) => count + (normalized.includes(word.toLowerCase()) ? 1 : 0),
    0,
  )
  if (!positive && !negative) return 0
  return Math.max(-1, Math.min(1, (positive - negative) / Math.max(positive + negative, 2)))
}

function stanceFromSentiment(sentiment) {
  if (sentiment >= 0.25) return 'support'
  if (sentiment <= -0.45) return 'oppose'
  if (sentiment < -0.1) return 'question'
  return 'neutral'
}

async function fetchResponse(url) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      headers: {
        accept: 'application/json, application/rss+xml, application/xml, text/xml, */*',
        'user-agent': '2aran-public-opinion-collector/1.0',
      },
      signal: controller.signal,
    })
    if (!response.ok) {
      throw new Error(`${new URL(url).hostname} returned ${response.status}`)
    }
    return response
  } finally {
    clearTimeout(timeout)
  }
}

async function fetchJson(url) {
  return (await fetchResponse(url)).json()
}

async function fetchText(url) {
  return (await fetchResponse(url)).text()
}

function findTopicForText(text) {
  const topicId = classifyOpinionTopic(text)
  return OPINION_TOPICS.find((topic) => topic.id === topicId)
}

async function fetchNewsFeed(feed) {
  const xml = await fetchText(feed.url)
  const parser = new XMLParser({
    ignoreAttributes: false,
    parseTagValue: false,
    trimValues: true,
  })
  const payload = parser.parse(xml)
  const items = payload?.rss?.channel?.item
  return (Array.isArray(items) ? items : items ? [items] : [])
    .map((item) => {
      const text = cleanText(item.title, 320)
      const topic = findTopicForText(text)
      if (!topic) return null
      const sentiment = scoreSentiment(text)
      const url = String(item.link || '')
      return {
        id: stableId(`news:${url}`),
        topicId: topic.id,
        sourceId: 'news',
        platform: feed.name,
        publishedAt: new Date(item.pubDate || Date.now()).toISOString(),
        sentiment,
        stance: stanceFromSentiment(sentiment),
        engagement: 10,
        text,
        sourceExcerpt: cleanText(item.description || item['content:encoded'], 700),
        viewpoint: `${topic.title}相关公开报道，当前标题情绪为${getSentimentBucket(sentiment) === 'negative' ? '负向' : getSentimentBucket(sentiment) === 'positive' ? '正向' : '中性'}。`,
        url,
      }
    })
    .filter(Boolean)
}

async function fetchAihotSelected(env = {}) {
  const endpoint = String(env.AIHOT_PUBLIC_API_URL || DEFAULT_AIHOT_ENDPOINT).trim()
  const payload = await fetchJson(endpoint)
  return (payload.items || []).map((item) => {
    const text = cleanText(item.title || item.originalTitle, 320)
    const context = cleanText(`${text} ${item.summary || ''}`, 1000)
    const topic = findTopicForText(text)
    if (!topic || !item.id) return null
    const sentiment = scoreSentiment(context)
    return {
      id: stableId(`aihot:${item.id}`),
      topicId: topic.id,
      sourceId: 'aihot',
      platform: cleanText(item.source?.name || 'AIHOT 精选', 120),
      publishedAt: item.publishedAt || item.discoveredAt || new Date().toISOString(),
      sentiment,
      stance: stanceFromSentiment(sentiment),
      // AIHOT exposes an editorial score, not a social interaction count. Keep the
      // neutral baseline here so the public dashboard never presents it as engagement.
      engagement: 10,
      text,
      sourceExcerpt: cleanText(item.summary, 700),
      viewpoint: cleanText(item.reason || item.summary || `${topic.title}相关精选动态。`, 500),
      url: String(item.links?.original || item.links?.aihot || ''),
    }
  }).filter(Boolean)
}

async function translatePostsWithDeepSeek(batch, env) {
  const result = await callDeepSeekJson({
    env,
    messages: buildLocalizationMessages(batch),
    taskDefaultModel: 'deepseek-v4-flash',
    temperature: 0.1,
    maxTokens: 4096,
    timeoutMs: 45_000,
    disableThinking: true,
    task: {
      source: 'public-opinion',
      taskType: 'localize-feed',
      title: `舆情样本汉化（${batch.length} 条）`,
      actorId: 'public-opinion-collector',
      actorName: '舆情定时采集',
      inputSummary: batch.map((post) => post.text).join('\n').slice(0, 1200),
      metadata: { postIds: batch.map((post) => post.id) },
    },
  })
  return result.json
}

async function fetchHackerNews(topic, communityQuery = topic.communityQuery) {
  const params = new URLSearchParams({
    query: communityQuery,
    tags: 'story',
    hitsPerPage: '8',
  })
  const payload = await fetchJson(`${HN_ENDPOINT}?${params}`)
  return (payload.hits || []).map((hit) => {
    const text = cleanText(hit.title || hit.story_title, 320)
    const matchedTopic = findTopicForText(text)
    if (!matchedTopic) return null
    const sentiment = scoreSentiment(text)
    const url = hit.url || hit.story_url || `https://news.ycombinator.com/item?id=${hit.objectID}`
    const points = Number(hit.points || 0)
    const comments = Number(hit.num_comments || 0)
    return {
      id: stableId(`forum:${hit.objectID || url}`),
      topicId: matchedTopic.id,
      sourceId: 'forum',
      platform: 'Hacker News',
      publishedAt: hit.created_at || new Date().toISOString(),
      sentiment,
      stance: stanceFromSentiment(sentiment),
      engagement: Math.max(10, points + comments * 2),
      text,
      viewpoint: `社区互动 ${points} 票、${comments} 条评论，讨论热度由公开互动量计算。`,
      url,
    }
  }).filter(Boolean)
}

function dedupePosts(posts) {
  const seen = new Set()
  return posts.filter((post) => {
    if (!post.text || !post.url || seen.has(post.id)) return false
    seen.add(post.id)
    return true
  })
}

function chunks(rows, size) {
  const result = []
  for (let index = 0; index < rows.length; index += size) {
    result.push(rows.slice(index, index + size))
  }
  return result
}

// 平台热榜与事件舆情分表存放：热榜是话题级条目，没有正文与立场，
// 只按榜内名次做 0–100 分位归一化，原始热度仅用于展示。
async function upsertHotEntries(db, items, collectedAt) {
  const rows = []
  const seen = new Set()
  const totals = new Map()
  for (const item of items) {
    if (!item?.title || !item.boardId) continue
    totals.set(item.boardId, (totals.get(item.boardId) || 0) + 1)
  }
  for (const item of items) {
    if (!item?.title || !item.boardId) continue
    const itemKey = hotItemKey(item.boardId, item.title)
    const dedupeKey = `${item.boardId}:${itemKey}`
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)
    rows.push({
      boardId: item.boardId,
      itemKey,
      sourceId: item.sourceId || '',
      title: item.title,
      url: item.url || '',
      rank: Number(item.rank) || 0,
      heatRaw: Number(item.heatRaw) || 0,
      heatNorm: normalizeHotHeat(item.rank, totals.get(item.boardId) || 0),
      tag: item.tag || '',
      people: Array.isArray(item.people) ? item.people : [],
    })
  }

  const bucketAt = Math.floor(collectedAt / 3600) * 3600
  const entrySql = `INSERT INTO public_opinion_hot_entries
    (board_id, item_key, source_id, title, url, rank, heat_raw, heat_norm, tag, people,
     first_seen_at, last_seen_at, peak_rank, prev_rank, appear_count, collected_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?)
    ON CONFLICT(board_id, item_key) DO UPDATE SET
      source_id = excluded.source_id,
      title = excluded.title,
      url = excluded.url,
      prev_rank = rank,
      rank = excluded.rank,
      heat_raw = excluded.heat_raw,
      heat_norm = excluded.heat_norm,
      tag = excluded.tag,
      people = excluded.people,
      last_seen_at = excluded.last_seen_at,
      peak_rank = MIN(peak_rank, excluded.rank),
      appear_count = appear_count + 1,
      collected_at = excluded.collected_at`
  const snapshotSql = `INSERT INTO public_opinion_hot_snapshots (bucket_at, board_id, item_key, rank, heat_norm)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(bucket_at, board_id, item_key) DO UPDATE SET
      rank = excluded.rank,
      heat_norm = excluded.heat_norm`

  for (const group of chunks(rows, 40)) {
    const statements = []
    for (const row of group) {
      statements.push(
        db
          .prepare(entrySql)
          .bind(
            row.boardId,
            row.itemKey,
            row.sourceId,
            row.title,
            row.url,
            row.rank,
            row.heatRaw,
            row.heatNorm,
            row.tag,
            JSON.stringify(row.people),
            collectedAt,
            collectedAt,
            row.rank,
            collectedAt,
          ),
      )
    }
    for (const row of group) {
      statements.push(db.prepare(snapshotSql).bind(bucketAt, row.boardId, row.itemKey, row.rank, row.heatNorm))
    }
    await db.batch(statements)
  }

  return {
    entries: rows.length,
    boards: new Set(rows.map((row) => row.boardId)).size,
  }
}

async function cleanupHotBoards(db, collectedAt) {
  await db
    .prepare(`DELETE FROM public_opinion_hot_entries WHERE last_seen_at < ?`)
    .bind(collectedAt - RETENTION_SECONDS)
    .run()
  await db
    .prepare(`DELETE FROM public_opinion_hot_snapshots WHERE bucket_at < ?`)
    .bind(collectedAt - RETENTION_SECONDS)
    .run()
}

async function upsertPosts(db, posts, collectedAt) {
  const sql = `INSERT INTO public_opinion_posts
    (id, topic_id, source_id, platform, published_at, sentiment, stance, engagement,
     text, viewpoint, url, collected_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      topic_id = excluded.topic_id,
      source_id = excluded.source_id,
      platform = excluded.platform,
      published_at = excluded.published_at,
      sentiment = excluded.sentiment,
      stance = excluded.stance,
      engagement = excluded.engagement,
      text = excluded.text,
      viewpoint = excluded.viewpoint,
      url = excluded.url,
      collected_at = excluded.collected_at`

  for (const group of chunks(posts, 40)) {
    await db.batch(
      group.map((post) =>
        db
          .prepare(sql)
          .bind(
            post.id,
            post.topicId,
            post.sourceId,
            post.platform,
            post.publishedAt,
            post.sentiment,
            post.stance,
            post.engagement,
            post.text,
            post.viewpoint,
            post.url,
            collectedAt,
          ),
      ),
    )
  }
}

async function writeTrend(db, posts, collectedAt) {
  const positive = posts.filter((post) => post.sentiment >= 0.25).length
  const negative = posts.filter((post) => post.sentiment <= -0.25).length
  const bucketAt = Math.floor(collectedAt / 3600) * 3600
  const heat = posts.reduce((sum, post) => sum + post.engagement, 0)
  await db
    .prepare(
      `INSERT INTO public_opinion_trends
        (bucket_at, heat, positive, negative, post_count, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(bucket_at) DO UPDATE SET
        heat = excluded.heat,
        positive = excluded.positive,
        negative = excluded.negative,
        post_count = excluded.post_count,
        updated_at = excluded.updated_at`,
    )
    .bind(
      bucketAt,
      heat,
      posts.length ? Math.round((positive / posts.length) * 100) : 0,
      posts.length ? Math.round((negative / posts.length) * 100) : 0,
      posts.length,
      collectedAt,
    )
    .run()
}

async function writeMeta(db, key, value, updatedAt) {
  await db
    .prepare(
      `INSERT INTO public_opinion_meta (k, v, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated_at = excluded.updated_at`,
    )
    .bind(key, String(value), updatedAt)
    .run()
}

export async function runPublicOpinionCollect({ db, env, log = () => {} }) {
  const startedAt = Date.now()
  const collectedAt = Math.floor(startedAt / 1000)
  const tasks = [
    {
      label: 'AIHOT/selected',
      run: () => fetchAihotSelected(env),
    },
    ...NEWS_FEEDS.map((feed) => ({
      label: `RSS/${feed.name}`,
      run: () => fetchNewsFeed(feed),
    })),
    ...OPINION_TOPICS.flatMap((topic) =>
      (topic.communityQueries || [topic.communityQuery]).map((communityQuery) => ({
        label: `HN/${topic.id}/${communityQuery}`,
        run: () => fetchHackerNews(topic, communityQuery),
      })),
    ),
    ...HOT_BOARDS.map((board) => ({
      label: `HOT/${board.id}`,
      kind: 'hot',
      run: () => fetchHotBoardItems(board.id),
    })),
  ]

  const results = await Promise.allSettled(tasks.map((task) => task.run()))
  const failures = []
  const posts = []
  const hotItems = []
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      if (tasks[index].kind === 'hot') {
        hotItems.push(...result.value)
      } else {
        posts.push(...result.value)
      }
      log(`${tasks[index].label}: ${result.value.length}`)
    } else {
      failures.push(`${tasks[index].label}: ${result.reason?.message || 'unknown error'}`)
      log(`${tasks[index].label}: failed`)
    }
  })
  const sourceFailureCount = failures.length

  const uniquePosts = dedupePosts(posts)
  if (!uniquePosts.length) {
    throw new Error(`all public opinion sources failed: ${failures.join('; ')}`)
  }

  const localization = await localizePublicOpinionPosts(
    uniquePosts,
    (batch) => translatePostsWithDeepSeek(batch, env),
  )
  log(`DeepSeek/localize: ${localization.translatedCount}/${uniquePosts.length}`)
  if (localization.failedBatches) {
    failures.push(`DeepSeek/localize: ${localization.errors.join('; ')}`)
  }

  await upsertPosts(db, localization.posts, collectedAt)
  await writeTrend(db, localization.posts, collectedAt)
  await db
    .prepare(`DELETE FROM public_opinion_posts WHERE collected_at < ?`)
    .bind(collectedAt - RETENTION_SECONDS)
    .run()
  await db
    .prepare(`DELETE FROM public_opinion_trends WHERE bucket_at < ?`)
    .bind(collectedAt - RETENTION_SECONDS)
    .run()

  let hotEntries = 0
  let hotBoardsCollected = 0
  let hotError = ''
  try {
    const hotStats = await upsertHotEntries(db, hotItems, collectedAt)
    hotEntries = hotStats.entries
    hotBoardsCollected = hotStats.boards
    log(`HOT/write: ${hotEntries}`)
    await cleanupHotBoards(db, collectedAt)
  } catch (error) {
    hotError = error?.message || 'unknown error'
    failures.push(`HOT/write: ${hotError}`)
    log('HOT/write: failed')
  }
  const hotStatus = hotError ? (hotEntries ? 'partial' : 'error') : hotEntries ? 'ok' : 'partial'

  await Promise.all([
    writeMeta(db, 'last_collect_at', collectedAt, collectedAt),
    writeMeta(db, 'last_collect_status', failures.length ? 'partial' : 'ok', collectedAt),
    writeMeta(db, 'last_collect_error', failures.join('; '), collectedAt),
    writeMeta(db, 'last_collect_count', uniquePosts.length, collectedAt),
  ])
  await db.batch([
    db
      .prepare(
        `INSERT INTO public_opinion_meta (k, v, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated_at = excluded.updated_at`,
      )
      .bind('last_hot_collect_at', String(collectedAt), collectedAt),
    db
      .prepare(
        `INSERT INTO public_opinion_meta (k, v, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated_at = excluded.updated_at`,
      )
      .bind('last_hot_collect_status', hotStatus, collectedAt),
    db
      .prepare(
        `INSERT INTO public_opinion_meta (k, v, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated_at = excluded.updated_at`,
      )
      .bind('last_hot_collect_error', hotError, collectedAt),
    db
      .prepare(
        `INSERT INTO public_opinion_meta (k, v, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated_at = excluded.updated_at`,
      )
      .bind('last_hot_collect_count', String(hotEntries), collectedAt),
  ])

  return {
    posts: uniquePosts.length,
    localizedPosts: localization.translatedCount,
    localizationFailedBatches: localization.failedBatches,
    hotEntries,
    hotBoards: hotBoardsCollected,
    hotStatus,
    sourcesSucceeded: results.length - sourceFailureCount,
    sourcesFailed: sourceFailureCount,
    failures,
    durationMs: Date.now() - startedAt,
  }
}

export async function recordPublicOpinionCollectError(db, message) {
  const now = Math.floor(Date.now() / 1000)
  await Promise.all([
    writeMeta(db, 'last_collect_status', 'error', now),
    writeMeta(db, 'last_collect_error', String(message || 'unknown error').slice(0, 1500), now),
  ])
}
