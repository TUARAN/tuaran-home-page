// IndexNow 的 D1 读写（Issue #891）。表结构见 migrations/0153_indexnow.sql。
import { INDEXNOW_RUN_STATUSES, normalizeIndexNowUrl } from './indexNow.mjs'

const STATE_BATCH = 100

export async function readIndexNowState(db) {
  const { results } = await db.prepare('SELECT url, lastmod FROM indexnow_url_state').all()
  return (results || []).map((row) => [row.url, row.lastmod || ''])
}

function clampText(value, max) {
  return String(value || '').slice(0, max)
}

function toCount(value) {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0
}

// 校验并整理一次运行的上报内容。返回 { run, submitted } 或 { error }。
export function normalizeIndexNowRun(body, now = Date.now()) {
  const id = clampText(body?.runId, 80).trim()
  const status = String(body?.status || '').trim()
  if (!id) return { error: 'MISSING_RUN_ID' }
  if (!INDEXNOW_RUN_STATUSES.includes(status)) return { error: 'INVALID_STATUS' }

  const submitted = status === 'submitted' && Array.isArray(body?.submitted)
    ? body.submitted
      .map((entry) => ({ url: normalizeIndexNowUrl(entry?.url), lastmod: clampText(entry?.lastmod, 40) }))
      .filter((entry) => entry.url)
    : []

  const sampleUrls = (Array.isArray(body?.sampleUrls) ? body.sampleUrls : [])
    .map(normalizeIndexNowUrl)
    .filter(Boolean)
    .slice(0, 20)

  return {
    run: {
      id,
      trigger: clampText(body?.trigger, 40),
      status,
      sitemapCount: toCount(body?.sitemapCount),
      candidateCount: toCount(body?.candidateCount),
      unreachableCount: toCount(body?.unreachableCount),
      submittedCount: submitted.length,
      httpStatus: toCount(body?.httpStatus),
      attempts: toCount(body?.attempts),
      responseExcerpt: clampText(body?.responseExcerpt, 500),
      error: clampText(body?.error, 500),
      sampleUrls,
      createdAt: now,
    },
    submitted,
  }
}

export async function recordIndexNowRun(db, { run, submitted }) {
  const statements = [
    db.prepare(
      `INSERT OR REPLACE INTO indexnow_runs
        (id, trigger, status, sitemap_count, candidate_count, unreachable_count, submitted_count,
         http_status, attempts, response_excerpt, error, sample_urls_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      run.id, run.trigger, run.status, run.sitemapCount, run.candidateCount, run.unreachableCount,
      run.submittedCount, run.httpStatus, run.attempts, run.responseExcerpt, run.error,
      JSON.stringify(run.sampleUrls), run.createdAt,
    ),
  ]
  const upsert = db.prepare(
    `INSERT INTO indexnow_url_state (url, lastmod, submitted_at, run_id) VALUES (?, ?, ?, ?)
     ON CONFLICT(url) DO UPDATE SET lastmod = excluded.lastmod, submitted_at = excluded.submitted_at, run_id = excluded.run_id`,
  )
  for (const entry of submitted) statements.push(upsert.bind(entry.url, entry.lastmod, run.createdAt, run.id))

  for (let index = 0; index < statements.length; index += STATE_BATCH) {
    await db.batch(statements.slice(index, index + STATE_BATCH))
  }
}

export async function listIndexNowRuns(db, limit = 20) {
  const [{ results }, totals] = await Promise.all([
    db.prepare(
      `SELECT id, trigger, status, sitemap_count, candidate_count, unreachable_count, submitted_count,
              http_status, attempts, response_excerpt, error, sample_urls_json, created_at
       FROM indexnow_runs ORDER BY created_at DESC LIMIT ?`,
    ).bind(limit).all(),
    db.prepare('SELECT COUNT(*) AS urls, MAX(submitted_at) AS last_submitted_at FROM indexnow_url_state').first(),
  ])
  return {
    runs: (results || []).map((row) => {
      let sampleUrls = []
      try { sampleUrls = JSON.parse(row.sample_urls_json || '[]') } catch { sampleUrls = [] }
      return {
        id: row.id,
        trigger: row.trigger,
        status: row.status,
        sitemapCount: row.sitemap_count,
        candidateCount: row.candidate_count,
        unreachableCount: row.unreachable_count,
        submittedCount: row.submitted_count,
        httpStatus: row.http_status,
        attempts: row.attempts,
        responseExcerpt: row.response_excerpt,
        error: row.error,
        sampleUrls,
        createdAt: row.created_at,
      }
    }),
    trackedUrls: totals?.urls || 0,
    lastSubmittedAt: totals?.last_submitted_at || 0,
  }
}
