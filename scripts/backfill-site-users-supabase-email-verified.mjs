#!/usr/bin/env node
/**
 * 可选：用 Supabase Auth Admin 把 email_confirmed_at 精确对齐到 D1 site_users。
 * 迁移 0149 已用「有登录记录的存量」兜底；本脚本适合日后校对或 secret 可用时重跑。
 *
 *   SUPABASE_SECRET_KEY=sb_secret_… npm run site-users:sync-supabase-email-verified -- --remote
 *   SUPABASE_SECRET_KEY=sb_secret_… npm run site-users:sync-supabase-email-verified -- --local
 */

import { spawnSync } from 'node:child_process'
import process from 'node:process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DATABASE_NAME = 'tuaran-me'

function supabaseOrigins() {
  try {
    const root = path.dirname(fileURLToPath(import.meta.url))
    const text = readFileSync(path.join(root, '..', 'wrangler.toml'), 'utf8')
    const url = text.match(/SUPABASE_URL\s*=\s*"([^"]+)"/)?.[1]?.replace(/\/$/, '')
    return { url }
  } catch {
    return { url: '' }
  }
}

async function listAllSupabaseUsers(url, secretKey) {
  const users = []
  let page = 1
  for (;;) {
    const response = await fetch(`${url}/auth/v1/admin/users?page=${page}&per_page=200`, {
      headers: {
        apikey: secretKey,
        Authorization: `Bearer ${secretKey}`,
      },
      signal: AbortSignal.timeout(30000),
    })
    if (!response.ok) {
      const body = await response.text().catch(() => '')
      throw new Error(`Supabase admin users ${response.status}: ${body.slice(0, 200)}`)
    }
    const data = await response.json()
    const batch = data?.users || []
    users.push(...batch)
    if (batch.length < 200) break
    page += 1
  }
  return users
}

function sqlString(value) {
  return `'${String(value || '').replaceAll("'", "''")}'`
}

function runWrangler(sql, target) {
  const flag = target === 'remote' ? '--remote' : '--local'
  const result = spawnSync(
    'npx',
    ['wrangler', 'd1', 'execute', DATABASE_NAME, flag, '--command', sql],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], cwd: path.dirname(fileURLToPath(import.meta.url)) + '/..' }
  )
  if (result.status !== 0) {
    process.stderr.write(result.stderr || result.stdout || 'wrangler 执行失败。\n')
    process.exit(result.status || 1)
  }
  return result.stdout
}

async function main() {
  const target = process.argv.includes('--local') ? 'local' : process.argv.includes('--remote') ? 'remote' : ''
  if (!target) {
    console.error('请明确传入 --remote 或 --local。')
    process.exit(1)
  }
  const secretKey = String(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  if (!secretKey) {
    console.error('需要 SUPABASE_SECRET_KEY（或 legacy SUPABASE_SERVICE_ROLE_KEY）。')
    process.exit(1)
  }
  const { url } = supabaseOrigins()
  if (!url) {
    console.error('无法在 wrangler.toml 解析 SUPABASE_URL。')
    process.exit(1)
  }

  const authUsers = await listAllSupabaseUsers(url, secretKey)
  const confirmed = authUsers.filter((u) => u.email_confirmed_at || u.confirmed_at)
  if (!confirmed.length) {
    console.log('Supabase 中没有已确认邮箱用户，无需写入 D1。')
    return
  }

  let updated = 0
  for (const user of confirmed) {
    const email = String(user.email || '').trim().toLowerCase()
    if (!email) continue
    const ts = Date.parse(user.email_confirmed_at || user.confirmed_at)
    if (!Number.isFinite(ts)) continue
    const sql = `UPDATE site_users
       SET email_verified_at = ${ts}
     WHERE lower(provider) IN ('email', 'supabase')
       AND lower(email) = ${sqlString(email)};`
    runWrangler(sql, target)
    updated += 1
  }
  console.log(`已按 Supabase 确认时间对齐 ${updated} 个邮箱（${target} D1）。`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})