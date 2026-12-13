// 从 Search Console 与 Bing Webmaster 拉取只读数据（Issue #900）。
import {
  GSC_SCOPE,
  GSC_TOKEN_URL,
  bingEndpoint,
  buildGscQuery,
  gscQueryUrl,
  parseBingIssues,
  parseBingPages,
  parseGscPages,
  searchWindow,
} from './searchFeedback.mjs'

const encoder = new TextEncoder()

function bytesToBase64Url(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function textToBase64Url(text) {
  return bytesToBase64Url(encoder.encode(text))
}

function pemToArrayBuffer(pem) {
  const body = String(pem || '').replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----/g, '').replace(/\s/g, '')
  const binary = atob(body)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes.buffer
}

export function readGscCredentials(raw) {
  const text = String(raw || '').trim()
  if (!text) return null
  let parsed
  try { parsed = JSON.parse(text) } catch { return { error: 'GSC_CREDENTIALS_INVALID' } }
  const clientEmail = String(parsed.client_email || '').trim()
  const privateKey = String(parsed.private_key || '')
  if (!clientEmail || !privateKey.includes('BEGIN PRIVATE KEY')) return { error: 'GSC_CREDENTIALS_INVALID' }
  if (privateKey.includes('BEGIN RSA PRIVATE KEY')) return { error: 'GSC_CREDENTIALS_INVALID' }
  return { clientEmail, privateKey }
}

export async function signServiceAccountJwt(credentials, nowMs) {
  const header = textToBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const issuedAt = Math.floor(nowMs / 1000)
  const payload = textToBase64Url(JSON.stringify({
    iss: credentials.clientEmail,
    scope: GSC_SCOPE,
    aud: GSC_TOKEN_URL,
    iat: issuedAt,
    exp: issuedAt + 3600,
  }))
  const unsigned = `${header}.${payload}`
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(credentials.privateKey),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, encoder.encode(unsigned))
  return `${unsigned}.${bytesToBase64Url(new Uint8Array(signature))}`
}

async function readJson(response) {
  return response.json().catch(() => null)
}

export async function fetchGoogleAccessToken(credentials, fetchImpl, nowMs) {
  const assertion = await signServiceAccountJwt(credentials, nowMs)
  const response = await fetchImpl(GSC_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${encodeURIComponent(assertion)}`,
  })
  const payload = await readJson(response)
  if (!response.ok || !payload?.access_token) {
    throw new Error(`GSC_TOKEN_FAILED ${String(payload?.error_description || payload?.error || response.status).slice(0, 160)}`)
  }
  return payload.access_token
}

async function queryGscPages(token, siteUrl, window, fetchImpl) {
  const pages = []
  let startRow = 0
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetchImpl(gscQueryUrl(siteUrl), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(buildGscQuery(window, startRow)),
    })
    const payload = await readJson(response)
    if (!response.ok) {
      throw new Error(`GSC_QUERY_FAILED ${String(payload?.error?.message || response.status).slice(0, 180)}`)
    }
    pages.push(...parseGscPages(payload))
    const rawCount = payload?.rows?.length || 0
    if (rawCount < 25000) break
    startRow += 25000
  }
  return pages
}

async function fetchBing(method, siteUrl, apiKey, fetchImpl) {
  let response
  try {
    response = await fetchImpl(bingEndpoint(method, siteUrl, apiKey), { headers: { Accept: 'application/json' } })
  } catch {
    throw new Error(`BING_${method}_FAILED network`)
  }
  const payload = await readJson(response)
  if (!response.ok) {
    throw new Error(`BING_${method}_FAILED ${String(payload?.Message || payload?.message || response.status).slice(0, 160)}`)
  }
  return payload
}

function failed(source, window, error) {
  return { source, status: 'failed', error: String(error || '').slice(0, 240), pages: [], issues: [], window }
}

export async function pullSearchFeedback({ env = {}, fetchImpl = fetch, now = Date.now() } = {}) {
  const window = searchWindow(new Date(now))
  const results = []
  const gsc = readGscCredentials(env.GOOGLE_SEARCH_CONSOLE_CREDENTIALS)
  const gscSite = String(env.GOOGLE_SEARCH_CONSOLE_SITE || 'sc-domain:2aran.com').trim() || 'sc-domain:2aran.com'
  if (!gsc) results.push({ source: 'gsc', status: 'skipped', error: 'NOT_CONFIGURED', pages: [], issues: [], window })
  else if (gsc.error) results.push(failed('gsc', window, gsc.error))
  else {
    try {
      const token = await fetchGoogleAccessToken(gsc, fetchImpl, now)
      const pages = await queryGscPages(token, gscSite, window, fetchImpl)
      results.push({ source: 'gsc', status: 'ok', error: '', pages, issues: [], window })
    } catch (error) {
      results.push(failed('gsc', window, error?.message || error))
    }
  }

  const bingKey = String(env.BING_WEBMASTER_API_KEY || '').trim()
  const bingSite = String(env.BING_WEBMASTER_SITE || 'https://2aran.com/').trim() || 'https://2aran.com/'
  if (!bingKey) results.push({ source: 'bing', status: 'skipped', error: 'NOT_CONFIGURED', pages: [], issues: [], window })
  else {
    try {
      const [pagePayload, issuePayload] = await Promise.all([
        fetchBing('GetPageStats', bingSite, bingKey, fetchImpl),
        fetchBing('GetCrawlIssues', bingSite, bingKey, fetchImpl),
      ])
      results.push({
        source: 'bing',
        status: 'ok',
        error: '',
        pages: parseBingPages(pagePayload, window),
        issues: parseBingIssues(issuePayload),
        window,
      })
    } catch (error) {
      results.push(failed('bing', window, error?.message || error))
    }
  }
  return results
}
