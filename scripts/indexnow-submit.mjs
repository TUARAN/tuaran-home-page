#!/usr/bin/env node
// IndexNow 增量通知（Issue #891），由 .github/workflows/indexnow.yml 调用。
// 1. 抓线上 sitemap；2. 从 /api/automation/indexnow 读上次提交状态；3. 挑出新增或 lastmod 变化的 URL；
// 4. 逐个确认返回 200；5. 一次 POST 给 IndexNow，429 / 5xx 退避重试；6. 把运行结果写回 D1。
// 提交失败时不写 URL 状态，下一轮会重新挑出来。
//
// 用法：INDEXNOW_SECRET=... node scripts/indexnow-submit.mjs [--dry-run] [--trigger=manual]
import {
  INDEXNOW_ENDPOINT,
  INDEXNOW_MAX_URLS_PER_RUN,
  INDEXNOW_SITE_ORIGIN,
  buildIndexNowPayload,
  isIndexNowAccepted,
  isIndexNowRetryable,
  parseSitemapEntries,
  selectChangedEntries,
} from '../lib/seo/indexNow.mjs'

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run') || process.env.INDEXNOW_DRY_RUN === 'true'
const trigger = (args.find((arg) => arg.startsWith('--trigger='))?.split('=')[1] || process.env.INDEXNOW_TRIGGER || 'manual').slice(0, 40)
const secret = String(process.env.INDEXNOW_SECRET || '').trim()
const stateEndpoint = process.env.INDEXNOW_STATE_ENDPOINT || `${INDEXNOW_SITE_ORIGIN}/api/automation/indexnow`
const sitemapUrl = process.env.INDEXNOW_SITEMAP_URL || `${INDEXNOW_SITE_ORIGIN}/sitemap.xml`
const runId = `indexnow-${process.env.GITHUB_RUN_ID || Date.now()}-${process.env.GITHUB_RUN_ATTEMPT || 1}`
const CHECK_CONCURRENCY = 8
const RETRY_DELAYS_MS = [5_000, 20_000, 60_000]
const USER_AGENT = '2aran-indexnow-bot/1.0 (+https://2aran.com)'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function fetchWithTimeout(url, options = {}, timeoutMs = 20_000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...options, signal: controller.signal, headers: { 'user-agent': USER_AGENT, ...options.headers } })
  } finally {
    clearTimeout(timer)
  }
}

async function readState() {
  const response = await fetchWithTimeout(stateEndpoint, { headers: { 'x-automation-alert-secret': secret } })
  const body = await response.json().catch(() => null)
  if (!response.ok || !body?.ok) throw new Error(`读取 IndexNow 状态失败：HTTP ${response.status} ${body?.error || ''}`.trim())
  return new Map(body.state)
}

async function reportRun(run) {
  if (dryRun) return
  const response = await fetchWithTimeout(stateEndpoint, {
    method: 'POST',
    headers: { 'x-automation-alert-secret': secret, 'content-type': 'application/json' },
    body: JSON.stringify({ runId, trigger, ...run }),
  })
  const body = await response.json().catch(() => null)
  if (!response.ok || !body?.ok) throw new Error(`写回运行记录失败：HTTP ${response.status} ${body?.error || ''}`.trim())
}

// 只推线上真实返回 200 的地址；重定向、404、超时都先跳过，下一轮再看。
async function filterReachable(entries) {
  const reachable = []
  const unreachable = []
  let cursor = 0
  async function worker() {
    while (cursor < entries.length) {
      const entry = entries[cursor++]
      let status = 0
      try {
        const response = await fetchWithTimeout(entry.url, { redirect: 'manual' }, 15_000)
        status = response.status
        await response.body?.cancel()
      } catch {
        status = 0
      }
      if (status === 200) reachable.push(entry)
      else unreachable.push({ ...entry, status })
    }
  }
  await Promise.all(Array.from({ length: CHECK_CONCURRENCY }, worker))
  return { reachable, unreachable }
}

async function submit(urls) {
  let lastStatus = 0
  let lastText = ''
  for (let attempt = 1; attempt <= RETRY_DELAYS_MS.length + 1; attempt += 1) {
    try {
      const response = await fetchWithTimeout(INDEXNOW_ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json; charset=utf-8' },
        body: JSON.stringify(buildIndexNowPayload(urls)),
      }, 30_000)
      lastStatus = response.status
      lastText = (await response.text().catch(() => '')).slice(0, 500)
    } catch (error) {
      lastStatus = 0
      lastText = String(error?.message || error).slice(0, 500)
    }
    if (isIndexNowAccepted(lastStatus)) return { ok: true, status: lastStatus, text: lastText, attempts: attempt }
    if (!isIndexNowRetryable(lastStatus) || attempt > RETRY_DELAYS_MS.length) {
      return { ok: false, status: lastStatus, text: lastText, attempts: attempt }
    }
    console.log(`IndexNow 返回 ${lastStatus}，${RETRY_DELAYS_MS[attempt - 1] / 1000}s 后第 ${attempt + 1} 次尝试`)
    await sleep(RETRY_DELAYS_MS[attempt - 1])
  }
  return { ok: false, status: lastStatus, text: lastText, attempts: RETRY_DELAYS_MS.length + 1 }
}

async function main() {
  if (!secret) throw new Error('缺少 INDEXNOW_SECRET（AUTOMATION_ALERT_SECRET 回退链）')

  const sitemapResponse = await fetchWithTimeout(sitemapUrl)
  if (!sitemapResponse.ok) throw new Error(`sitemap 返回 HTTP ${sitemapResponse.status}`)
  const entries = parseSitemapEntries(await sitemapResponse.text())
  if (!entries.length) throw new Error('sitemap 没有解析出任何本站 URL')

  const state = await readState()
  const changed = selectChangedEntries(entries, state)
  const candidates = changed.slice(0, INDEXNOW_MAX_URLS_PER_RUN)
  console.log(`sitemap ${entries.length} 条，已跟踪 ${state.size} 条，待推 ${changed.length} 条（本轮取 ${candidates.length} 条）`)

  const base = { sitemapCount: entries.length, candidateCount: candidates.length }
  if (!candidates.length) {
    await reportRun({ ...base, status: 'no_changes' })
    console.log('没有新增或变化的 URL')
    return
  }

  const { reachable, unreachable } = await filterReachable(candidates)
  for (const entry of unreachable.slice(0, 20)) console.log(`跳过 ${entry.url}（HTTP ${entry.status || '超时'}）`)
  const sampleUrls = reachable.slice(0, 20).map((entry) => entry.url)
  const counts = { ...base, unreachableCount: unreachable.length, sampleUrls }

  if (!reachable.length) {
    await reportRun({ ...counts, status: 'no_changes', error: '候选 URL 都没有返回 200' })
    console.log('候选 URL 都没有返回 200，本轮不提交')
    return
  }

  if (dryRun) {
    console.log(`[dry-run] 将提交 ${reachable.length} 条：`)
    for (const url of sampleUrls) console.log(`  ${url}`)
    return
  }

  const result = await submit(reachable.map((entry) => entry.url))
  await reportRun({
    ...counts,
    status: result.ok ? 'submitted' : 'failed',
    submitted: result.ok ? reachable : [],
    httpStatus: result.status,
    attempts: result.attempts,
    responseExcerpt: result.text,
    error: result.ok ? '' : `IndexNow HTTP ${result.status || '网络错误'}`,
  })
  if (!result.ok) throw new Error(`IndexNow 提交失败：HTTP ${result.status} ${result.text}`.trim())
  console.log(`已提交 ${reachable.length} 条，IndexNow 返回 HTTP ${result.status}（已接收，不代表已收录）`)
}

main().catch((error) => {
  console.error(`::error::${error?.message || error}`)
  process.exitCode = 1
})
