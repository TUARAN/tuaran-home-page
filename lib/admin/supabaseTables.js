import { checkSupabaseHealth, getSupabaseConfig } from '../supabase/health.js'

const TABLE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/
const SENSITIVE_COLUMN = /token|secret|password|digest|hash|api.?key/i

export function readSupabaseSecret(env = {}) {
  return String(env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
}

function schemasOf(spec) {
  return spec?.definitions || spec?.components?.schemas || {}
}

export function parseSupabaseOpenApi(spec) {
  const schemas = schemasOf(spec)
  return Object.keys(spec?.paths || {})
    .filter((path) => path.startsWith('/') && !path.includes('{') && !path.startsWith('/rpc/'))
    .map((path) => path.slice(1))
    .filter((name) => TABLE_NAME.test(name))
    .map((name) => {
      const properties = schemas[name]?.properties || {}
      return {
        name,
        columns: Object.entries(properties).map(([column, meta]) => ({
          name: column,
          type: meta?.format || meta?.type || '',
        })),
      }
    })
}

export function parseContentRange(header) {
  const match = /\/(\d+|\*)$/.exec(String(header || ''))
  if (!match || match[1] === '*') return null
  return Number(match[1])
}

export function previewCell(column, value) {
  if (value == null) return null
  if (SENSITIVE_COLUMN.test(column)) return '已隐藏'
  if (typeof value === 'string') return value.length > 160 ? `${value.slice(0, 160)}…` : value
  if (typeof value === 'object') {
    const text = JSON.stringify(value)
    return text.length > 160 ? `${text.slice(0, 160)}…` : text
  }
  return value
}

export function previewRows(rows) {
  return (Array.isArray(rows) ? rows : []).slice(0, 8).map((row) => {
    const next = {}
    for (const [column, value] of Object.entries(row || {})) next[column] = previewCell(column, value)
    return next
  })
}

function secretHeaders(secret) {
  return {
    apikey: secret,
    Authorization: `Bearer ${secret}`,
  }
}

async function readJson(response) {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export async function loadSupabaseSnapshot(env, fetcher = fetch) {
  const health = await checkSupabaseHealth(env, fetcher)
  const secret = readSupabaseSecret(env)
  const config = (() => {
    try {
      return getSupabaseConfig(env)
    } catch {
      return null
    }
  })()
  const base = {
    generatedAt: Date.now(),
    health,
    tablesStatus: secret ? 'ready' : 'secret_missing',
    tables: [],
    authUsers: null,
  }
  if (!secret || !config) return base

  try {
    const response = await fetcher(`${config.url}/rest/v1/`, {
      headers: { ...secretHeaders(secret), Accept: 'application/openapi+json' },
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    })
    if (!response.ok) {
      return { ...base, tablesStatus: 'error', error: `HTTP_${response.status}` }
    }
    const tables = parseSupabaseOpenApi(await readJson(response))
    const authUsers = await loadAuthUsers(config, secret, fetcher)
    return { ...base, tables, authUsers }
  } catch {
    return { ...base, tablesStatus: 'error', error: 'SUPABASE_TABLES_FAILED' }
  }
}

async function loadAuthUsers(config, secret, fetcher) {
  try {
    const response = await fetcher(`${config.url}/auth/v1/admin/users?page=1&per_page=20`, {
      headers: secretHeaders(secret),
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    })
    if (!response.ok) return { status: 'error', httpStatus: response.status, users: [] }
    const body = await readJson(response)
    const users = (Array.isArray(body?.users) ? body.users : []).slice(0, 20).map((user) => ({
      id: user.id || '',
      email: user.email || '',
      createdAt: user.created_at || null,
      emailConfirmedAt: user.email_confirmed_at || null,
      lastSignInAt: user.last_sign_in_at || null,
    }))
    return { status: 'ok', users }
  } catch {
    return { status: 'error', users: [] }
  }
}

export async function loadSupabaseTable(env, table, fetcher = fetch) {
  if (!TABLE_NAME.test(String(table || ''))) throw new Error('TABLE_NAME')
  const secret = readSupabaseSecret(env)
  const config = getSupabaseConfig(env)
  if (!secret || !config) {
    const error = new Error('SECRET_MISSING')
    error.code = 'SECRET_MISSING'
    throw error
  }
  const response = await fetcher(`${config.url}/rest/v1/${table}?select=*&limit=8`, {
    headers: {
      ...secretHeaders(secret),
      Prefer: 'count=exact',
      Range: '0-7',
    },
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  })
  if (!response.ok) {
    const error = new Error(`HTTP_${response.status}`)
    error.code = 'TABLE_READ_FAILED'
    throw error
  }
  const rows = previewRows(await readJson(response))
  const columns = rows[0] ? Object.keys(rows[0]) : []
  return {
    name: table,
    count: parseContentRange(response.headers.get('content-range')),
    columns,
    rows,
  }
}
