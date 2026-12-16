import {
  FALLBACK_SNAPSHOT,
  XAI_STATUS_FEED_URL,
  mergeGrokStatusSnapshots,
  parseGrokStatusFeed,
} from '../../../lib/ai/grokStatus'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const LIVE_CACHE_SEC = 600
const STORE_TTL_SEC = 24 * 60 * 60
const FRESH_MS = 10 * 60 * 1000
const FETCH_TIMEOUT_MS = 12000
const RETRY_DELAY_MS = 600
const STORE_PATH = '/api/grok-status/__store'

let refreshTask = null

function jsonResponse(body, { status = 200, cacheControl = 'no-store' } = {}) {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': cacheControl,
    },
  })
}

function liveResponse(snapshot) {
  return jsonResponse({
    source: 'live',
    attribution: 'xAI',
    generatedAt: new Date().toISOString(),
    snapshot,
  }, {
    cacheControl: `public, s-maxage=${LIVE_CACHE_SEC}, stale-while-revalidate=${LIVE_CACHE_SEC}`,
  })
}

function fallbackResponse() {
  return jsonResponse({
    source: 'fallback',
    attribution: 'xAI',
    generatedAt: new Date().toISOString(),
    snapshot: FALLBACK_SNAPSHOT,
  })
}

function cacheStore() {
  return globalThis.caches?.default || null
}

function storeRequest(request) {
  return new Request(new URL(STORE_PATH, request.url), { method: 'GET' })
}

async function readStoredSnapshot(request) {
  const cache = cacheStore()
  if (!cache) return null
  try {
    const hit = await cache.match(storeRequest(request))
    if (!hit) return null
    const body = await hit.json()
    const snapshot = body?.snapshot
    const storedAt = Number(body?.storedAt)
    if (!snapshot?.events?.length || !Number.isFinite(storedAt)) return null
    return { snapshot, storedAt }
  } catch {
    return null
  }
}

async function writeStoredSnapshot(request, snapshot) {
  const cache = cacheStore()
  if (!cache) return
  try {
    await cache.put(storeRequest(request), new Response(JSON.stringify({
      storedAt: Date.now(),
      snapshot,
    }), {
      headers: {
        'content-type': 'application/json',
        'cache-control': `public, max-age=${STORE_TTL_SEC}`,
      },
    }))
  } catch {
    // Local Next.js has no Cache API.
  }
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

async function fetchFeedOnce() {
  const response = await fetch(XAI_STATUS_FEED_URL, {
    method: 'GET',
    headers: {
      accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      'user-agent': '2aran-grok-status/1.0 (+https://2aran.com/grok-status)',
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })
  if (!response.ok) return null
  const xml = await response.text()
  return parseGrokStatusFeed(xml)
}

async function fetchParsed() {
  let parsed = await fetchFeedOnce()
  if (parsed?.events?.length) return parsed
  await sleep(RETRY_DELAY_MS)
  parsed = await fetchFeedOnce()
  if (!parsed?.events?.length) return null
  return parsed
}

async function refreshSnapshot(request, stored) {
  const fresh = await fetchParsed()
  if (fresh) {
    const merged = mergeGrokStatusSnapshots(stored?.snapshot, fresh) || fresh
    await writeStoredSnapshot(request, merged)
    return merged
  }
  return stored?.snapshot?.events?.length ? stored.snapshot : null
}

export async function GET(request) {
  const stored = await readStoredSnapshot(request)
  try {
    if (stored && Date.now() - stored.storedAt < FRESH_MS) {
      return liveResponse(stored.snapshot)
    }

    if (!refreshTask) {
      refreshTask = refreshSnapshot(request, stored).finally(() => {
        refreshTask = null
      })
    }
    const snapshot = await refreshTask
    if (snapshot?.events?.length) return liveResponse(snapshot)
  } catch {
    if (stored?.snapshot?.events?.length) return liveResponse(stored.snapshot)
  }
  return fallbackResponse()
}