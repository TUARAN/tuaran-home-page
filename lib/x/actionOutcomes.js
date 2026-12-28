// X 大互动动作效果回查（#939）：插件读到的粉丝数、粉丝列表和自己评论的公开数据，
// 在这里校验、入库，并算出三项指标：净增粉、7 日回关率、评论被回复率。
// 账号总数按采集时间读取公开快照或插件回执。未采集保持 null。
import { shanghaiDateKey } from '../automation/dailyGreeting.js'

const DAY_MS = 24 * 60 * 60 * 1000
const HANDLE_RE = /^[a-z0-9_]{1,15}$/
const POST_ID_RE = /^\d{5,25}$/

export const OUTCOME_LIMITS = Object.freeze({ sightings: 200, posts: 100 })
/** 回关和被回复都看发出后 7 天；只算已满 7 天的一批，避免把还在等回应的动作算成失败。 */
export const OUTCOME_WINDOW_DAYS = 7
/** 评论被回复率只算主动外联的评论；回复通知是对方先开口，不计入。 */
export const OUTREACH_REPLY_TASKS = Object.freeze(['timeline-reply', 'kol-reply'])
/** 评论至少发出这么久之后读到的数据才计入，刚发出的评论几乎都是 0 回复。 */
export const MIN_REPLY_OBSERVATION_AGE_MS = DAY_MS

function cleanHandle(value) {
  const handle = String(value || '').trim().replace(/^@+/u, '').toLowerCase()
  return HANDLE_RE.test(handle) ? handle : ''
}

function count(value, max = 1e9) {
  const number = Number(value)
  return Number.isSafeInteger(number) && number >= 0 && number <= max ? number : null
}

function timestamp(value, now) {
  const at = Number(value)
  // 只收最近 30 天内、不晚于服务器时间 5 分钟的读数。
  return Number.isFinite(at) && at >= now - 30 * DAY_MS && at <= now + 5 * 60 * 1000 ? Math.floor(at) : null
}

export function cleanResultId(value) {
  const id = String(value || '').trim()
  return POST_ID_RE.test(id) ? id : ''
}

/** 校验插件上报的 outcomes 字段。不合法的单项直接丢弃，整包为空时返回 null。 */
export function normalizeXOutcomes(raw, { accountHandle = '', now = Date.now() } = {}) {
  if (!raw || typeof raw !== 'object') return null
  // 回查数据只能记到上报设备当前登录的账号名下，防止一台设备替别的账号写数。
  const account = cleanHandle(accountHandle)
  if (!account) return null
  if (raw.accountHandle != null && cleanHandle(raw.accountHandle) !== account) return null

  let followers = null
  if (raw.followers && typeof raw.followers === 'object') {
    const total = count(raw.followers.count)
    const following = raw.followers.following == null ? null : count(raw.followers.following)
    const observedAt = timestamp(raw.followers.observedAt, now)
    if (total != null && observedAt != null) {
      followers = { count: total, following, observedAt }
      if (raw.followers.followersApproximate === true) followers.followersApproximate = true
      if (raw.followers.followingApproximate === true) followers.followingApproximate = true
    }
  }

  const sightingMap = new Map()
  for (const item of Array.isArray(raw.sightings) ? raw.sightings.slice(0, OUTCOME_LIMITS.sightings) : []) {
    const handle = cleanHandle(item?.handle)
    const seenAt = timestamp(item?.seenAt, now)
    if (!handle || handle === account || seenAt == null) continue
    // seenAt 是最近一次看到；firstSeenAt 可选，是插件本地记下的第一次看到。
    const first = Math.min(timestamp(item?.firstSeenAt, now) ?? seenAt, seenAt)
    const previous = sightingMap.get(handle)
    sightingMap.set(handle, previous
      ? { handle, firstSeenAt: Math.min(previous.firstSeenAt, first), lastSeenAt: Math.max(previous.lastSeenAt, seenAt) }
      : { handle, firstSeenAt: first, lastSeenAt: seenAt })
  }

  const postMap = new Map()
  for (const item of Array.isArray(raw.posts) ? raw.posts.slice(0, OUTCOME_LIMITS.posts) : []) {
    const id = cleanResultId(item?.id)
    const observedAt = timestamp(item?.observedAt, now)
    const replies = count(item?.replies, 1e7)
    const likes = count(item?.likes, 1e7)
    if (!id || observedAt == null || replies == null || likes == null) continue
    const postedAt = Number(item?.postedAt)
    const post = { id, postedAt: Number.isFinite(postedAt) && postedAt > 0 && postedAt <= observedAt ? Math.floor(postedAt) : 0, replies, likes, observedAt }
    const previous = postMap.get(id)
    postMap.set(id, previous
      ? { ...post, replies: Math.max(previous.replies, replies), likes: Math.max(previous.likes, likes), observedAt: Math.max(previous.observedAt, observedAt) }
      : post)
  }

  const sightings = [...sightingMap.values()]
  const posts = [...postMap.values()]
  if (!followers && !sightings.length && !posts.length) return null
  return { accountHandle: account, followers, sightings, posts }
}

/** 写入三张回查表。表不存在时抛出 no such table，由调用方决定是否跳过。 */
export async function recordXOutcomes(db, outcomes, { deviceId = '', now = Date.now() } = {}) {
  if (!outcomes) return { saved: false, followers: 0, sightings: 0, posts: 0 }
  const account = outcomes.accountHandle
  const statements = []
  if (outcomes.followers) {
    statements.push(db.prepare(
      `INSERT INTO x_follower_snapshots (account_handle, snapshot_date, followers, following, device_id, observed_at, followers_approximate, following_approximate)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(account_handle, snapshot_date) DO UPDATE SET
         followers = excluded.followers, following = excluded.following,
         device_id = excluded.device_id, observed_at = excluded.observed_at,
         followers_approximate = excluded.followers_approximate,
         following_approximate = excluded.following_approximate
       WHERE excluded.observed_at >= x_follower_snapshots.observed_at`,
    ).bind(
      account, shanghaiDateKey(outcomes.followers.observedAt), outcomes.followers.count,
      outcomes.followers.following, String(deviceId || ''), outcomes.followers.observedAt,
      outcomes.followers.followersApproximate === true ? 1 : 0,
      outcomes.followers.followingApproximate === true ? 1 : 0,
    ))
  }
  for (const sighting of outcomes.sightings) {
    statements.push(db.prepare(
      `INSERT INTO x_follower_sightings (account_handle, follower_handle, first_seen_at, last_seen_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(account_handle, follower_handle) DO UPDATE SET
         first_seen_at = MIN(x_follower_sightings.first_seen_at, excluded.first_seen_at),
         last_seen_at = MAX(x_follower_sightings.last_seen_at, excluded.last_seen_at)`,
    ).bind(account, sighting.handle, sighting.firstSeenAt, sighting.lastSeenAt))
  }
  for (const post of outcomes.posts) {
    statements.push(db.prepare(
      `INSERT INTO x_post_outcomes (account_handle, post_id, posted_at, replies, likes, first_observed_at, observed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(account_handle, post_id) DO UPDATE SET
         posted_at = CASE WHEN x_post_outcomes.posted_at > 0 THEN x_post_outcomes.posted_at ELSE excluded.posted_at END,
         replies = MAX(x_post_outcomes.replies, excluded.replies),
         likes = MAX(x_post_outcomes.likes, excluded.likes),
         observed_at = MAX(x_post_outcomes.observed_at, excluded.observed_at)`,
    ).bind(account, post.id, post.postedAt, post.replies, post.likes, post.observedAt, post.observedAt))
  }
  for (const post of outcomes.posts) {
    statements.push(db.prepare(`INSERT OR IGNORE INTO x_post_observations
      (account_handle, post_id, observed_at, replies, likes) VALUES (?, ?, ?, ?, ?)`)
      .bind(account, post.id, post.observedAt, post.replies, post.likes))
  }
  if (statements.length) {
    if (typeof db.batch === 'function') await db.batch(statements)
    else for (const statement of statements) await statement.run()
  }
  return {
    saved: true,
    followers: outcomes.followers ? 1 : 0,
    sightings: outcomes.sightings.length,
    posts: outcomes.posts.length,
  }
}

// ---- 指标（纯函数，便于测试） ----

/**
 * 净增粉：最新一天的粉丝数减去对比日的粉丝数。
 * 对比日取最新日之前、距离不超过 `days + 2` 天里最接近 `days` 天前的一天；找不到时返回 null。
 */
export function netFollowerGain(snapshots, { days = 7 } = {}) {
  const rows = (Array.isArray(snapshots) ? snapshots : [])
    .filter((row) => /^\d{4}-\d{2}-\d{2}$/.test(String(row?.date || '')) && count(row?.followers) != null)
    .sort((a, b) => b.date.localeCompare(a.date))
  if (rows.length < 2) return null
  const latest = rows[0]
  const latestMs = Date.parse(`${latest.date}T00:00:00Z`)
  let best = null
  for (const row of rows.slice(1)) {
    const gap = Math.round((latestMs - Date.parse(`${row.date}T00:00:00Z`)) / DAY_MS)
    if (gap < 1 || gap > days + 2) continue
    if (!best || Math.abs(gap - days) < Math.abs(best.gap - days)) best = { row, gap }
  }
  if (!best) return null
  const result = {
    value: Number(latest.followers) - Number(best.row.followers),
    days: best.gap,
    from: best.row.date,
    to: latest.date,
    followers: Number(latest.followers),
  }
  const approximate = (row) => row?.followersApproximate === true || Number(row?.followersApproximate) === 1
  if (approximate(latest) || approximate(best.row)) result.approximate = true
  return result
}

/**
 * 7 日回关率：已满 7 天的主动关注里，关注后 7 天内出现在自己粉丝列表的比例。
 * 关注之前就已经在粉丝列表里的账号不进分母。没有任何粉丝列表读数覆盖这段时间时返回 null。
 */
export function followBackRate(rows, { covered = true, windowMs = OUTCOME_WINDOW_DAYS * DAY_MS } = {}) {
  if (!covered) return null
  let total = 0
  let back = 0
  for (const row of Array.isArray(rows) ? rows : []) {
    const followedAt = Number(row?.followedAt)
    if (!Number.isFinite(followedAt)) continue
    const firstSeenAt = row?.firstSeenAt == null ? null : Number(row.firstSeenAt)
    // 关注前一小时以上就已经是粉丝：这次关注其实是回关，不算主动关注的回报。
    if (firstSeenAt != null && firstSeenAt < followedAt - 60 * 60 * 1000) continue
    total += 1
    if (firstSeenAt != null && firstSeenAt <= followedAt + windowMs) back += 1
  }
  if (!total) return null
  return { value: back / total, back, total }
}

/** 评论被回复率：已满 7 天、发出至少一天后读到过数据的主动评论里，回复数 ≥ 1 的比例。 */
export function replyReceivedRate(rows, { minAgeMs = MIN_REPLY_OBSERVATION_AGE_MS } = {}) {
  let total = 0
  let replied = 0
  for (const row of Array.isArray(rows) ? rows : []) {
    const sentAt = Number(row?.sentAt)
    const observedAt = Number(row?.observedAt)
    if (!Number.isFinite(sentAt) || !Number.isFinite(observedAt) || observedAt - sentAt < minAgeMs || observedAt - sentAt > 7 * DAY_MS) continue
    total += 1
    if (Number(row?.replies) >= 1) replied += 1
  }
  if (!total) return null
  return { value: replied / total, replied, total }
}

// ---- D1 读取 ----

function missingSchema(error) {
  return /no such table|no such column/i.test(String(error?.message || error))
}

async function allRows(statement) {
  const result = await statement.all()
  return Array.isArray(result?.results) ? result.results : []
}

/** 一批账号的三项指标。表或列还没迁移时返回 unavailable，不抛错。 */
export async function loadXOutcomeMetrics(db, { handles = [], now = Date.now() } = {}) {
  const accounts = [...new Set(handles.map(cleanHandle).filter(Boolean))]
  const windowMs = OUTCOME_WINDOW_DAYS * DAY_MS
  const cohortFrom = now - 2 * windowMs
  const cohortTo = now - windowMs
  const metrics = new Map()
  const audiences = new Map()
  const since = shanghaiDateKey(now - 16 * DAY_MS)
  try {
    for (const account of accounts) {
      let snapshots
      try {
        snapshots = await allRows(db.prepare(
          `SELECT snapshot_date AS date, followers, following, observed_at AS observedAt,
             followers_approximate AS followersApproximate, following_approximate AS followingApproximate
           FROM x_follower_snapshots WHERE account_handle = ?
           ORDER BY snapshot_date DESC LIMIT 20`,
        ).bind(account))
      } catch (error) {
        if (!/no such column.*(?:followers_approximate|following_approximate)/i.test(String(error?.message || error))) throw error
        snapshots = await allRows(db.prepare(
          `SELECT snapshot_date AS date, followers, following, observed_at AS observedAt
           FROM x_follower_snapshots WHERE account_handle = ?
           ORDER BY snapshot_date DESC LIMIT 20`,
        ).bind(account))
      }
      const latest = snapshots[0]
      if (latest) {
        const audience = {
          following: latest.following ?? null,
          followers: latest.followers ?? null,
          observedAt: latest.observedAt,
        }
        if (Number(latest.followersApproximate) === 1) audience.followersApproximate = true
        if (Number(latest.followingApproximate) === 1) audience.followingApproximate = true
        audiences.set(account, audience)
      }

      const follows = await allRows(db.prepare(
        `SELECT LOWER(e.target_id) AS handle, MIN(e.occurred_at) AS followedAt, s.first_seen_at AS firstSeenAt
         FROM community_action_events e
         LEFT JOIN x_follower_sightings s
           ON s.account_handle = e.account_handle AND s.follower_handle = LOWER(e.target_id)
         WHERE e.platform = 'x' AND e.task IN ('mutual-target-follow', 'mutual-search-follow') AND e.result = 'success'
           AND e.account_handle = ? AND e.target_id != '' AND e.occurred_at >= ? AND e.occurred_at < ?
         GROUP BY LOWER(e.target_id)`,
      ).bind(account, cohortFrom, cohortTo))
      const coverage = await db.prepare(
        'SELECT COUNT(*) AS n FROM x_follower_sightings WHERE account_handle = ? AND last_seen_at >= ?',
      ).bind(account, cohortFrom).first()

      const replies = await allRows(db.prepare(
        `SELECT e.occurred_at AS sentAt, MAX(o.replies) AS replies, MAX(o.observed_at) AS observedAt
         FROM community_action_events e
         JOIN x_post_observations o ON o.account_handle = e.account_handle AND o.post_id = e.result_id
           AND o.observed_at >= e.occurred_at + 86400000 AND o.observed_at <= e.occurred_at + 604800000
         WHERE e.platform = 'x' AND e.result = 'success' AND e.result_id != ''
           AND e.task IN (${OUTREACH_REPLY_TASKS.map(() => '?').join(', ')})
           AND e.account_handle = ? AND e.occurred_at >= ? AND e.occurred_at < ?
         GROUP BY e.result_id, e.occurred_at`,
      ).bind(...OUTREACH_REPLY_TASKS, account, cohortFrom, cohortTo))

      metrics.set(account, {
        netFollowers: netFollowerGain(snapshots.filter(row => row.date >= since)),
        followBackRate: followBackRate(follows, { covered: Number(coverage?.n) > 0 }),
        replyRate: replyReceivedRate(replies),
      })
    }
  } catch (error) {
    if (!missingSchema(error)) throw error
    return { unavailable: true, metrics: new Map() }
  }
  return { unavailable: false, metrics, audiences }
}

export function blankOutcomeMetrics() {
  return { netFollowers: null, followBackRate: null, replyRate: null }
}
