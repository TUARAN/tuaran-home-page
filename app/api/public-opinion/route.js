import { getOptionalRequestContext } from '@cloudflare/next-on-pages'

import {
  OPINION_POSTS,
  OPINION_TOPICS,
  PUBLIC_OPINION_STACK,
  SOURCE_CONNECTORS,
  TREND_POINTS,
  buildPublicOpinionSnapshot,
} from '../../../lib/publicOpinion/publicOpinionData'
import { classifyOpinionPosts } from '../../../lib/publicOpinion/topicClassification'
import {
  HOT_SOURCE_CONNECTORS,
  buildHotBoardsPayload,
  buildHotPeopleRanking,
  getShanghaiDayStartSeconds,
} from '../../../lib/publicOpinion/hotBoards'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function formatTime(value) {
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
    return value
  }
}

function fallbackPayload(reason = 'D1 暂不可用，正在展示内置样本') {
  const snapshot = buildPublicOpinionSnapshot(OPINION_POSTS, OPINION_TOPICS, SOURCE_CONNECTORS)
  return {
    source: 'fallback',
    generatedAt: new Date().toISOString(),
    meta: {
      lastCollectAt: 0,
      lastCollectStatus: 'fallback',
      lastCollectError: reason,
      isStale: true,
      hasData: false,
    },
    snapshot,
    events: snapshot.events,
    brief: snapshot.brief,
    topics: OPINION_TOPICS,
    posts: OPINION_POSTS,
    connectors: SOURCE_CONNECTORS,
    stack: PUBLIC_OPINION_STACK,
    trendPoints: TREND_POINTS,
    hotBoards: [],
    hotPeople: [],
    hotTrends: [],
    hotConnectors: HOT_SOURCE_CONNECTORS,
    hotMeta: {
      lastHotCollectAt: 0,
      status: 'fallback',
      error: reason,
      count: 0,
    },
  }
}

const EMPTY_HOT = {
  rows: [],
  trends: [],
  meta: { last_hot_collect_at: '0', last_hot_collect_status: 'never', last_hot_collect_error: '', last_hot_collect_count: '0' },
}

async function readHotData(db, meta, nowMs) {
  try {
    const bucketStart = Math.floor(nowMs / 1000 / 3600) * 3600 - 11 * 3600
    const [entriesResult, trendsResult] = await Promise.all([
      db
        .prepare(
          `SELECT board_id, item_key, source_id, title, url, rank, heat_raw, heat_norm, tag, people,
                  first_seen_at, last_seen_at, peak_rank, prev_rank, appear_count
           FROM public_opinion_hot_entries
           ORDER BY board_id, rank
           LIMIT 600`,
        )
        .all(),
      db
        .prepare(
          `SELECT bucket_at, board_id, SUM(heat_norm) AS heat, COUNT(*) AS item_count
           FROM public_opinion_hot_snapshots
           WHERE bucket_at >= ?
           GROUP BY bucket_at, board_id
           ORDER BY bucket_at ASC`,
        )
        .bind(bucketStart)
        .all(),
    ])
    return {
      rows: entriesResult.results || [],
      trends: trendsResult.results || [],
      meta: {
        last_hot_collect_at: meta.last_hot_collect_at || '0',
        last_hot_collect_status: meta.last_hot_collect_status || 'never',
        last_hot_collect_error: meta.last_hot_collect_error || '',
        last_hot_collect_count: meta.last_hot_collect_count || '0',
      },
    }
  } catch {
    // 迁移尚未执行时旧库没有热榜表：返回空热榜，不影响事件舆情主流程。
    return EMPTY_HOT
  }
}

function buildHotPayload({ rows, trends, meta }, nowMs) {
  const lastHotCollectAt = Number(meta.last_hot_collect_at || 0)
  const buckets = new Map()
  for (const row of trends) {
    const bucketAt = Number(row.bucket_at || 0)
    if (!bucketAt) continue
    if (!buckets.has(bucketAt)) buckets.set(bucketAt, { bucketAt, boards: {} })
    buckets.get(bucketAt).boards[row.board_id] = {
      heat: Number(row.heat || 0),
      items: Number(row.item_count || 0),
    }
  }
  const hotTrends = [...buckets.values()]
    .sort((left, right) => left.bucketAt - right.bucketAt)
    .map((bucket) => ({
      bucketAt: bucket.bucketAt,
      time: new Intl.DateTimeFormat('zh-CN', {
        timeZone: 'Asia/Shanghai',
        hour: '2-digit',
        hour12: false,
      }).format(new Date(bucket.bucketAt * 1000)),
      boards: bucket.boards,
    }))
  return {
    hotBoards: buildHotBoardsPayload(rows, lastHotCollectAt),
    hotPeople: buildHotPeopleRanking(rows, { dayStart: getShanghaiDayStartSeconds(nowMs), limit: 30 }),
    hotTrends,
    hotMeta: {
      lastHotCollectAt,
      status: meta.last_hot_collect_status || 'never',
      error: meta.last_hot_collect_error || '',
      count: Number(meta.last_hot_collect_count || 0),
    },
  }
}

async function readMeta(db) {
  const { results } = await db.prepare(`SELECT k, v FROM public_opinion_meta`).all()
  return Object.fromEntries((results || []).map((row) => [row.k, row.v]))
}

async function readPosts(db) {
  const { results } = await db
    .prepare(
      `SELECT id, topic_id, source_id, platform, published_at, sentiment, stance,
              engagement, text, viewpoint, url
       FROM public_opinion_posts
       ORDER BY published_at DESC
       LIMIT 160`,
    )
    .all()

  return (results || []).map((row) => ({
    id: row.id,
    topicId: row.topic_id,
    sourceId: row.source_id,
    platform: row.platform,
    publishedAt: row.published_at,
    time: formatTime(row.published_at),
    sentiment: Number(row.sentiment || 0),
    stance: row.stance || 'neutral',
    engagement: Number(row.engagement || 0),
    text: row.text,
    viewpoint: row.viewpoint,
    url: row.url,
  }))
}

async function readTrendPoints(db) {
  const { results } = await db
    .prepare(
      `SELECT bucket_at, heat, positive, negative
       FROM public_opinion_trends
       ORDER BY bucket_at DESC
       LIMIT 12`,
    )
    .all()

  return (results || [])
    .reverse()
    .map((row) => ({
      time: new Intl.DateTimeFormat('zh-CN', {
        timeZone: 'Asia/Shanghai',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        hour12: false,
      }).format(new Date(Number(row.bucket_at) * 1000)),
      heat: Number(row.heat || 0),
      positive: Number(row.positive || 0),
      negative: Number(row.negative || 0),
    }))
}

export async function GET() {
  const db = getOptionalRequestContext()?.env?.DB
  if (!db) {
    return Response.json(fallbackPayload())
  }

  try {
    const [meta, posts, trendPoints] = await Promise.all([
      readMeta(db),
      readPosts(db),
      readTrendPoints(db),
    ])
    const nowMs = Date.now()
    const hotPayload = buildHotPayload(await readHotData(db, meta, nowMs), nowMs)
    if (!posts.length) {
      return Response.json({ ...fallbackPayload('采集任务尚未产生数据'), ...hotPayload })
    }

    const lastCollectAt = Number(meta.last_collect_at || 0)
    const isStale = !lastCollectAt || Date.now() / 1000 - lastCollectAt > 2 * 60 * 60
    const classifiedPosts = classifyOpinionPosts(posts)
    const snapshot = buildPublicOpinionSnapshot(classifiedPosts, OPINION_TOPICS, SOURCE_CONNECTORS)
    return Response.json(
      {
        source: 'd1',
        generatedAt: new Date().toISOString(),
        meta: {
          lastCollectAt,
          lastCollectStatus: meta.last_collect_status || 'never',
          lastCollectError: meta.last_collect_error || '',
          lastCollectCount: Number(meta.last_collect_count || 0),
          isStale,
          hasData: true,
        },
        snapshot,
        events: snapshot.events,
        brief: snapshot.brief,
        topics: OPINION_TOPICS,
        posts: classifiedPosts,
        connectors: SOURCE_CONNECTORS,
        stack: PUBLIC_OPINION_STACK,
        trendPoints: trendPoints.length ? trendPoints : TREND_POINTS,
        ...hotPayload,
        hotConnectors: HOT_SOURCE_CONNECTORS,
      },
      {
        headers: {
          'cache-control': 'public, max-age=60, stale-while-revalidate=300',
        },
      },
    )
  } catch (error) {
    return Response.json(fallbackPayload(error.message))
  }
}
