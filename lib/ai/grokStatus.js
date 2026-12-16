/**
 * Grok 状态日历：解析 xAI 官方 status.x.ai RSS，生成站内事件与首页卡片模型。
 * 不预测下一次故障，只记录官方已发布的状态变更。
 */

import { XMLParser } from 'fast-xml-parser'

export const GROK_STATUS_PATH = '/grok-status'
export const GROK_STATUS_PAGE_URL = 'https://2aran.com/grok-status'
export const XAI_STATUS_PAGE_URL = 'https://status.x.ai'
export const XAI_STATUS_FEED_URL = 'https://status.x.ai/feed.xml'
export const XAI_STATUS_LOGO_PATH = '/images/skill-center/agents/grok.svg'

export const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日']

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TITLE_TAG_RE = /^\[([^\]]+)\]\s*(.+)$/
const EXCLUDED_COMPONENT_PREFIXES = ['Grok Build', 'Origin', 'Third-party']

export const KIND_META = {
  outage: { label: '重大故障', calendarLabel: '故障', tone: 'outage' },
  degraded: { label: '服务降级', calendarLabel: '降级', tone: 'degraded' },
  maintenance: { label: '计划维护', calendarLabel: '维护', tone: 'maintenance' },
  recovery: { label: '已恢复', calendarLabel: '恢复', tone: 'recovery' },
}

export const OVERALL_META = {
  operational: { label: '运行正常', tone: 'recovery' },
  degraded: { label: '部分降级', tone: 'degraded' },
  outage: { label: '服务故障', tone: 'outage' },
  maintenance: { label: '维护中', tone: 'maintenance' },
  unknown: { label: '状态未知', tone: 'degraded' },
}

/** 备用快照：来自 status.x.ai/feed.xml 独立核验的历史事件（checkedAt 随构建更新）。 */
export const FALLBACK_SNAPSHOT = Object.freeze({
  schemaVersion: 1,
  timezone: 'Asia/Shanghai',
  checkedAt: '2026-12-05T11:00:00.000+08:00',
  overallStatus: 'operational',
  count: 3,
  events: Object.freeze([
    Object.freeze({
      id: 'ps_28040341f6ffcd7c',
      severity: 'outage',
      phase: 'resolved',
      active: false,
      title: 'API model outage',
      components: Object.freeze([
        'Grok API: Chat',
        'Grok API: Chat (Global, api.x.ai)',
        'Grok API: Imagine',
        'Grok API: Chat (US, us.api.x.ai)',
        'Grok Bot',
        'Grok: grok.com',
      ]),
      startedAt: '2026-12-05T05:52:22.000+08:00',
      resolvedAt: '2026-12-05T07:13:48.000+08:00',
      updatedAt: '2026-12-05T07:13:48.000+08:00',
      schedule: Object.freeze({
        from: '2026-12-05T05:52:22.000+08:00',
        through: '2026-12-05T07:13:48.000+08:00',
        label: '北京时间 12月5日 05:52–07:13',
      }),
      updates: Object.freeze([
        Object.freeze({
          phase: 'resolved',
          text: 'This incident has been resolved.',
          publishedAt: '2026-12-05T07:13:48.000+08:00',
        }),
        Object.freeze({
          phase: 'monitoring',
          text: 'A fix has been implemented and we are monitoring for service restoration.',
          publishedAt: '2026-12-05T06:57:58.000+08:00',
        }),
        Object.freeze({
          phase: 'investigating',
          text: 'We are investigating a service degradation affecting our first party models.',
          publishedAt: '2026-12-05T05:52:22.000+08:00',
        }),
      ]),
      sources: Object.freeze([
        Object.freeze({
          component: 'Grok API: Chat (Global, api.x.ai)',
          url: 'https://status.x.ai/api-global/ps_28040341f6ffcd7c',
        }),
        Object.freeze({
          component: 'Grok: grok.com',
          url: 'https://status.x.ai/grok-com/ps_28040341f6ffcd7c',
        }),
      ]),
      url: 'https://status.x.ai/api-global/ps_28040341f6ffcd7c',
    }),
    Object.freeze({
      id: 'ps_2e4f00f2688d228a',
      severity: 'degraded',
      phase: 'resolved',
      active: false,
      title: 'Google connectors failing in Grok Bot',
      components: Object.freeze(['Grok Bot']),
      startedAt: '2026-12-04T15:15:33.000+08:00',
      resolvedAt: '2026-12-04T16:33:20.000+08:00',
      updatedAt: '2026-12-04T16:33:20.000+08:00',
      schedule: Object.freeze({
        from: '2026-12-04T15:15:33.000+08:00',
        through: '2026-12-04T16:33:20.000+08:00',
        label: '北京时间 12月4日 15:15–16:33',
      }),
      updates: Object.freeze([
        Object.freeze({
          phase: 'resolved',
          text: 'This issue has been resolved. Google connectors in Grok Bot are working normally again.',
          publishedAt: '2026-12-04T16:33:20.000+08:00',
        }),
        Object.freeze({
          phase: 'investigating',
          text: 'We are investigating an issue causing Google connectors (such as Gmail, Google Calendar and Google Drive) in Grok Bot to fail.',
          publishedAt: '2026-12-04T15:15:33.000+08:00',
        }),
      ]),
      sources: Object.freeze([
        Object.freeze({
          component: 'Grok Bot',
          url: 'https://status.x.ai/grok-bot/ps_2e4f00f2688d228a',
        }),
      ]),
      url: 'https://status.x.ai/grok-bot/ps_2e4f00f2688d228a',
    }),
    Object.freeze({
      id: 'ps_bb3214ac7cb07b60',
      severity: 'degraded',
      phase: 'resolved',
      active: false,
      title: 'Degraded image generation in Grok Bot',
      components: Object.freeze(['Grok Bot: Imagine']),
      startedAt: '2026-12-04T14:21:51.000+08:00',
      resolvedAt: '2026-12-04T14:35:47.000+08:00',
      updatedAt: '2026-12-04T14:35:47.000+08:00',
      schedule: Object.freeze({
        from: '2026-12-04T14:21:51.000+08:00',
        through: '2026-12-04T14:35:47.000+08:00',
        label: '北京时间 12月4日 14:21–14:35',
      }),
      updates: Object.freeze([
        Object.freeze({
          phase: 'resolved',
          text: 'Image generation in Grok Bot has returned to normal operation. This incident is now resolved.',
          publishedAt: '2026-12-04T14:35:47.000+08:00',
        }),
        Object.freeze({
          phase: 'investigating',
          text: 'Image generation in Grok Bot is currently degraded, and some users may see failed image requests.',
          publishedAt: '2026-12-04T14:21:51.000+08:00',
        }),
      ]),
      sources: Object.freeze([
        Object.freeze({
          component: 'Grok Bot: Imagine',
          url: 'https://status.x.ai/grok-bot-imagine/ps_bb3214ac7cb07b60',
        }),
      ]),
      url: 'https://status.x.ai/grok-bot-imagine/ps_bb3214ac7cb07b60',
    }),
  ]),
})

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '',
  trimValues: true,
  parseTagValue: false,
})

export function isIsoDate(value) {
  return typeof value === 'string' && DATE_RE.test(value)
}

export function todayBeijing(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export function beijingDateFromTimestamp(value) {
  if (!value) return null
  const date = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return null
  return todayBeijing(date)
}

export function toBeijingOffsetIso(value) {
  const date = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const map = Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]))
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}:${map.second}.000+08:00`
}

export function isXaiGrokComponent(component) {
  if (typeof component !== 'string' || !component.trim()) return false
  if (EXCLUDED_COMPONENT_PREFIXES.some((prefix) => component.startsWith(prefix))) return false
  if (/^Grok API/.test(component)) return true
  if (/^Grok Bot/.test(component)) return true
  if (/^Grok:/.test(component)) return true
  if (/^Grok \(/.test(component)) return true
  return false
}

export function parseFeedTitle(title) {
  const match = String(title || '').match(TITLE_TAG_RE)
  if (!match) return null
  return { component: match[1].trim(), title: match[2].trim() }
}

export function severityKind(severity, active) {
  const normalized = String(severity || '').toLowerCase()
  if (!active && normalized) return 'recovery'
  if (normalized === 'outage') return 'outage'
  if (normalized === 'maintenance' || normalized === 'scheduled') return 'maintenance'
  if (normalized === 'disruption' || normalized === 'degraded') return 'degraded'
  return active ? 'degraded' : 'recovery'
}

export function eventKind(event) {
  return severityKind(event?.severity, event?.active)
}

export function eventKindLabel(event) {
  return KIND_META[eventKind(event)].label
}

export function calendarDateForEvent(event) {
  return beijingDateFromTimestamp(event?.startedAt)
    || beijingDateFromTimestamp(event?.updatedAt)
}

export function formatMonthTitle(yearMonth) {
  const [year, month] = String(yearMonth || '').split('-')
  if (!year || !month) return ''
  return `${year} 年 ${Number(month)} 月`
}

export function formatDayHeading(isoDate) {
  if (!isIsoDate(isoDate)) return ''
  const [, month, day] = isoDate.split('-')
  return `${Number(month)} 月 ${Number(day)} 日`
}

export function formatCompactDate(isoDate) {
  if (!isIsoDate(isoDate)) return ''
  const [, month, day] = isoDate.split('-')
  return `${Number(month)}月${Number(day)}日`
}

export function formatBeijingPostTime(value) {
  if (!value) return ''
  const date = beijingDateFromTimestamp(value)
  if (!date) return ''
  const timeMatch = String(value).match(/T(\d{2}):(\d{2})/)
  const [, month, day] = date.split('-')
  if (!timeMatch) return `${Number(month)}/${Number(day)}`
  return `${Number(month)}/${Number(day)} ${timeMatch[1]}:${timeMatch[2]}`
}

export function shiftYearMonth(yearMonth, delta) {
  const [year, month] = String(yearMonth || '').split('-').map(Number)
  if (!year || !month) return yearMonth
  const date = new Date(Date.UTC(year, month - 1 + delta, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

export function yearMonthOf(isoDate) {
  return isIsoDate(isoDate) ? isoDate.slice(0, 7) : ''
}

function weekdayMondayIndex(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number)
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  return weekday === 0 ? 6 : weekday - 1
}

function shiftIsoDate(isoDate, amount) {
  const [year, month, day] = isoDate.split('-').map(Number)
  const next = new Date(Date.UTC(year, month - 1, day + amount))
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`
}

export function buildMonthGrid(yearMonth) {
  const start = `${yearMonth}-01`
  if (!isIsoDate(start)) return []
  const firstOffset = weekdayMondayIndex(start)
  const gridStart = shiftIsoDate(start, -firstOffset)
  const cells = []
  for (let index = 0; index < 42; index += 1) {
    const date = shiftIsoDate(gridStart, index)
    cells.push({
      date,
      day: Number(date.slice(-2)),
      inMonth: date.startsWith(yearMonth),
    })
  }
  while (cells.length > 35 && cells.slice(-7).every((cell) => !cell.inMonth)) {
    cells.splice(-7, 7)
  }
  return cells
}

export function eventsOnDate(events, isoDate) {
  return (events || []).filter((event) => calendarDateForEvent(event) === isoDate)
}

export function monthStats(events, yearMonth) {
  const counts = { outage: 0, degraded: 0, maintenance: 0, recovery: 0 }
  for (const event of events || []) {
    const date = calendarDateForEvent(event)
    if (!date || !date.startsWith(yearMonth)) continue
    counts[eventKind(event)] += 1
  }
  return counts
}

export function monthStatsLabel(stats) {
  return [
    `${stats.outage} 条故障`,
    `${stats.degraded} 条降级`,
    `${stats.maintenance} 条维护`,
    `${stats.recovery} 条恢复`,
  ].join(' · ')
}

export function pickFeaturedEvent(events) {
  const list = events || []
  const active = list
    .filter((event) => event.active)
    .sort((left, right) => String(right.updatedAt || '').localeCompare(String(left.updatedAt || '')))
  if (active.length) return active[0]
  return [...list].sort((left, right) => String(right.startedAt || '').localeCompare(String(left.startedAt || '')))[0] || null
}

export function deriveOverallStatus(events) {
  const active = (events || []).filter((event) => event.active)
  if (!active.length) return 'operational'
  const ranked = active.map((event) => eventKind(event))
  if (ranked.includes('outage')) return 'outage'
  if (ranked.includes('maintenance')) return 'maintenance'
  if (ranked.includes('degraded')) return 'degraded'
  return 'unknown'
}

function textValue(value) {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object' && typeof value['#text'] === 'string') return value['#text']
  return ''
}

function normalizePhase(raw) {
  const phase = String(raw || '').toLowerCase()
  if (phase === 'resolved') return 'resolved'
  if (phase === 'monitoring' || phase === 'verifying') return 'monitoring'
  if (phase === 'identified') return 'identified'
  if (phase === 'maintenance' || phase === 'scheduled') return 'maintenance'
  return 'investigating'
}

function normalizeSeverity(raw) {
  const severity = String(raw || '').toLowerCase()
  if (severity === 'outage') return 'outage'
  if (severity === 'maintenance' || severity === 'scheduled') return 'maintenance'
  if (severity === 'disruption' || severity === 'degraded') return 'degraded'
  return severity || 'degraded'
}

function parseStatusHeader(description) {
  const statusMatch = description.match(/Status:\s*([A-Z_]+)/i)
  const severityMatch = description.match(/Severity:\s*([a-z]+)/i)
  const resolvedMatch = description.match(/Resolved:\s*([^\n]+? GMT)/i)
  return {
    phase: normalizePhase(statusMatch?.[1]),
    severity: normalizeSeverity(severityMatch?.[1]),
    resolvedAt: resolvedMatch ? new Date(resolvedMatch[1]) : null,
  }
}

function parseUpdates(description) {
  const updates = []
  const updatesSection = description.split(/Updates:\s*/i)[1] || ''
  const re = /([A-Za-z]{3},\s*\d{1,2}\s+[A-Za-z]{3}\s+\d{4}\s+\d{2}:\d{2}:\d{2}\s+GMT)\s+([A-Za-z_]+)\s+([\s\S]*?)(?=(?:[A-Za-z]{3},\s*\d{1,2}\s+[A-Za-z]{3}\s+\d{4}\s+\d{2}:\d{2}:\d{2}\s+GMT)|$)/g
  let match = re.exec(updatesSection)
  while (match) {
    const publishedAt = new Date(match[1])
    if (!Number.isNaN(publishedAt.getTime())) {
      updates.push({
        phase: normalizePhase(match[2]),
        text: match[3].trim(),
        publishedAt: publishedAt.toISOString(),
      })
    }
    match = re.exec(updatesSection)
  }
  return updates
}

function asArray(value) {
  if (!value) return []
  return Array.isArray(value) ? value : [value]
}

function normalizeFeedItem(item) {
  const parsedTitle = parseFeedTitle(textValue(item?.title))
  if (!parsedTitle || !isXaiGrokComponent(parsedTitle.component)) return null
  const guid = textValue(item?.guid) || textValue(item?.id)
  const link = textValue(item?.link)
  if (!guid || !link?.startsWith('https://')) return null
  const description = textValue(item?.description)
  const header = parseStatusHeader(description)
  const pubDate = new Date(textValue(item?.pubDate))
  const startedAt = Number.isNaN(pubDate.getTime()) ? null : pubDate
  const updates = parseUpdates(description)
  const resolvedAt = header.resolvedAt && !Number.isNaN(header.resolvedAt.getTime())
    ? header.resolvedAt
    : null
  const active = header.phase !== 'resolved'
  return {
    guid,
    component: parsedTitle.component,
    title: parsedTitle.title,
    link,
    severity: header.severity,
    phase: header.phase,
    active,
    startedAt,
    resolvedAt,
    updates,
    category: textValue(item?.category),
  }
}

function buildSchedule(startedAt, resolvedAt) {
  const from = startedAt ? toBeijingOffsetIso(startedAt) : ''
  const through = resolvedAt ? toBeijingOffsetIso(resolvedAt) : from
  if (!from) return null
  const fromDate = beijingDateFromTimestamp(from)
  const labelFrom = formatBeijingPostTime(from)
  const labelThrough = resolvedAt ? formatBeijingPostTime(toBeijingOffsetIso(resolvedAt)) : ''
  const compact = formatCompactDate(fromDate)
  const label = labelThrough && labelThrough !== labelFrom
    ? `北京时间 ${compact} ${labelFrom.split(' ').slice(1).join(' ')}–${labelThrough.split(' ').slice(1).join(' ')}`
    : `北京时间 ${labelFrom}`
  return { from, through, label }
}

function mergeFeedItems(items) {
  const byGuid = new Map()
  for (const item of items) {
    const bucket = byGuid.get(item.guid) || {
      items: [],
    }
    bucket.items.push(item)
    byGuid.set(item.guid, bucket)
  }

  const events = []
  for (const [guid, bucket] of byGuid) {
    const rows = bucket.items
    const primary = rows[0]
    const components = [...new Set(rows.map((row) => row.component).filter(Boolean))].sort()
    const startedAt = rows
      .map((row) => row.startedAt)
      .filter(Boolean)
      .sort((left, right) => left - right)[0] || primary.startedAt
    const resolvedAt = rows
      .map((row) => row.resolvedAt)
      .filter(Boolean)
      .sort((left, right) => right - left)[0] || primary.resolvedAt
    const updates = rows
      .flatMap((row) => row.updates || [])
      .sort((left, right) => String(right.publishedAt || '').localeCompare(String(left.publishedAt || '')))
    const uniqueUpdates = []
    const seen = new Set()
    for (const update of updates) {
      const key = `${update.publishedAt}|${update.phase}|${update.text}`
      if (seen.has(key)) continue
      seen.add(key)
      uniqueUpdates.push({
        phase: update.phase,
        text: update.text,
        publishedAt: toBeijingOffsetIso(new Date(update.publishedAt)),
      })
    }
    const active = rows.some((row) => row.active)
    const phase = active ? (uniqueUpdates[0]?.phase || primary.phase) : 'resolved'
    const severity = normalizeSeverity(rows.find((row) => row.severity)?.severity || primary.severity)
    const sources = rows
      .map((row) => ({ component: row.component, url: row.link }))
      .sort((left, right) => left.component.localeCompare(right.component))
    const resolvedIso = resolvedAt ? toBeijingOffsetIso(resolvedAt) : null
    const startedIso = startedAt ? toBeijingOffsetIso(startedAt) : ''
    const updatedIso = uniqueUpdates[0]?.publishedAt || resolvedIso || startedIso
    events.push({
      id: guid,
      severity,
      phase,
      active,
      title: primary.title,
      components,
      startedAt: startedIso,
      resolvedAt: resolvedIso,
      updatedAt: updatedIso,
      schedule: buildSchedule(startedAt, resolvedAt),
      updates: uniqueUpdates,
      sources,
      url: primary.link,
    })
  }

  return events.sort((left, right) => String(right.startedAt || '').localeCompare(String(left.startedAt || '')))
}

export function parseGrokStatusFeed(xml) {
  if (typeof xml !== 'string' || !xml.trim()) return null
  let parsed
  try {
    parsed = xmlParser.parse(xml)
  } catch {
    return null
  }
  const items = asArray(parsed?.rss?.channel?.item)
  const rows = items.map(normalizeFeedItem).filter(Boolean)
  const events = mergeFeedItems(rows)
  if (!events.length) return null
  return {
    schemaVersion: 1,
    timezone: 'Asia/Shanghai',
    checkedAt: toBeijingOffsetIso(new Date()),
    overallStatus: deriveOverallStatus(events),
    count: events.length,
    events,
  }
}

function normalizeEvent(event) {
  if (!event || typeof event !== 'object' || typeof event.id !== 'string') return null
  const components = Array.isArray(event.components) ? event.components.filter((item) => typeof item === 'string') : []
  if (!components.length) return null
  const updates = Array.isArray(event.updates)
    ? event.updates
      .filter((update) => update && typeof update.text === 'string')
      .map((update) => ({
        phase: normalizePhase(update.phase),
        text: update.text,
        publishedAt: typeof update.publishedAt === 'string' ? update.publishedAt : '',
      }))
    : []
  const sources = Array.isArray(event.sources)
    ? event.sources
      .filter((source) => source && typeof source.url === 'string' && source.url.startsWith('https://'))
      .map((source) => ({
        component: typeof source.component === 'string' ? source.component : '',
        url: source.url,
      }))
    : []
  const severity = normalizeSeverity(event.severity)
  const active = Boolean(event.active)
  return {
    id: event.id,
    severity,
    phase: normalizePhase(event.phase),
    active,
    title: typeof event.title === 'string' ? event.title : 'Grok 状态事件',
    components,
    startedAt: typeof event.startedAt === 'string' ? event.startedAt : '',
    resolvedAt: typeof event.resolvedAt === 'string' ? event.resolvedAt : null,
    updatedAt: typeof event.updatedAt === 'string' ? event.updatedAt : '',
    schedule: event.schedule && typeof event.schedule === 'object'
      ? {
        from: typeof event.schedule.from === 'string' ? event.schedule.from : '',
        through: typeof event.schedule.through === 'string' ? event.schedule.through : '',
        label: typeof event.schedule.label === 'string' ? event.schedule.label : '',
      }
      : null,
    updates,
    sources,
    url: typeof event.url === 'string' && event.url.startsWith('https://') ? event.url : XAI_STATUS_PAGE_URL,
  }
}

export function parseGrokStatusPayload(raw) {
  if (!raw || typeof raw !== 'object' || raw.schemaVersion !== 1) return null
  if (!Array.isArray(raw.events)) return null
  const events = raw.events.map(normalizeEvent).filter(Boolean)
  const overallStatus = typeof raw.overallStatus === 'string'
    ? raw.overallStatus
    : deriveOverallStatus(events)
  return {
    schemaVersion: 1,
    timezone: 'Asia/Shanghai',
    checkedAt: typeof raw.checkedAt === 'string' ? raw.checkedAt : null,
    overallStatus,
    count: events.length,
    events,
  }
}

export function mergeGrokStatusSnapshots(base, update) {
  if (!update?.events?.length) return base?.events?.length ? base : null
  if (!base?.events?.length) return update
  const byId = new Map()
  for (const event of base.events) byId.set(event.id, event)
  for (const event of update.events) byId.set(event.id, event)
  const events = [...byId.values()].sort((left, right) => (
    String(right.startedAt || '').localeCompare(String(left.startedAt || ''))
  ))
  return {
    schemaVersion: 1,
    timezone: 'Asia/Shanghai',
    checkedAt: update.checkedAt || base.checkedAt || null,
    overallStatus: deriveOverallStatus(events),
    count: events.length,
    events,
  }
}

export function homeCardModel(snapshot, today = todayBeijing()) {
  const events = snapshot?.events || []
  const overall = OVERALL_META[snapshot?.overallStatus] || OVERALL_META.unknown
  const featured = pickFeaturedEvent(events)
  const date = featured ? calendarDateForEvent(featured) : null
  const latestUpdate = featured?.updates?.[0]
  return {
    overall,
    featured,
    date,
    kind: featured ? eventKind(featured) : overall.tone,
    kicker: featured ? eventKindLabel(featured) : overall.label,
    title: featured?.title || 'Grok 服务状态',
    quote: latestUpdate?.text || '查看 xAI 官方 status.x.ai 公布的故障、降级与恢复记录。',
    scheduleLabel: featured?.schedule?.label || '',
    sourceCheckedAt: snapshot?.checkedAt || null,
  }
}

export function homeStripHeadline(model, today = todayBeijing()) {
  if (!model?.featured) {
    return model?.overall?.label || '运行正常'
  }
  if (!model.date) return model.featured.title
  return model.date === today ? '今天' : formatCompactDate(model.date)
}

export function homeStripSubline(model) {
  if (!model?.featured) {
    return model?.overall?.label === '运行正常' ? '近期无 xAI Grok 公开故障' : ''
  }
  const schedule = String(model?.scheduleLabel || '').replace(/^北京时间\s*/, '').trim()
  if (schedule) return schedule
  const quote = String(model?.quote || '').trim()
  if (!quote) return ''
  return quote.length > 42 ? `${quote.slice(0, 42)}…` : quote
}