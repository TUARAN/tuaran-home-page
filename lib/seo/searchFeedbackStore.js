// 搜索效果的 D1 读写（Issue #900）。表结构见 migrations/0154_search_feedback.sql。
import { buildReviewTasks, planTaskWrites, presentDashboard } from './searchFeedback.mjs'

const BATCH = 80

function mapPage(row) {
  return {
    source: row.source,
    url: row.url,
    pageType: row.page_type,
    clicks: row.clicks,
    impressions: row.impressions,
    ctr: row.ctr,
    position: row.position,
  }
}

function mapIssue(row) {
  return {
    source: row.source,
    url: row.url,
    pageType: '',
    httpCode: row.http_code,
    mask: row.issue_mask,
    reasons: String(row.reasons || '').split('、').filter(Boolean),
  }
}

function mapTask(row) {
  let metrics = {}
  try { metrics = JSON.parse(row.metrics_json || '{}') } catch { metrics = {} }
  return {
    id: row.id,
    url: row.url,
    pageType: row.page_type,
    kind: row.kind,
    source: row.source,
    title: row.title,
    detail: row.detail,
    metrics,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapSync(row) {
  return {
    id: row.id,
    source: row.source,
    status: row.status,
    windowStart: row.window_start,
    windowEnd: row.window_end,
    pageCount: row.page_count,
    issueCount: row.issue_count,
    error: row.error,
    createdAt: row.created_at,
  }
}

async function runBatches(db, statements) {
  for (let index = 0; index < statements.length; index += BATCH) {
    await db.batch(statements.slice(index, index + BATCH))
  }
}

export async function listTaskStates(db) {
  const { results } = await db.prepare('SELECT id, status, created_at AS createdAt FROM search_feedback_tasks').all()
  return results || []
}

export async function saveSourceSnapshot(db, { source, pages, issues, window, status, error, now, taskWrites }) {
  const statements = [
    db.prepare(
      `INSERT INTO search_feedback_syncs
        (id, source, status, window_start, window_end, page_count, issue_count, error, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      `${source}-${now}`,
      source,
      status,
      window.startDate,
      window.endDate,
      pages.length,
      issues.length,
      String(error || '').slice(0, 240),
      now,
    ),
  ]
  if (status === 'ok') {
    statements.push(db.prepare('DELETE FROM search_feedback_pages WHERE source = ?').bind(source))
    statements.push(db.prepare('DELETE FROM search_feedback_issues WHERE source = ?').bind(source))
    for (const page of pages) {
      statements.push(db.prepare(
        `INSERT INTO search_feedback_pages
          (source, url, page_type, clicks, impressions, ctr, position, window_start, window_end, fetched_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        source, page.url, page.pageType, page.clicks, page.impressions, page.ctr, page.position,
        window.startDate, window.endDate, now,
      ))
    }
    for (const issue of issues) {
      statements.push(db.prepare(
        `INSERT INTO search_feedback_issues
          (source, url, http_code, issue_mask, reasons, fetched_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).bind(source, issue.url, issue.httpCode || 0, issue.mask || 0, (issue.reasons || []).join('、'), now))
    }
    for (const write of taskWrites) {
      const metrics = JSON.stringify(write.metrics || {})
      if (write.op === 'insert') {
        statements.push(db.prepare(
          `INSERT INTO search_feedback_tasks
            (id, url, page_type, kind, source, title, detail, metrics_json, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
        ).bind(
          write.id, write.url, write.pageType, write.kind, write.source, write.title, write.detail, metrics,
          write.createdAt, write.updatedAt,
        ))
      } else {
        statements.push(db.prepare(
          `UPDATE search_feedback_tasks
           SET page_type = ?, title = ?, detail = ?, metrics_json = ?, updated_at = ?
           WHERE id = ? AND status = 'pending'`,
        ).bind(write.pageType, write.title, write.detail, metrics, write.updatedAt, write.id))
      }
    }
  }
  await runBatches(db, statements)
}

export async function applyFeedbackResult(db, result, now) {
  const existing = result.status === 'ok' ? await listTaskStates(db) : []
  const taskWrites = result.status === 'ok'
    ? planTaskWrites(existing, buildReviewTasks(result), now)
    : []
  await saveSourceSnapshot(db, { ...result, now, taskWrites })
  return { source: result.source, status: result.status, error: result.error, pageCount: result.pages.length, issueCount: result.issues.length }
}

export async function setTaskStatus(db, id, status, now) {
  const result = await db.prepare(
    `UPDATE search_feedback_tasks SET status = ?, updated_at = ? WHERE id = ? AND status = 'pending'`,
  ).bind(status, now, id).run()
  return { ok: Number(result?.meta?.changes || result?.changes || 0) > 0 }
}

export async function readSearchFeedback(db) {
  const [pages, issues, tasks, syncs] = await Promise.all([
    db.prepare('SELECT source, url, page_type, clicks, impressions, ctr, position FROM search_feedback_pages').all(),
    db.prepare('SELECT source, url, http_code, issue_mask, reasons FROM search_feedback_issues').all(),
    db.prepare(
      `SELECT id, url, page_type, kind, source, title, detail, metrics_json, status, created_at, updated_at
       FROM search_feedback_tasks
       ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, updated_at DESC
       LIMIT 80`,
    ).all(),
    db.prepare(
      `SELECT id, source, status, window_start, window_end, page_count, issue_count, error, created_at
       FROM search_feedback_syncs ORDER BY created_at DESC LIMIT 12`,
    ).all(),
  ])
  return presentDashboard({
    pages: (pages.results || []).map(mapPage),
    issues: (issues.results || []).map(mapIssue),
    tasks: (tasks.results || []).map(mapTask),
    syncs: (syncs.results || []).map(mapSync),
  })
}
