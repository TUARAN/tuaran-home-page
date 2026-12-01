#!/usr/bin/env node
/**
 * Push 2aran Supabase Auth email templates (Chinese copy) via Management API.
 *
 * Usage:
 *   SUPABASE_ACCESS_TOKEN=sbp_... npm run supabase:auth-email-templates:sync
 *
 * Optional: SUPABASE_PROJECT_REF (default from wrangler.toml SUPABASE_URL)
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import {
  SUPABASE_AUTH_EMAIL_TEMPLATE_KEYS,
  SUPABASE_AUTH_EMAIL_TEMPLATE_PATCH,
} from '../lib/supabase/authEmailTemplates.js'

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

function templatesMatchRemote(current) {
  for (const key of SUPABASE_AUTH_EMAIL_TEMPLATE_KEYS) {
    const local = SUPABASE_AUTH_EMAIL_TEMPLATE_PATCH[key]
    const remote = String(current?.[key] || '')
    if (local !== remote) return false
  }
  return true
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
  if (templatesMatchRemote(before)) {
    console.log(`Project ${ref}: auth email templates already match repo.`)
    return
  }

  const after = await mgmt(`/projects/${ref}/config/auth`, {
    token,
    method: 'PATCH',
    body: SUPABASE_AUTH_EMAIL_TEMPLATE_PATCH,
  })

  console.log(`Project ${ref}: updated auth email templates.`)
  for (const key of SUPABASE_AUTH_EMAIL_TEMPLATE_KEYS) {
    if (key.startsWith('mailer_subjects_')) {
      console.log(`${key}: ${after[key]}`)
    }
  }
}

main().catch((error) => {
  console.error(error.message || error)
  process.exit(1)
})