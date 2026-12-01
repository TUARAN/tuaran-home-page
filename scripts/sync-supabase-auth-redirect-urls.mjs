#!/usr/bin/env node
/**
 * Merge 2aran Auth redirect URLs into the hosted Supabase project via Management API.
 *
 * Usage:
 *   SUPABASE_ACCESS_TOKEN=sbp_... npm run supabase:auth-redirects:sync
 *
 * Optional: SUPABASE_PROJECT_REF (default xyslkdmevmddwzacrzvn from wrangler.toml)
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REQUIRED_REDIRECTS = [
  'https://2aran.com/login?emailConfirmed=1',
  'https://2aran.com/reset-password',
  'http://localhost:3000/login?emailConfirmed=1',
  'http://localhost:3000/reset-password',
]

const DEFAULT_SITE_URL = 'https://2aran.com'

function projectRefFromWrangler() {
  try {
    const root = path.dirname(fileURLToPath(import.meta.url))
    const wranglerPath = path.join(root, '..', 'wrangler.toml')
    const text = readFileSync(wranglerPath, 'utf8')
    const match = text.match(/SUPABASE_URL\s*=\s*"https:\/\/([^.]+)\.supabase\.co"/)
    return match?.[1] || ''
  } catch {
    return ''
  }
}

function parseAllowList(value) {
  return String(value || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
}

function mergeAllowList(current, required) {
  const merged = [...current]
  for (const url of required) {
    if (!merged.includes(url)) merged.push(url)
  }
  return merged
}

async function mgmt(pathname, { token, method = 'GET', body } = {}) {
  const response = await fetch(`https://api.supabase.com/v1${pathname}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const message = data?.message || data?.error || response.statusText
    throw new Error(`${method} ${pathname} failed (${response.status}): ${message}`)
  }
  return data
}

async function main() {
  const token = String(process.env.SUPABASE_ACCESS_TOKEN || '').trim()
  if (!token) {
    console.error('Missing SUPABASE_ACCESS_TOKEN. Create one at https://supabase.com/dashboard/account/tokens')
    process.exit(1)
  }
  const ref = String(process.env.SUPABASE_PROJECT_REF || projectRefFromWrangler() || '').trim()
  if (!ref) {
    console.error('Missing SUPABASE_PROJECT_REF and could not read it from wrangler.toml')
    process.exit(1)
  }

  const before = await mgmt(`/projects/${ref}/config/auth`, { token })
  const current = parseAllowList(before.uri_allow_list)
  const next = mergeAllowList(current, REQUIRED_REDIRECTS)
  const siteUrl = before.site_url || DEFAULT_SITE_URL

  if (next.length === current.length && siteUrl === (before.site_url || DEFAULT_SITE_URL)) {
    console.log(`Project ${ref}: redirect allow list already includes required URLs.`)
    console.log(next.join('\n'))
    return
  }

  const after = await mgmt(`/projects/${ref}/config/auth`, {
    token,
    method: 'PATCH',
    body: {
      site_url: siteUrl || DEFAULT_SITE_URL,
      uri_allow_list: next.join(','),
    },
  })

  console.log(`Project ${ref}: updated Auth URL configuration.`)
  console.log('site_url:', after.site_url)
  console.log('uri_allow_list:')
  for (const url of parseAllowList(after.uri_allow_list)) {
    console.log(`  - ${url}`)
  }
}

main().catch((error) => {
  console.error(error.message || error)
  process.exit(1)
})