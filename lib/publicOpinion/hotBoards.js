// 六个平台的公开热榜：来源定义、纯解析函数、名次归一化与「热度人物」聚合。
// 运行在 Edge（/api/public-opinion/collect 与 /api/public-opinion），不使用 Node-only API。

import { extractPersonNames } from './personExtraction.js'

const FETCH_TIMEOUT_MS = 15_000
const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
export const HOT_ON_BOARD_GRACE_SECONDS = 2 * 60 * 60

export const HOT_BOARDS = [
  {
    id: 'weibo',
    sourceId: 'weibo-hot',
    label: '微博热搜',
    shortLabel: '微博',
    boardUrl: 'https://s.weibo.com/top/summary',
    limit: 50,
    tagLabels: { 热: '热', 新: '新', 爆: '爆', 沸: '沸' },
    scope: '微博实时热搜榜公开词条、排名与热度值',
    collector: 'weibo.com/ajax/side/hotSearch',
    refresh: '每轮采集',
    compliance: '匿名只读公开榜页；仅存标题、排名、热度值与站内搜索链接',
  },
  {
    id: 'douyin',
    sourceId: 'douyin-hot',
    label: '抖音热榜',
    shortLabel: '抖音',
    boardUrl: 'https://www.douyin.com/hot',
    limit: 50,
    tagLabels: { 1: '新', 3: '热', 5: '爆' },
    scope: '抖音热榜公开词条与热度值',
    collector: 'iesdouyin.com 热榜接口',
    refresh: '每轮采集',
    compliance: '匿名只读公开榜单；仅存词条、排名、热度值与站内搜索链接',
  },
  {
    id: 'baidu',
    sourceId: 'baidu-hot',
    label: '百度热搜',
    shortLabel: '百度',
    boardUrl: 'https://top.baidu.com/board?tab=realtime',
    limit: 50,
    tagLabels: { 1: '新', 2: '热', 3: '爆' },
    scope: '百度热搜实时榜公开词条与热搜指数',
    collector: 'top.baidu.com/board 内嵌榜单数据',
    refresh: '每轮采集',
    compliance: '匿名只读公开榜页；仅存词条、排名、热搜指数与百度搜索链接',
  },
  {
    id: 'zhihu',
    sourceId: 'zhihu-hot',
    label: '知乎热榜',
    shortLabel: '知乎',
    boardUrl: 'https://www.zhihu.com/billboard',
    limit: 30,
    scope: '知乎热榜公开问题、排名与热度值',
    collector: 'api.zhihu.com/topstory/hot-list',
    refresh: '每轮采集',
    compliance: '匿名只读公开接口；仅存问题标题、排名、热度值与问题链接',
  },
  {
    id: 'bilibili',
    sourceId: 'bilibili-hot',
    label: 'B站热搜',
    shortLabel: 'B站',
    boardUrl: 'https://search.bilibili.com/',
    limit: 15,
    scope: '哔哩哔哩公开热搜关键词与热度分',
    collector: 'api.bilibili.com 热搜接口',
    refresh: '每轮采集',
    compliance: '匿名只读公开接口；仅存关键词、排名、热度分与搜索链接',
  },
  {
    id: 'toutiao',
    sourceId: 'toutiao-hot',
    label: '今日头条热榜',
    shortLabel: '头条',
    boardUrl: 'https://www.toutiao.com/hot-event/',
    limit: 50,
    scope: '今日头条热榜公开标题与热度值',
    collector: 'toutiao.com/hot-event/hot-board',
    refresh: '每轮采集',
    compliance: '匿名只读公开接口；仅存标题、排名、热度值与话题链接',
  },
]

export const HOT_SOURCE_CONNECTORS = HOT_BOARDS.map((board) => ({
  id: board.sourceId,
  label: board.label,
  scope: board.scope,
  collector: board.collector,
  refresh: board.refresh,
  compliance: board.compliance,
}))

const BOARD_MAP = Object.fromEntries(HOT_BOARDS.map((board) => [board.id, board]))

export function getHotBoard(boardId) {
  return BOARD_MAP[boardId] || null
}

export function cleanHotTitle(value, maxLength = 160) {
  return String(value || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, '')
    .replace(/^#|#$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
}

// 名次折算为榜内 0–100 分位分：第 1 名 100，末位 0。
// 平台原始热度量纲相差两个数量级（微博百万级、知乎千万级），只用于展示，不参与跨平台计算。
export function normalizeHotHeat(rank, total) {
  const position = Number(rank)
  const count = Number(total)
  if (!Number.isFinite(position) || !Number.isFinite(count) || position < 1 || count < 1) return 0
  if (count === 1) return 100
  const clamped = Math.min(position, count)
  return Math.round(((count - clamped) / (count - 1)) * 100)
}

export function hotItemKey(boardId, title) {
  const normalized = `${boardId}:${String(title || '').replace(/\s+/g, '').toLowerCase()}`
  let hash = 2166136261
  for (let index = 0; index < normalized.length; index += 1) {
    hash ^= normalized.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return `hot_${(hash >>> 0).toString(16).padStart(8, '0')}`
}

function parseCompactNumber(text) {
  const match = String(text || '').match(/([\d.]+)\s*(万|亿)?/)
  if (!match) return 0
  const base = Number(match[1])
  if (!Number.isFinite(base)) return 0
  if (match[2] === '亿') return Math.round(base * 100_000_000)
  if (match[2] === '万') return Math.round(base * 10_000)
  return Math.round(base)
}

function dedupeHotItems(items, limit) {
  const seen = new Set()
  const result = []
  for (const item of items) {
    const title = cleanHotTitle(item.title)
    if (!title || seen.has(title)) continue
    seen.add(title)
    result.push({ ...item, title })
    if (result.length >= limit) break
  }
  return result.map((item, index) => ({ ...item, rank: index + 1 }))
}

export function parseWeiboHotSearch(payload, limit = 50) {
  const rows = payload?.data?.realtime
  if (!Array.isArray(rows)) return []
  const ordered = rows
    .filter((row) => row?.word && Number(row.num) > 0)
    .map((row, index) => ({ row, order: Number(row.realpos) > 0 ? Number(row.realpos) : index + 1000 }))
    .sort((left, right) => left.order - right.order)
  return dedupeHotItems(
    ordered.map(({ row }) => {
      const title = String(row.word)
      return {
        title,
        url: `https://s.weibo.com/weibo?q=${encodeURIComponent(title)}`,
        heatRaw: Number(row.num) || 0,
        tag: String(row.label_name || ''),
      }
    }),
    limit,
  )
}

export function parseBaiduHotSearch(html, limit = 50) {
  const text = String(html || '')
  const match = text.match(/<!--s-data:([\s\S]*?)-->/)
  if (!match) return []
  let payload
  try {
    payload = JSON.parse(match[1])
  } catch {
    return []
  }
  const cards = payload?.data?.cards || []
  const rankList = cards.find((card) => card?.component === 'rankList')
  const content = Array.isArray(rankList?.content) ? rankList.content : []
  const tagMap = { 1: '新', 2: '热', 3: '爆' }
  return dedupeHotItems(
    content
      .filter((item) => item && !item.isTop && (item.word || item.query))
      .map((item) => ({
        title: String(item.word || item.query),
        url: String(item.rawUrl || item.appUrl || item.url || ''),
        heatRaw: Number(item.hotScore) || 0,
        tag: tagMap[String(item.hotTag || '')] || '',
      })),
    limit,
  )
}

export function parseZhihuHotList(payload, limit = 30) {
  const rows = payload?.data
  if (!Array.isArray(rows)) return []
  return dedupeHotItems(
    rows
      .filter((row) => row?.target?.title)
      .map((row) => {
        const target = row.target
        let url = String(target.url || '')
        if (target.type === 'question' && target.id) {
          url = `https://www.zhihu.com/question/${target.id}`
        } else if (String(target.type || '').includes('article') && target.id) {
          url = `https://zhuanlan.zhihu.com/p/${target.id}`
        } else {
          url = url.replace('https://api.zhihu.com/', 'https://www.zhihu.com/')
        }
        return {
          title: String(target.title),
          url,
          heatRaw: parseCompactNumber(row.detail_text),
          tag: '',
        }
      }),
    limit,
  )
}

export function parseDouyinHotList(payload, limit = 50) {
  const rows = payload?.word_list
  if (!Array.isArray(rows)) return []
  const tagMap = { 1: '新', 3: '热', 5: '爆' }
  return dedupeHotItems(
    rows
      .filter((row) => row?.word)
      .map((row) => ({
        title: String(row.word),
        url: `https://www.douyin.com/search/${encodeURIComponent(String(row.word))}`,
        heatRaw: Number(row.hot_value) || 0,
        tag: tagMap[String(row.label ?? '')] || '',
      })),
    limit,
  )
}

export function parseBilibiliHotSearch(payload, limit = 15) {
  const rows = payload?.data?.trending?.list
  if (!Array.isArray(rows)) return []
  return dedupeHotItems(
    rows
      .filter((row) => row?.keyword)
      .map((row) => ({
        title: String(row.keyword),
        url: `https://search.bilibili.com/all?keyword=${encodeURIComponent(String(row.keyword))}`,
        heatRaw: Number(row.heat_score) || 0,
        tag: '',
      })),
    limit,
  )
}

export function parseToutiaoHotBoard(payload, limit = 50) {
  const rows = payload?.data
  if (!Array.isArray(rows)) return []
  return dedupeHotItems(
    rows
      .filter((row) => row?.Title)
      .map((row) => ({
        title: String(row.Title),
        url: row.ClusterIdStr
          ? `https://www.toutiao.com/trending/${row.ClusterIdStr}/`
          : String(row.Url || '').split('?')[0],
        heatRaw: Number(row.HotValue) || 0,
        tag: '',
      })),
    limit,
  )
}

const BOARD_REQUESTS = {
  weibo: {
    url: 'https://weibo.com/ajax/side/hotSearch',
    headers: { accept: 'application/json, text/plain, */*', referer: 'https://weibo.com/' },
    parse: (body) => parseWeiboHotSearch(JSON.parse(body)),
  },
  douyin: {
    url: 'https://www.iesdouyin.com/web/api/v2/hotsearch/billboard/word/',
    headers: { accept: 'application/json, text/plain, */*', referer: 'https://www.douyin.com/' },
    parse: (body) => parseDouyinHotList(JSON.parse(body)),
  },
  baidu: {
    url: 'https://top.baidu.com/board?tab=realtime',
    headers: { accept: 'text/html,application/xhtml+xml' },
    parse: (body) => parseBaiduHotSearch(body),
  },
  zhihu: {
    url: 'https://api.zhihu.com/topstory/hot-list?limit=30',
    headers: { accept: 'application/json, text/plain, */*', referer: 'https://www.zhihu.com/billboard' },
    parse: (body) => parseZhihuHotList(JSON.parse(body)),
  },
  bilibili: {
    url: 'https://api.bilibili.com/x/web-interface/search/square?limit=15',
    headers: { accept: 'application/json, text/plain, */*', referer: 'https://search.bilibili.com/' },
    parse: (body) => parseBilibiliHotSearch(JSON.parse(body)),
  },
  toutiao: {
    url: 'https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc',
    headers: { accept: 'application/json, text/plain, */*', referer: 'https://www.toutiao.com/' },
    parse: (body) => parseToutiaoHotBoard(JSON.parse(body)),
  },
}

export async function fetchHotBoardItems(boardId) {
  const board = BOARD_MAP[boardId]
  const request = BOARD_REQUESTS[boardId]
  if (!board || !request) return []
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const response = await fetch(request.url, {
      headers: {
        'user-agent': BROWSER_UA,
        'accept-language': 'zh-CN,zh;q=0.9',
        ...request.headers,
      },
      signal: controller.signal,
    })
    if (!response.ok) {
      throw new Error(`${board.label} returned ${response.status}`)
    }
    const items = request.parse(await response.text())
    return items.slice(0, board.limit).map((item) => ({
      boardId,
      sourceId: board.sourceId,
      title: item.title,
      url: item.url,
      rank: item.rank,
      heatRaw: item.heatRaw,
      tag: item.tag,
      people: extractPersonNames(item.title),
    }))
  } finally {
    clearTimeout(timeout)
  }
}

export function getShanghaiDayStartSeconds(nowMs = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(nowMs))
  const part = (type) => Number(parts.find((item) => item.type === type)?.value || 0)
  const dayStartUtcMs = Date.UTC(part('year'), part('month') - 1, part('day')) - 8 * 60 * 60 * 1000
  return Math.floor(dayStartUtcMs / 1000)
}

function parsePeopleCell(value) {
  if (Array.isArray(value)) return value.filter(Boolean)
  try {
    const parsed = JSON.parse(value || '[]')
    return Array.isArray(parsed) ? parsed.filter(Boolean) : []
  } catch {
    return []
  }
}

export function mapHotEntryRow(row, lastCollectAt = 0) {
  const prevRank = Number(row.prev_rank || 0)
  const rank = Number(row.rank || 0)
  return {
    key: row.item_key,
    boardId: row.board_id,
    sourceId: row.source_id,
    title: row.title,
    url: row.url,
    rank,
    heatRaw: Number(row.heat_raw || 0),
    heatNorm: Number(row.heat_norm || 0),
    tag: row.tag || '',
    people: parsePeopleCell(row.people),
    firstSeenAt: Number(row.first_seen_at || 0),
    lastSeenAt: Number(row.last_seen_at || 0),
    peakRank: Number(row.peak_rank || rank),
    prevRank,
    appearCount: Number(row.appear_count || 1),
    onBoard: lastCollectAt > 0 ? lastCollectAt - Number(row.last_seen_at || 0) <= HOT_ON_BOARD_GRACE_SECONDS : true,
    isNew: Number(row.appear_count || 1) <= 1,
    delta: prevRank > 0 ? prevRank - rank : null,
  }
}

export function buildHotBoardsPayload(rows = [], lastCollectAt = 0) {
  const entries = rows.map((row) => mapHotEntryRow(row, lastCollectAt))
  return HOT_BOARDS.map((board) => {
    const items = entries
      .filter((entry) => entry.boardId === board.id)
      .sort((left, right) => Number(right.onBoard) - Number(left.onBoard) || left.rank - right.rank)
    return {
      id: board.id,
      sourceId: board.sourceId,
      label: board.label,
      shortLabel: board.shortLabel,
      boardUrl: board.boardUrl,
      items,
      onBoardCount: items.filter((item) => item.onBoard).length,
      updatedAt: items.reduce((latest, item) => Math.max(latest, item.lastSeenAt), 0),
    }
  }).filter((board) => board.items.length > 0)
}

// 「今日热度人物」：把同一人跨平台出现的条目合并。
// 指数 0–100 = 各条榜内名次分之和 + 跨平台共振加分（每多一个平台 +20），封顶 100。
export function buildHotPeopleRanking(rows = [], { dayStart = 0, limit = 30 } = {}) {
  const index = new Map()
  for (const row of rows) {
    const lastSeenAt = Number(row.last_seen_at || 0)
    if (dayStart > 0 && lastSeenAt < dayStart) continue
    const names = parsePeopleCell(row.people)
    if (!names.length) continue
    const board = BOARD_MAP[row.board_id]
    const heatNorm = Number(row.heat_norm || 0)
    const rank = Number(row.rank || 0)
    for (const name of names) {
      let person = index.get(name)
      if (!person) {
        person = { name, score: 0, boards: new Map(), bestRank: 0, maxHeatNorm: 0, titles: [], firstSeenAt: 0, lastSeenAt: 0 }
        index.set(name, person)
      }
      person.score += heatNorm
      person.maxHeatNorm = Math.max(person.maxHeatNorm, heatNorm)
      person.bestRank = person.bestRank > 0 ? Math.min(person.bestRank, rank) : rank
      person.firstSeenAt = person.firstSeenAt > 0 ? Math.min(person.firstSeenAt, lastSeenAt) : lastSeenAt
      person.lastSeenAt = Math.max(person.lastSeenAt, lastSeenAt)
      if (!person.boards.has(row.board_id)) {
        person.boards.set(row.board_id, { id: row.board_id, label: board?.shortLabel || row.board_id, bestRank: rank })
      } else {
        const current = person.boards.get(row.board_id)
        current.bestRank = Math.min(current.bestRank, rank)
      }
      person.titles.push({
        title: row.title,
        url: row.url,
        boardId: row.board_id,
        boardLabel: board?.shortLabel || row.board_id,
        rank,
        heatNorm,
      })
    }
  }
  return [...index.values()]
    .map((person) => {
      const boards = [...person.boards.values()].sort((left, right) => left.bestRank - right.bestRank)
      const score = Math.min(100, Math.round(person.score + Math.max(0, boards.length - 1) * 20))
      return {
        name: person.name,
        score,
        boardCount: boards.length,
        boards,
        bestRank: person.bestRank,
        maxHeatNorm: person.maxHeatNorm,
        titles: person.titles.sort((left, right) => right.heatNorm - left.heatNorm).slice(0, 4),
        firstSeenAt: person.firstSeenAt,
        lastSeenAt: person.lastSeenAt,
      }
    })
    .sort(
      (left, right) =>
        right.score - left.score ||
        right.boardCount - left.boardCount ||
        left.bestRank - right.bestRank ||
        right.maxHeatNorm - left.maxHeatNorm,
    )
    .slice(0, limit)
}
