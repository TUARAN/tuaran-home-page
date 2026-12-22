import { READER_USER_PREFIX } from '../automation/engagementBot.js'
import { readWeeklyRevenue, weeklyRevenueExcerpt } from '../business/weeklyRevenue.mjs'

const DAY_MS = 24 * 60 * 60 * 1000
const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000

// 与内容周报同一口径：站内互动机器人以 reader:<slug> 写评论、以 user:reader:<slug> 写点赞，
// 属于定时任务的站内自评，不计入周总结。阅读、访客和新订阅者仍按原范围统计。
const BOT_COMMENT_USER_PATTERN = `${READER_USER_PREFIX}%`
const BOT_VOTER_KEY_PATTERN = `user:${READER_USER_PREFIX}%`

function shanghaiMondayStart(now) {
  const local = new Date(now + SHANGHAI_OFFSET_MS)
  const day = local.getUTCDay()
  const daysSinceMonday = (day + 6) % 7
  const localDayStart = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate())
  return localDayStart - daysSinceMonday * DAY_MS - SHANGHAI_OFFSET_MS
}

function formatShanghaiDate(timestamp) {
  const local = new Date(timestamp + SHANGHAI_OFFSET_MS)
  const year = local.getUTCFullYear()
  const month = String(local.getUTCMonth() + 1).padStart(2, '0')
  const day = String(local.getUTCDate()).padStart(2, '0')
  return {
    key: `${year}-${month}-${day}`,
    short: `${month}/${day}`,
  }
}

export async function buildWeeklySummary(db, now) {
  const periodEnd = shanghaiMondayStart(now)
  const periodStart = periodEnd - 7 * DAY_MS
  const [traffic, likes, comments, subscribers, revenue] = await Promise.all([
    db.prepare(
      `SELECT COUNT(*) AS pv,
              COUNT(DISTINCT CASE WHEN user_id <> '' THEN user_id ELSE visitor_hash END) AS uv
       FROM research_pv_hits
       WHERE created_at >= ?1 AND created_at < ?2`
    ).bind(periodStart, periodEnd).first(),
    db.prepare(
      `SELECT COUNT(*) AS total
       FROM article_likes
       WHERE created_at >= ?1 AND created_at < ?2
         AND voter_key NOT LIKE ?3`
    ).bind(periodStart, periodEnd, BOT_VOTER_KEY_PATTERN).first(),
    db.prepare(
      `SELECT COUNT(*) AS total
       FROM article_comments
       WHERE created_at >= ?1 AND created_at < ?2
         AND user_id NOT LIKE ?3`
    ).bind(periodStart, periodEnd, BOT_COMMENT_USER_PATTERN).first(),
    db.prepare(
      `SELECT COUNT(*) AS total
       FROM newsletter_subscribers
       WHERE created_at >= ?1 AND created_at < ?2`
    ).bind(periodStart, periodEnd).first(),
    readWeeklyRevenue(db, periodStart, periodEnd),
  ])

  const start = formatShanghaiDate(periodStart)
  const end = formatShanghaiDate(periodEnd - 1)
  const metrics = {
    pv: Number(traffic?.pv) || 0,
    uv: Number(traffic?.uv) || 0,
    likes: Number(likes?.total) || 0,
    comments: Number(comments?.total) || 0,
    subscribers: Number(subscribers?.total) || 0,
  }
  return {
    weekKey: start.key,
    periodStart,
    periodEnd,
    metrics,
    revenue,
    messageExcerpt: `${start.short}—${end.short}：${metrics.pv} 次阅读、${metrics.uv} 位访客、${metrics.likes} 个点赞、${metrics.comments} 条评论、${metrics.subscribers} 位新订阅者。${weeklyRevenueExcerpt(revenue)}`,
  }
}

export function reportEnd(week, now = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) return null
  const start = Date.parse(`${week}T00:00:00+08:00`)
  const end = start + 7 * DAY_MS
  if (!Number.isFinite(start) || end > now || shanghaiMondayStart(start) !== start || formatShanghaiDate(start).key !== week) return null
  return end
}

export async function weeklyBreakdown(db, end) {
  const start = end - 7 * DAY_MS
  const key = "CASE WHEN user_id <> '' THEN user_id ELSE visitor_hash END"
  const query = sql => db.prepare(sql).bind(start, end).all().then(r => r.results)
  const hits = 'FROM research_pv_hits WHERE created_at >= ?1 AND created_at < ?2'
  const [summary, daily, content, readers] = await Promise.all([
    buildWeeklySummary(db, end),
    query(`SELECT CAST((created_at - ?1) / ${DAY_MS} AS INTEGER) AS day,
      COUNT(*) AS pv, COUNT(DISTINCT ${key}) AS uv ${hits} GROUP BY day`),
    query(`SELECT category, slug, COUNT(*) AS pv, COUNT(DISTINCT ${key}) AS uv
      ${hits} GROUP BY category, slug ORDER BY pv DESC, uv DESC, category, slug LIMIT 10`),
    query(`SELECT ${key} AS visitor_key, MAX(visitor_type) AS visitor_type,
      MAX(user_name) AS user_name, COUNT(*) AS pv, COUNT(DISTINCT category || '/' || slug) AS content_count
      ${hits} GROUP BY visitor_key ORDER BY pv DESC, visitor_key LIMIT 10`),
  ])
  const days = Array.from({ length: 7 }, (_, i) => {
    const row = daily.find(r => r.day === i)
    return { date: formatShanghaiDate(start + i * DAY_MS).key, pv: row?.pv ?? 0, uv: row?.uv ?? 0 }
  })
  return { metrics: summary.metrics, days, content, readers }
}
