import { CHANGELOG } from '../automation/changelogData.js'
import { isoWeek } from '../automation/changelogAutomationCore.mjs'
import {
  CHANGELOG_RATING_DIMENSIONS,
  CHANGELOG_RATING_META,
  getChangelogRating,
} from '../automation/changelogRatings.js'

const DAY_MS = 24 * 60 * 60 * 1000
const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000

/** 与 POST /api/notifications/weekly-summary 相同：北京时间周一 00:00 的 UTC 时间戳。 */
export function shanghaiMondayStart(now) {
  const local = new Date(now + SHANGHAI_OFFSET_MS)
  const day = local.getUTCDay()
  const daysSinceMonday = (day + 6) % 7
  const localDayStart = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate())
  return localDayStart - daysSinceMonday * DAY_MS - SHANGHAI_OFFSET_MS
}

function formatShanghaiDateKey(timestamp) {
  const local = new Date(timestamp + SHANGHAI_OFFSET_MS)
  const year = local.getUTCFullYear()
  const month = String(local.getUTCMonth() + 1).padStart(2, '0')
  const day = String(local.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatShanghaiShort(timestamp) {
  const local = new Date(timestamp + SHANGHAI_OFFSET_MS)
  const month = String(local.getUTCMonth() + 1).padStart(2, '0')
  const day = String(local.getUTCDate()).padStart(2, '0')
  return `${month}/${day}`
}

/** 上一完整自然周（周一 00:00 至本周一 00:00，上海时区）。 */
export function previousShanghaiSiteWeek(now = Date.now()) {
  const periodEnd = shanghaiMondayStart(now)
  const periodStart = periodEnd - 7 * DAY_MS
  return {
    periodStart,
    periodEnd,
    startKey: formatShanghaiDateKey(periodStart),
    endKey: formatShanghaiDateKey(periodEnd - 1),
    rangeLabel: `${formatShanghaiShort(periodStart)}—${formatShanghaiShort(periodEnd - 1)}`,
  }
}

/** 按日期区间与 changelog 条目的 range 重叠，解析对应的 week 键。 */
export function changelogWeekKeyForSiteWeek({ periodStart, periodEnd }) {
  const startKey = formatShanghaiDateKey(periodStart)
  const endKey = formatShanghaiDateKey(periodEnd - 1)
  for (const entry of CHANGELOG) {
    const dates = [...String(entry.range || '').matchAll(/\d{4}-\d{2}-\d{2}/g)].map((match) => match[0])
    if (!dates.length) continue
    const entryStart = dates[0]
    const entryEnd = dates[dates.length - 1]
    if (entryStart <= endKey && entryEnd >= startKey) return entry.week
  }
  return isoWeek(startKey)
}

export function buildSiteWeeklyChangelogSnapshot(now = Date.now()) {
  const weekWindow = previousShanghaiSiteWeek(now)
  const week = changelogWeekKeyForSiteWeek(weekWindow)
  const entry = CHANGELOG.find((item) => item.week === week) || null
  const rating = getChangelogRating(week)
  return {
    ...weekWindow,
    week,
    changelogTitle: entry?.title || null,
    changelogHref: '/changelog',
    rating,
    ratingMeta: CHANGELOG_RATING_META,
    dimensions: CHANGELOG_RATING_DIMENSIONS,
  }
}