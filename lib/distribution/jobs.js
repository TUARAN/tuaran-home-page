import { distributionHistory } from './catchup.js'
import {
  getNextCatchupOrder as nextCatchupOrderInBatch,
  resolveCatchupBatchTarget,
  touchCatchupBatch,
  LEGACY_CATCHUP_BATCH_ID,
} from './catchupBatches.js'
// 分发任务台账：站长建任务，智能体凭一次性 token 领取、逐平台回报、收尾。
// 存储函数都接收 D1 binding（db），方便在 Edge 路由和测试里复用。

import { HARNESS_VERSION, RESULT_STATUS_LABELS } from './harness.js'
import { buildDistributionSourceLinks } from '../site/attribution.mjs'
import { DISTRIBUTION_AGENT_PLATFORM_IDS, DISTRIBUTION_SHORT_AGENT_PLATFORM_IDS } from './playbooks.js'
import {
  extractFirstPublishShortLinkFromMarkdown,
  finalizeDistributionMarkdown,
  prepareDistributionMarkdown,
} from './markdownPrep.js'
import { getAuthorIntroHtml } from '../site/authorIntroMarkdown.js'
import { summaryFromArticle } from '../site/articleSummary.js'
import { buildXArticlePaste } from './xArticlePrep.js'
import { absolutizeMarkdownUrls } from './taskPrompt.js'
import { buildRichArticleBodyPasteFromMarkdown, needsRichArticleBodyPaste } from './richArticleBodyPrep.js'
import { buildXhsLongArticlePasteFromMarkdown } from './xhsLongArticlePrep.js'
import { normalizeContentShape } from './shapes.js'
import { buildShortDistributionPrep } from './shortPrep.js'
import { groupDistributionJobsByArticle, presentArticleRecord } from './articleRecords.js'
import { filterDistributionProgress } from './progress.js'
import { executorAdvice, executorLabel, isFastModel, jobExecutors, normalizeExecutor } from './executors.js'
import { DISTRIBUTION_JOB_INVOKERS, inferInvokedBy, normalizeInvokedBy } from './invokers.js'
import { DISTRIBUTION_FILTER_STATUSES } from './status.js'
import { assertResultUrl, assertSkipReason, finishBlockers, executedPlatformIds, summarizeJobStatus, SUCCESS_RESULT_STATUSES } from './resultRules.js'
import { normalizeDistributionRetro, retroSignals } from './retro.js'

export const DISTRIBUTION_JOB_STATUSES = ['pending', 'claimed', 'paused', 'done', 'partial', 'failed', 'cancelled']

export class ActiveJobExistsError extends Error {
  constructor(job) {
    super('ACTIVE_JOB_EXISTS')
    this.name = 'ActiveJobExistsError'
    this.job = job
  }
}
export const DISTRIBUTION_RESULT_STATUSES = Object.keys(RESULT_STATUS_LABELS)
export const DISTRIBUTION_JOB_TOKEN_TTL_MS = 72 * 60 * 60 * 1000

const ACTIVE_STATUSES = ['pending', 'claimed']
const MAX_MARKDOWN = 400_000
const MAX_BODY_TEXT = 20_000
const MAX_ADMIN_NOTE = 2000
const JOB_ID = /^[0-9a-f-]{36}$/

function platformIdsForShape(shape, requested) {
  const pool = shape === 'short' ? DISTRIBUTION_SHORT_AGENT_PLATFORM_IDS : DISTRIBUTION_AGENT_PLATFORM_IDS
  const ids = Array.isArray(requested) ? requested : pool
  return pool.filter((id) => ids.includes(id))
}

function buildPlatformModes(platformIds, shape) {
  const mode = shape === 'short' ? 'short' : 'article'
  return Object.fromEntries(platformIds.map((id) => [id, mode]))
}

function text(value, max) {
  return String(value ?? '').trim().slice(0, max)
}

function line(value, max) {
  return text(value, max * 2).replace(/\s+/g, ' ').slice(0, max)
}

function parseJson(value, fallback) {
  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}

function hex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function hashDistributionToken(token) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(token)))
  return hex(new Uint8Array(digest))
}

async function issueToken(now) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)))
  return { token, tokenHash: await hashDistributionToken(token), expiresAt: now + DISTRIBUTION_JOB_TOKEN_TTL_MS }
}

export function assertJobId(id) {
  if (!JOB_ID.test(String(id || ''))) throw new RangeError('INVALID_JOB_ID')
  return id
}

const PLANNED_AT_MIN = Date.parse('2020-01-01T00:00:00Z')
const PLANNED_AT_MAX_AHEAD_MS = 366 * 24 * 60 * 60 * 1000
const CATCHUP_PLAN_INTERVAL_MS = 24 * 60 * 60 * 1000

function plannedAtInputToMs(value) {
  if (value == null || value === '') return null
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return null
    if (/^\d+$/.test(trimmed)) return Math.trunc(Number(trimmed))
    const parsed = Date.parse(trimmed)
    if (Number.isFinite(parsed)) return Math.trunc(parsed)
  }
  const ms = Number(value)
  if (!Number.isFinite(ms)) throw new RangeError('INVALID_PLANNED_AT')
  return Math.trunc(ms)
}

// 未传时用 now。显式传入为毫秒或 ISO 8601，须为 2020 之后、且不超过 now 起一年。
export function parsePlannedAt(value, now = Date.now()) {
  const converted = plannedAtInputToMs(value)
  if (converted == null) return now
  if (converted < PLANNED_AT_MIN || converted > now + PLANNED_AT_MAX_AHEAD_MS) {
    throw new RangeError('INVALID_PLANNED_AT')
  }
  return converted
}

export function normalizeDistributionJobInput(raw) {
  const contentShape = normalizeContentShape(raw?.contentShape)
  if (contentShape === 'ebook' || contentShape === 'opensource') throw new RangeError('SHAPE_NOT_READY')
  const title = line(raw?.title, 200)
  const url = text(raw?.url, 500)
  if (!title) throw new RangeError('TITLE_REQUIRED')
  if (!/^https?:\/\//.test(url)) throw new RangeError('INVALID_URL')
  const tags = (Array.isArray(raw?.tags) ? raw.tags : []).map((tag) => line(tag, 40)).filter(Boolean).slice(0, 20)
  const platformIds = platformIdsForShape(contentShape, raw?.platformIds)
  if (!platformIds.length) throw new RangeError('PLATFORMS_REQUIRED')
  const appendSourceLink = raw?.appendSourceLink !== false
  const media = (Array.isArray(raw?.media) ? raw.media : [])
    .map((item) => ({
      kind: line(item?.kind, 20),
      url: text(item?.url, 500),
      alt: line(item?.alt, 200),
    }))
    .filter((item) => item.url)
    .slice(0, 9)

  if (contentShape === 'short') {
    const bodyText = String(raw?.bodyText ?? raw?.body ?? '').trim()
    if (!bodyText) throw new RangeError('BODY_TEXT_REQUIRED')
    if (bodyText.length > MAX_BODY_TEXT) throw new RangeError('BODY_TEXT_TOO_LARGE')
    const prep = buildShortDistributionPrep({
      bodyText,
      platformIds,
      url,
      appendSourceLink,
    })
    return {
      contentKey: line(raw?.contentKey, 200),
      contentShape,
      title,
      url,
      summary: summaryFromArticle({ summary: line(raw?.summary, 600), plainText: bodyText, title, max: 600 }),
      tags,
      bodyText,
      media,
      markdown: '',
      platformIds,
      platformModes: buildPlatformModes(platformIds, contentShape),
      prep,
      appendSourceLink,
    }
  }

  const markdown = String(raw?.markdown ?? '').trim()
  if (!markdown) throw new RangeError('MARKDOWN_REQUIRED')
  if (markdown.length > MAX_MARKDOWN) throw new RangeError('MARKDOWN_TOO_LARGE')
  const firstPublishShortUrl = text(raw?.firstPublishShortUrl, 500)
  const preparedMarkdown = prepareDistributionMarkdown(markdown, { title, firstPublishShortUrl })
  return {
    contentKey: line(raw?.contentKey, 200),
    contentShape: 'article',
    title,
    url,
    summary: summaryFromArticle({ summary: line(raw?.summary, 600), markdown: preparedMarkdown, title, max: 600 }),
    tags,
    bodyText: '',
    media: [],
    markdown: preparedMarkdown,
    platformIds,
    platformModes: buildPlatformModes(platformIds, 'article'),
    prep: {},
    appendSourceLink: false,
  }
}

export function normalizeDistributionResult(raw) {
  const platformId = String(raw?.platformId || '')
  const status = String(raw?.status || '')
  if (!DISTRIBUTION_RESULT_STATUSES.includes(status)) throw new RangeError('INVALID_RESULT_STATUS')
  // #711：回报必须写明执行的智能体客户端与模型，后台按此观测执行水平。
  const rawAgent = line(raw?.agent, 60)
  const rawModel = line(raw?.model, 100)
  if (!rawAgent) throw new RangeError('AGENT_REQUIRED')
  if (!rawModel) throw new RangeError('MODEL_REQUIRED')
  const { agent, model } = normalizeExecutor({ agent: rawAgent, model: rawModel })
  const articleUrl = line(raw?.articleUrl, 500)
  assertResultUrl({ platformId, status, articleUrl })
  const notes = text(raw?.notes, 4000)
  assertSkipReason({ status, notes })
  return {
    platformId,
    status,
    articleUrl,
    notes,
    playbookDeviation: text(raw?.playbookDeviation, 4000),
    agent,
    model,
  }
}

export { executedPlatformIds, summarizeJobStatus } from './resultRules.js'

function toJob(row, results = [], { retro = null, events = [] } = {}) {
  const contentShape = row.content_shape || 'article'
  const media = parseJson(row.media_json, [])
  const bodyText = String(row.body_text || '')
  const summary = summaryFromArticle({
    summary: row.summary,
    markdown: contentShape === 'article' ? String(row.markdown || '') : '',
    plainText: contentShape === 'short' ? bodyText : '',
    title: row.title,
    max: 600,
  })
  return {
    id: row.id,
    contentKey: row.content_key,
    catchupOrder: row.catchup_order ?? null,
    catchupBatchId: row.catchup_batch_id ?? null,
    contentShape,
    title: row.title,
    url: row.url,
    summary,
    tags: parseJson(row.tags_json, []),
    platformIds: parseJson(row.platforms_json, []),
    platformModes: parseJson(row.platform_modes_json, {}),
    appendSourceLink: Boolean(row.append_source_link),
    bodyPreview: contentShape === 'short' ? bodyText.slice(0, 280) : '',
    bodyLength: contentShape === 'short' ? bodyText.length : 0,
    mediaCount: media.length,
    harnessVersion: row.harness_version,
    agentClient: row.agent_client || '',
    agentModel: row.agent_model || '',
    status: row.status,
    tokenExpiresAt: row.token_hash ? row.token_expires_at : 0,
    createdBy: row.created_by,
    invokedBy: inferInvokedBy({
      invokedBy: row.invoked_by,
      plannedAt: Number(row.planned_at) || row.created_at,
      createdAt: row.created_at,
    }),
    claimedBy: String(row.claimed_by || '').trim() ? normalizeInvokedBy(row.claimed_by) : '',
    createdAt: row.created_at,
    plannedAt: Number(row.planned_at) || row.created_at,
    claimedAt: row.claimed_at ?? null,
    finishedAt: row.finished_at ?? null,
    updatedAt: row.updated_at,
    adminNote: String(row.admin_note || ''),
    searchText: [row.title, row.url, bodyText, row.tags_json, row.admin_note].join('\n').toLowerCase(),
    results: results.map((result) => ({
      platformId: result.platform_id,
      status: result.status,
      articleUrl: result.article_url,
      notes: result.notes,
      playbookDeviation: result.playbook_deviation,
      agent: result.agent || '',
      model: result.model || '',
      attempts: Number(result.attempts) || 1,
      reportedAt: result.reported_at,
    })),
    retro: retro ? toRetro(retro) : null,
    events: events.map((event) => ({
      platformId: event.platform_id || '',
      action: event.action || '',
      code: event.code,
      agent: event.agent || '',
      model: event.model || '',
      createdAt: event.created_at,
    })),
  }
}

function toRetro(row) {
  return {
    agent: row.agent || '',
    model: row.model || '',
    summary: row.summary || '',
    issues: parseJson(row.issues_json, []),
    suggestions: parseJson(row.suggestions_json, {}),
    noteFeedback: parseJson(row.note_feedback_json, []),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

async function readRetro(db, jobId) {
  return (await db.prepare('SELECT * FROM distribution_job_retros WHERE job_id = ?').bind(jobId).first()) || null
}

async function readEvents(db, jobId) {
  const { results } = await db
    .prepare('SELECT * FROM distribution_job_events WHERE job_id = ? ORDER BY created_at, id')
    .bind(jobId)
    .all()
  return results || []
}

const isMissingTable = (error) => /no such (table|column)|has no column/.test(String(error?.message || ''))

// 后台台账读复盘与事件：迁移 0144 未跑时返回空，台账照常可用。
async function readRetroBundle(db, jobId) {
  try {
    return { retro: await readRetro(db, jobId), events: await readEvents(db, jobId) }
  } catch (error) {
    if (isMissingTable(error)) return { retro: null, events: [] }
    throw error
  }
}

async function readResults(db, jobId) {
  const { results } = await db
    .prepare('SELECT * FROM distribution_job_results WHERE job_id = ? ORDER BY reported_at')
    .bind(jobId)
    .all()
  return results || []
}

async function findActiveDistributionJobId(db, input) {
  const contentKey = line(input.contentKey, 200)
  if (!contentKey) return null
  const platformsJson = JSON.stringify(input.platformIds)
  const binds = [contentKey, input.contentShape, platformsJson]
  let sql = `SELECT id FROM distribution_jobs
    WHERE status IN ('pending', 'claimed')
      AND content_key = ? AND content_shape = ? AND platforms_json = ?`
  if (input.contentShape === 'short') {
    sql += ' AND append_source_link = ?'
    binds.push(input.appendSourceLink ? 1 : 0)
  }
  sql += ' ORDER BY created_at DESC LIMIT 1'
  const row = await db.prepare(sql).bind(...binds).first()
  return row?.id || null
}

export async function createDistributionJob(
  db,
  raw,
  {
    createdBy = '',
    invokedBy: invokedByOption = '',
    now = Date.now(),
    duplicatePolicy = 'check',
    catchupOrder = null,
    catchupBatchId = null,
    requirePlannedAt = false,
  } = {},
) {
  let safeRaw = raw
  if (catchupOrder == null) {
    const plan = await db.prepare('SELECT id FROM distribution_jobs WHERE catchup_order IS NOT NULL AND (content_key = ? OR url = ?) LIMIT 1').bind(String(raw?.contentKey || ''), String(raw?.url || '')).first()
    if (plan) {
      const day = new Date(now + 8 * 3600000).toISOString().slice(0, 10)
      const allocation = await db.prepare('SELECT job_id FROM distribution_catchup_days WHERE day = ?').bind(day).first()
      if (allocation?.job_id !== plan.id) throw new RangeError('CATCHUP_DAY_NOT_CLAIMED')
      const history = await distributionHistory(db)
      const remaining = history.backlog.find((job) => job.id === plan.id)?.remaining || []
      safeRaw = { ...raw, platformIds: remaining.filter((id) => !raw.platformIds || raw.platformIds.includes(id)) }
    }
  }
  const input = normalizeDistributionJobInput(safeRaw)
  const invokedBy = normalizeInvokedBy(invokedByOption || raw?.invokedBy, { createdBy })
  const existingId = await findActiveDistributionJobId(db, input)
  if (existingId) {
    if (duplicatePolicy === 'reuse') {
      const reissued = await reissueDistributionJobToken(db, existingId, now)
      const existing = await db.prepare('SELECT planned_at, created_at FROM distribution_jobs WHERE id = ?').bind(existingId).first()
      return {
        ...reissued,
        plannedAt: Number(existing?.planned_at) || existing?.created_at || now,
        platformIds: input.platformIds,
        contentShape: input.contentShape,
        reused: true,
      }
    }
    if (duplicatePolicy !== 'create_new') {
      const row = await db
        .prepare('SELECT id, title, status, created_at FROM distribution_jobs WHERE id = ?')
        .bind(existingId)
        .first()
      throw new ActiveJobExistsError({
        id: row.id,
        title: row.title,
        status: row.status,
        createdAt: row.created_at,
      })
    }
  }
  const id = crypto.randomUUID()
  const hasExplicitPlannedAt = raw?.plannedAt != null && raw?.plannedAt !== ''
  if (requirePlannedAt && catchupOrder == null && !hasExplicitPlannedAt) throw new RangeError('PLANNED_AT_REQUIRED')
  const plannedAt = hasExplicitPlannedAt
    ? parsePlannedAt(raw.plannedAt, now)
    : catchupOrder == null
      ? now
      : now + (catchupOrder - 1) * CATCHUP_PLAN_INTERVAL_MS
  const batchId = catchupOrder != null
    ? String(catchupBatchId || LEGACY_CATCHUP_BATCH_ID).trim() || LEGACY_CATCHUP_BATCH_ID
    : null
  const { token, tokenHash, expiresAt } = await issueToken(now)
  await db
    .prepare(`INSERT INTO distribution_jobs
      (id, content_key, content_shape, title, url, summary, tags_json, markdown, body_text, media_json, platform_modes_json, prep_json, append_source_link,
        platforms_json, harness_version, status, token_hash, token_expires_at, created_by, invoked_by, created_at, planned_at, updated_at, catchup_order, catchup_batch_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(
      id,
      input.contentKey,
      input.contentShape,
      input.title,
      input.url,
      input.summary,
      JSON.stringify(input.tags),
      input.markdown,
      input.bodyText,
      JSON.stringify(input.media),
      JSON.stringify(input.platformModes),
      JSON.stringify(input.prep),
      input.appendSourceLink ? 1 : 0,
      JSON.stringify(input.platformIds),
      HARNESS_VERSION,
      tokenHash,
      expiresAt,
      line(createdBy, 100),
      invokedBy,
      now,
      plannedAt,
      now,
      catchupOrder,
      batchId,
    )
    .run()
  if (batchId) await touchCatchupBatch(db, batchId, now)
  return {
    id,
    token,
    tokenExpiresAt: expiresAt,
    plannedAt,
    invokedBy,
    platformIds: input.platformIds,
    contentShape: input.contentShape,
    catchupBatchId: batchId,
    reused: false,
  }
}

const JOB_LIST_COLUMNS = `id, catchup_order, catchup_batch_id, content_key, content_shape, title, url, summary, tags_json, body_text, media_json, platforms_json, platform_modes_json, append_source_link,
      harness_version, agent_client, agent_model, status, token_hash, token_expires_at, created_by, invoked_by, claimed_by, created_at, planned_at, claimed_at, finished_at, updated_at, admin_note`

export const DISTRIBUTION_JOBS_DEFAULT_PAGE_SIZE = 20
export const DISTRIBUTION_JOBS_MAX_PAGE_SIZE = 100

function escapeLikePattern(value) {
  return String(value || '').replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')
}

export function normalizeDistributionJobListFilters(raw = {}) {
  const status = DISTRIBUTION_FILTER_STATUSES.includes(raw.status) ? raw.status : ''
  const shape = raw.shape ? normalizeContentShape(raw.shape) : ''
  const platform = /^[a-z0-9_-]+$/.test(String(raw.platform || '')) ? String(raw.platform) : ''
  const executor = line(raw.executor, 200)
  const invokedBy = DISTRIBUTION_JOB_INVOKERS.includes(raw.invokedBy) ? raw.invokedBy : ''
  const query = line(raw.query, 120)
  return { status, shape, platform, executor, invokedBy, query }
}

function parseExecutorFilter(label) {
  const parts = String(label || '').split(' · ').map((part) => part.trim()).filter(Boolean)
  if (!parts.length) return null
  return { agent: parts[0], model: parts.slice(1).join(' · ') }
}

function distributionJobListWhere(filters) {
  const clauses = []
  const binds = []
  if (filters.status === 'todo' || filters.status === 'queued') {
    const scheduled = "(catchup_order IS NOT NULL OR invoked_by IN ('t3_schedule', 'grokbot_schedule'))"
    clauses.push(`status = 'pending' AND ${filters.status === 'queued' ? scheduled : `NOT ${scheduled}`}`)
  } else if (filters.status) {
    clauses.push('status = ?')
    binds.push(filters.status)
  }
  if (filters.shape) {
    clauses.push('content_shape = ?')
    binds.push(filters.shape)
  }
  if (filters.platform) {
    clauses.push('platforms_json LIKE ? ESCAPE \'\\\'')
    binds.push(`%"${filters.platform}"%`)
  }
  if (filters.invokedBy) {
    clauses.push('invoked_by = ?')
    binds.push(filters.invokedBy)
  }
  const executor = parseExecutorFilter(filters.executor)
  if (executor) {
    if (executor.model) {
      clauses.push(`(
        (agent_client = ? AND agent_model = ?)
        OR EXISTS (
          SELECT 1 FROM distribution_job_results r
          WHERE r.job_id = distribution_jobs.id AND r.agent = ? AND r.model = ?
        )
      )`)
      binds.push(executor.agent, executor.model, executor.agent, executor.model)
    } else {
      clauses.push(`(
        agent_client = ?
        OR EXISTS (
          SELECT 1 FROM distribution_job_results r
          WHERE r.job_id = distribution_jobs.id AND r.agent = ?
        )
      )`)
      binds.push(executor.agent, executor.agent)
    }
  }
  if (filters.query) {
    const like = `%${escapeLikePattern(filters.query.toLowerCase())}%`
    clauses.push('(LOWER(title) LIKE ? ESCAPE \'\\\' OR LOWER(url) LIKE ? ESCAPE \'\\\' OR LOWER(body_text) LIKE ? ESCAPE \'\\\' OR LOWER(tags_json) LIKE ? ESCAPE \'\\\' OR LOWER(admin_note) LIKE ? ESCAPE \'\\\')')
    binds.push(like, like, like, like, like)
  }
  return {
    where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
    binds,
  }
}

export async function listDistributionJobExecutorLabels(db) {
  const { results: rows } = await db
    .prepare(`SELECT agent_client AS agent, agent_model AS model FROM distribution_jobs
      WHERE TRIM(agent_client) != '' OR TRIM(agent_model) != ''
      UNION
      SELECT agent, model FROM distribution_job_results
      WHERE TRIM(agent) != '' OR TRIM(model) != ''`)
    .all()
  const labels = new Set()
  for (const row of rows || []) {
    const label = executorLabel(row)
    if (label) labels.add(label)
  }
  return [...labels].sort((a, b) => a.localeCompare(b, 'zh-CN'))
}

function chunkIds(ids, size = 80) {
  const chunks = []
  for (let index = 0; index < ids.length; index += size) chunks.push(ids.slice(index, index + size))
  return chunks
}

async function readResultsByJob(db, ids) {
  const map = new Map()
  for (const chunk of chunkIds(ids)) {
    const marks = chunk.map(() => '?').join(', ')
    const { results } = await db
      .prepare(`SELECT * FROM distribution_job_results WHERE job_id IN (${marks}) ORDER BY reported_at`)
      .bind(...chunk)
      .all()
    for (const row of results || []) {
      const list = map.get(row.job_id) || []
      list.push(row)
      map.set(row.job_id, list)
    }
  }
  return map
}

async function readRetroBundleByJob(db, ids) {
  const retros = new Map()
  const events = new Map()
  if (!ids.length) return { retros, events }
  try {
    for (const chunk of chunkIds(ids)) {
      const marks = chunk.map(() => '?').join(', ')
      const { results: retroRows } = await db
        .prepare(`SELECT * FROM distribution_job_retros WHERE job_id IN (${marks})`)
        .bind(...chunk)
        .all()
      for (const row of retroRows || []) retros.set(row.job_id, row)
      const { results: eventRows } = await db
        .prepare(`SELECT * FROM distribution_job_events WHERE job_id IN (${marks}) ORDER BY created_at, id`)
        .bind(...chunk)
        .all()
      for (const row of eventRows || []) {
        const list = events.get(row.job_id) || []
        list.push(row)
        events.set(row.job_id, list)
      }
    }
  } catch (error) {
    if (isMissingTable(error)) return { retros: new Map(), events: new Map() }
    throw error
  }
  return { retros, events }
}

// 同一篇文章的多次执行。没有内容键时只返回这一条，避免把无关任务并在一起。
async function articleMemberIds(db, id) {
  const row = await db.prepare('SELECT content_key, content_shape FROM distribution_jobs WHERE id = ?').bind(id).first()
  if (!row) return null
  const contentKey = String(row.content_key || '').trim()
  if (!contentKey) return [id]
  const shape = row.content_shape || 'article'
  const { results } = await db
    .prepare(`SELECT id FROM distribution_jobs WHERE content_key = ? AND COALESCE(content_shape, 'article') = ?`)
    .bind(contentKey, shape)
    .all()
  const ids = [...new Set((results || []).map((item) => item.id).filter(Boolean))]
  return ids.length ? ids : [id]
}

function articleRecordMatches(job, filters) {
  if (filters.status === 'todo' || filters.status === 'queued') {
    if (job.status !== 'pending' || job.queueKind !== filters.status) return false
  } else if (filters.status && job.status !== filters.status) return false
  if (filters.shape && job.contentShape !== filters.shape) return false
  if (filters.platform && !(job.platformIds || []).includes(filters.platform)) return false
  if (filters.invokedBy) {
    const values = job.invokedByValues?.length ? job.invokedByValues : [job.invokedBy]
    if (!values.includes(filters.invokedBy)) return false
  }
  if (filters.executor && !jobExecutors(job).includes(filters.executor)) return false
  if (filters.query && !String(job.searchText || '').includes(filters.query.toLowerCase())) return false
  return true
}

export async function countDistributionJobs(db, rawFilters = {}) {
  const filters = normalizeDistributionJobListFilters(rawFilters)
  const { where, binds } = distributionJobListWhere(filters)
  const row = await db.prepare(`SELECT COUNT(*) AS total FROM distribution_jobs ${where}`).bind(...binds).first()
  return Number(row?.total) || 0
}

export async function listDistributionJobs(db, options = {}) {
  const filters = normalizeDistributionJobListFilters(options)
  const limit = Math.max(1, Math.min(DISTRIBUTION_JOBS_MAX_PAGE_SIZE, Number(options.limit) || DISTRIBUTION_JOBS_DEFAULT_PAGE_SIZE))
  const offset = Math.max(0, Number(options.offset) || 0)
  // 形态可以先收窄：同一条记录不会跨形态。状态、平台、执行者要等按文章合并后再筛，否则会把同篇的另几次执行裁掉。
  const shapeClause = filters.shape ? 'WHERE content_shape = ?' : ''
  const { results: rows } = await db
    .prepare(`SELECT ${JOB_LIST_COLUMNS} FROM distribution_jobs ${shapeClause} ORDER BY created_at DESC`)
    .bind(...(filters.shape ? [filters.shape] : []))
    .all()
  const ids = (rows || []).map((row) => row.id)
  const resultsByJob = await readResultsByJob(db, ids)
  const { retros, events } = await readRetroBundleByJob(db, ids)
  const jobs = (rows || []).map((row) => toJob(row, resultsByJob.get(row.id) || [], {
    retro: retros.get(row.id) || null,
    events: events.get(row.id) || [],
  }))
  const records = groupDistributionJobsByArticle(jobs).filter((job) => articleRecordMatches(job, filters))
  // 先合并执行批次，再按原计划筛选，避免丢掉另建任务的收稿记录。
  let batchCreatedAt = new Map()
  if (options.catchupOnly) {
    try {
      const { results } = await db.prepare('SELECT id, created_at FROM distribution_catchup_batches').all()
      batchCreatedAt = new Map((results || []).map((row) => [row.id, row.created_at]))
    } catch {
      batchCreatedAt = new Map()
    }
  }
  const scoped = options.catchupOnly
    ? records.filter((job) => job.catchupOrder != null).sort((a, b) => {
      const createdA = batchCreatedAt.get(a.catchupBatchId) ?? 0
      const createdB = batchCreatedAt.get(b.catchupBatchId) ?? 0
      if (createdA !== createdB) return createdA - createdB
      return a.catchupOrder - b.catchupOrder
    })
    : records
  const batchFilter = String(options.catchupBatchId || '').trim()
  const batchScoped = batchFilter
    ? scoped.filter((job) => job.catchupBatchId === batchFilter)
    : scoped
  const { jobs: matched, progressCounts } = filterDistributionProgress(batchScoped, { platform: filters.platform, progress: options.progress })
  return {
    jobs: matched.slice(offset, offset + limit).map(presentArticleRecord),
    total: matched.length,
    progressCounts,
    limit,
    offset,
  }
}

async function updateArticleMembers(db, id, sql, bindMember) {
  const ids = await articleMemberIds(db, id)
  if (!ids) throw new RangeError('JOB_NOT_FOUND')
  const head = await db.prepare(sql).bind(...bindMember(id)).run()
  if (!head.meta?.changes) throw new RangeError('JOB_NOT_FOUND')
  for (const memberId of ids) {
    if (memberId === id) continue
    await db.prepare(sql).bind(...bindMember(memberId)).run()
  }
  return ids
}

export async function updateDistributionJobPlannedAt(db, id, plannedAt, now = Date.now()) {
  assertJobId(id)
  const planned = parsePlannedAt(plannedAt, now)
  await updateArticleMembers(
    db,
    id,
    'UPDATE distribution_jobs SET planned_at = ?, updated_at = ? WHERE id = ?',
    (memberId) => [planned, now, memberId],
  )
  return { ok: true, plannedAt: planned }
}

export async function updateDistributionJobAdminNote(db, id, adminNote, now = Date.now()) {
  assertJobId(id)
  const note = text(adminNote, MAX_ADMIN_NOTE)
  await updateArticleMembers(
    db,
    id,
    'UPDATE distribution_jobs SET admin_note = ?, updated_at = ? WHERE id = ?',
    (memberId) => [note, now, memberId],
  )
  return { ok: true, adminNote: note }
}

export async function updateDistributionJobInvokedBy(db, id, invokedBy, now = Date.now()) {
  assertJobId(id)
  const value = String(invokedBy ?? '').trim()
  if (!DISTRIBUTION_JOB_INVOKERS.includes(value)) throw new RangeError('INVALID_INVOKED_BY')
  await updateArticleMembers(
    db,
    id,
    'UPDATE distribution_jobs SET invoked_by = ?, updated_at = ? WHERE id = ?',
    (memberId) => [value, now, memberId],
  )
  return { ok: true, invokedBy: value }
}

export async function pauseDistributionJob(db, id, now = Date.now()) {
  assertJobId(id)
  const ids = await articleMemberIds(db, id)
  if (!ids) throw new RangeError('JOB_NOT_ACTIVE')
  let paused = 0
  for (const memberId of ids) {
    const result = await db
      .prepare(`UPDATE distribution_jobs SET status = 'paused', claimed_at = NULL, claimed_by = '', token_hash = '', token_expires_at = 0, updated_at = ?
        WHERE id = ? AND status IN ('pending', 'claimed')`)
      .bind(now, memberId)
      .run()
    paused += Number(result.meta?.changes) || 0
  }
  if (!paused) throw new RangeError('JOB_NOT_ACTIVE')
  return { ok: true, paused }
}

export async function resumeDistributionJob(db, id, now = Date.now()) {
  assertJobId(id)
  const ids = await articleMemberIds(db, id)
  if (!ids) throw new RangeError('JOB_NOT_ACTIVE')
  let resumed = 0
  for (const memberId of ids) {
    const result = await db
      .prepare(`UPDATE distribution_jobs SET status = 'pending', claimed_at = NULL, claimed_by = '', token_hash = '', token_expires_at = 0, updated_at = ?
        WHERE id = ? AND status = 'paused'`)
      .bind(now, memberId)
      .run()
    resumed += Number(result.meta?.changes) || 0
  }
  if (!resumed) throw new RangeError('JOB_NOT_ACTIVE')
  return { ok: true, resumed }
}

export async function cancelDistributionJob(db, id, now = Date.now()) {
  assertJobId(id)
  const ids = await articleMemberIds(db, id)
  if (!ids) throw new RangeError('JOB_NOT_ACTIVE')
  let cancelled = 0
  for (const memberId of ids) {
    const result = await db
      .prepare(`UPDATE distribution_jobs SET status = 'cancelled', token_hash = '', token_expires_at = 0, finished_at = ?, updated_at = ?
        WHERE id = ? AND status IN ('pending', 'claimed', 'paused')`)
      .bind(now, now, memberId)
      .run()
    cancelled += Number(result.meta?.changes) || 0
  }
  if (!cancelled) throw new RangeError('JOB_NOT_ACTIVE')
  return { ok: true, cancelled }
}

export async function cancelDistributionJobs(db, ids, now = Date.now()) {
  const unique = [...new Set((Array.isArray(ids) ? ids : []).map((id) => String(id || '').trim()).filter(Boolean))]
  if (!unique.length) throw new RangeError('IDS_REQUIRED')
  let cancelled = 0
  let skipped = 0
  const errors = []
  for (const id of unique) {
    try {
      await cancelDistributionJob(db, id, now)
      cancelled += 1
    } catch (error) {
      if (error instanceof RangeError && (error.message === 'JOB_NOT_ACTIVE' || error.message === 'INVALID_JOB_ID')) {
        skipped += 1
        continue
      }
      errors.push({ id, message: error?.message || 'UNKNOWN' })
    }
  }
  if (errors.length) throw new AggregateError(errors, 'BATCH_CANCEL_FAILED')
  return { ok: true, cancelled, skipped, total: unique.length }
}

export async function deleteDistributionJob(db, id) {
  assertJobId(id)
  const ids = await articleMemberIds(db, id)
  if (!ids) throw new RangeError('JOB_NOT_FOUND')
  for (const memberId of ids) {
    const row = await db.prepare('SELECT status FROM distribution_jobs WHERE id = ?').bind(memberId).first()
    if (row && ACTIVE_STATUSES.includes(row.status)) throw new RangeError('JOB_STILL_ACTIVE')
  }
  for (const memberId of ids) {
    await db.batch([
      db.prepare('DELETE FROM distribution_job_results WHERE job_id = ?').bind(memberId),
      db.prepare('DELETE FROM distribution_job_events WHERE job_id = ?').bind(memberId),
      db.prepare('DELETE FROM distribution_job_retros WHERE job_id = ?').bind(memberId),
      db.prepare('DELETE FROM distribution_jobs WHERE id = ?').bind(memberId),
    ])
  }
  return { ok: true, deleted: ids.length }
}

export async function deleteDistributionJobs(db, ids) {
  const unique = [...new Set((Array.isArray(ids) ? ids : []).map((id) => String(id || '').trim()).filter(Boolean))]
  if (!unique.length) throw new RangeError('IDS_REQUIRED')
  let deleted = 0
  let skipped = 0
  const errors = []
  for (const id of unique) {
    try {
      await deleteDistributionJob(db, id)
      deleted += 1
    } catch (error) {
      if (
        error instanceof RangeError
        && ['JOB_STILL_ACTIVE', 'JOB_NOT_FOUND', 'INVALID_JOB_ID'].includes(error.message)
      ) {
        skipped += 1
        continue
      }
      errors.push({ id, message: error?.message || 'UNKNOWN' })
    }
  }
  if (errors.length) throw new AggregateError(errors, 'BATCH_DELETE_FAILED')
  return { ok: true, deleted, skipped, total: unique.length }
}

export async function getNextCatchupOrder(db, batchId = LEGACY_CATCHUP_BATCH_ID) {
  return nextCatchupOrderInBatch(db, batchId)
}

function distributionArticleGroupKey(row) {
  const shape = row.content_shape || 'article'
  const key = String(row.content_key || '').trim()
  if (key) return `${shape}\0${key}`
  return `${shape}\0url\0${String(row.url || '').trim()}`
}

export async function mergePendingJobsIntoCatchup(db, rawIds, {
  notePrefix = '由普通排队并入补发计划',
  catchupBatchId = null,
  catchupBatchTitle = null,
  catchupBatchNote = '',
  now = Date.now(),
} = {}) {
  const unique = [...new Set((Array.isArray(rawIds) ? rawIds : []).map((id) => String(id || '').trim()).filter(Boolean))]
  if (!unique.length) throw new RangeError('IDS_REQUIRED')
  const jobs = []
  for (const id of unique) {
    assertJobId(id)
    const row = await db.prepare(
      `SELECT id, content_key, content_shape, url, status, catchup_order, planned_at, created_at, admin_note FROM distribution_jobs WHERE id = ?`,
    ).bind(id).first()
    if (!row) throw new RangeError('JOB_NOT_FOUND')
    if (row.status !== 'pending') throw new RangeError('JOB_NOT_ACTIVE')
    if (row.catchup_order != null) throw new RangeError('ALREADY_CATCHUP')
    jobs.push(row)
  }
  const groups = new Map()
  for (const row of jobs) {
    const key = distributionArticleGroupKey(row)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  }
  const orderedGroups = [...groups.values()].sort((a, b) => {
    const sortKey = (list) => {
      const sorted = [...list].sort((x, y) => {
        const px = Number(x.planned_at) || x.created_at
        const py = Number(y.planned_at) || y.created_at
        if (px !== py) return px - py
        return x.created_at - y.created_at
      })
      const head = sorted[0]
      const ph = Number(head.planned_at) || head.created_at
      return [ph, head.created_at, head.id]
    }
    const ka = sortKey(a)
    const kb = sortKey(b)
    for (let i = 0; i < ka.length; i += 1) {
      if (ka[i] !== kb[i]) return ka[i] < kb[i] ? -1 : 1
    }
    return 0
  })
  const batch = await resolveCatchupBatchTarget(db, {
    batchId: catchupBatchId,
    batchTitle: catchupBatchTitle,
    note: catchupBatchNote,
    requireTitle: !catchupBatchId,
  }, now)
  let nextOrder = await getNextCatchupOrder(db, batch.id)
  const merged = []
  for (const group of orderedGroups) {
    const batches = [...group].sort((a, b) => {
      const pa = Number(a.planned_at) || a.created_at
      const pb = Number(b.planned_at) || b.created_at
      if (pa !== pb) return pa - pb
      return a.created_at - b.created_at
    })
    const anchor = batches[0]
    const order = nextOrder
    const anchorNote = [String(anchor.admin_note || '').trim(), `${notePrefix}，补发顺序 ${order}`].filter(Boolean).join('；')
    const anchorResult = await db
      .prepare(`UPDATE distribution_jobs SET catchup_order = ?, catchup_batch_id = ?, claimed_by = '', admin_note = ?, updated_at = ?
        WHERE id = ? AND status = 'pending' AND catchup_order IS NULL`)
      .bind(order, batch.id, anchorNote, now, anchor.id)
      .run()
    if (!anchorResult.meta?.changes) throw new RangeError('MERGE_CONFLICT')
    merged.push({ id: anchor.id, catchupOrder: order, catchupBatchId: batch.id, anchor: true })
    for (const sibling of batches.slice(1)) {
      const siblingNote = [
        String(sibling.admin_note || '').trim(),
        `${notePrefix}，与补发顺序 ${order} 同篇平台批（锚定任务 ${anchor.id}）`,
      ].filter(Boolean).join('；')
      const siblingResult = await db
        .prepare(`UPDATE distribution_jobs SET claimed_by = '', admin_note = ?, updated_at = ?
          WHERE id = ? AND status = 'pending' AND catchup_order IS NULL`)
        .bind(siblingNote, now, sibling.id)
        .run()
      if (!siblingResult.meta?.changes) throw new RangeError('MERGE_CONFLICT')
      merged.push({ id: sibling.id, catchupOrder: order, catchupBatchId: batch.id, anchor: false })
    }
    nextOrder += 1
  }
  await touchCatchupBatch(db, batch.id, now)
  return { ok: true, batch, merged, nextAvailableOrder: nextOrder }
}

function normalizeDeskClaimedBy(value) {
  const normalized = normalizeInvokedBy(value)
  if (!DISTRIBUTION_JOB_INVOKERS.includes(normalized)) throw new RangeError('INVALID_CLAIMED_BY')
  return normalized
}

const PENDING_CLAIM_ARTICLE_IN_CATCHUP = `NOT EXISTS (
      SELECT 1 FROM distribution_jobs catchup_plan
      WHERE catchup_plan.catchup_order IS NOT NULL
        AND COALESCE(catchup_plan.content_shape, 'article') = COALESCE(distribution_jobs.content_shape, 'article')
        AND (
          (TRIM(COALESCE(distribution_jobs.content_key, '')) != '' AND catchup_plan.content_key = distribution_jobs.content_key)
          OR (TRIM(COALESCE(distribution_jobs.content_key, '')) = '' AND catchup_plan.url = distribution_jobs.url)
        )
    )`

const PENDING_CLAIM_SELECT = `SELECT id, title, url, content_key, content_shape, platforms_json, planned_at, created_at, invoked_by, created_by, claimed_by
    FROM distribution_jobs
    WHERE status = 'pending'
      AND catchup_order IS NULL
      AND token_hash != ''
      AND TRIM(COALESCE(claimed_by, '')) = ''
      AND COALESCE(planned_at, created_at) <= ?
      AND ${PENDING_CLAIM_ARTICLE_IN_CATCHUP}
    ORDER BY COALESCE(planned_at, created_at) ASC, created_at ASC
    LIMIT 1`

export async function claimPendingDistributionJob(db, { claimedBy, now = Date.now() } = {}) {
  const claimer = normalizeDeskClaimedBy(claimedBy)
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const row = await db.prepare(PENDING_CLAIM_SELECT).bind(now).first()
    if (!row) return { job: null }
    const { token, tokenHash, expiresAt } = await issueToken(now)
    const updated = await db
      .prepare(`UPDATE distribution_jobs SET claimed_by = ?, token_hash = ?, token_expires_at = ?, updated_at = ?
        WHERE id = ? AND status = 'pending' AND catchup_order IS NULL AND TRIM(COALESCE(claimed_by, '')) = '' AND COALESCE(planned_at, created_at) <= ?
        AND ${PENDING_CLAIM_ARTICLE_IN_CATCHUP}`)
      .bind(claimer, tokenHash, expiresAt, now, row.id, now)
      .run()
    if (!updated.meta?.changes) continue
    return {
      job: {
        id: row.id,
        title: row.title,
        url: row.url,
        contentKey: row.content_key,
        contentShape: row.content_shape || 'article',
        platformIds: parseJson(row.platforms_json, []),
        plannedAt: Number(row.planned_at) || row.created_at,
        invokedBy: inferInvokedBy({
          invokedBy: row.invoked_by,
          plannedAt: Number(row.planned_at) || row.created_at,
          createdAt: row.created_at,
        }),
        createdBy: row.created_by,
        claimedBy: claimer,
      },
      token,
      tokenExpiresAt: expiresAt,
    }
  }
  return { job: null }
}

export async function reissueDistributionJobToken(db, id, now = Date.now()) {
  assertJobId(id)
  const plan = await db.prepare("SELECT id FROM distribution_jobs WHERE id = ? AND catchup_order IS NOT NULL AND status = 'pending'").bind(id).first()
  if (plan && (await distributionHistory(db)).backlog.some((item) => item.id === id && item.complete)) {
    throw new RangeError('JOB_NOT_ACTIVE')
  }
  const { token, tokenHash, expiresAt } = await issueToken(now)
  const result = await db
    .prepare(`UPDATE distribution_jobs SET token_hash = ?, token_expires_at = ?, updated_at = ?
      WHERE id = ? AND status IN ('pending', 'claimed')`)
    .bind(tokenHash, expiresAt, now, id)
    .run()
  if (!result.meta?.changes) throw new RangeError('JOB_NOT_ACTIVE')
  return { id, token, tokenExpiresAt: expiresAt }
}

// 智能体侧：token 不对、过期或任务已结束都按无效处理，不区分原因。
async function authorizeAgent(db, id, token, now) {
  if (!JOB_ID.test(String(id || '')) || !/^[0-9a-f]{64}$/.test(String(token || ''))) return null
  const row = await db.prepare('SELECT * FROM distribution_jobs WHERE id = ?').bind(id).first()
  if (!row || !ACTIVE_STATUSES.includes(row.status) || !row.token_hash || row.token_expires_at <= now) return null
  return row.token_hash === (await hashDistributionToken(token)) ? row : null
}

export async function claimDistributionJob(db, id, token, now = Date.now()) {
  const row = await authorizeAgent(db, id, token, now)
  if (!row) return null
  const plan = await db.prepare('SELECT id FROM distribution_jobs WHERE catchup_order IS NOT NULL AND (content_key = ? OR url = ?) LIMIT 1').bind(row.content_key, row.url).first()
  let remaining
  if (plan) {
    const day = new Date(now + 8 * 3600000).toISOString().slice(0, 10)
    const allocation = await db.prepare('SELECT job_id FROM distribution_catchup_days WHERE day = ?').bind(day).first()
    if (allocation?.job_id !== plan.id) throw new RangeError('CATCHUP_DAY_NOT_CLAIMED')
    const history = await distributionHistory(db)
    remaining = history.backlog.find((item) => item.id === plan.id)?.remaining || []
    if (row.status === 'pending' && !parseJson(row.platforms_json, []).some((id) => remaining.includes(id))) {
      throw new RangeError('CATCHUP_ALREADY_COMPLETE')
    }
  }
  if (row.status === 'pending') {
    // #897：token 从建单或签发时起算，计划任务常常领取时只剩几小时；领取时从这一刻起再给一个完整有效期。
    await db
      .prepare(`UPDATE distribution_jobs SET status = 'claimed', claimed_at = ?, token_expires_at = MAX(token_expires_at, ?), updated_at = ?
        WHERE id = ? AND status = 'pending'`)
      .bind(now, now + DISTRIBUTION_JOB_TOKEN_TTL_MS, now, id)
      .run()
  }
  const job = toJob({ ...row, status: 'claimed', claimed_at: row.claimed_at ?? now }, await readResults(db, id))
  if (remaining) job.platformIds = job.platformIds.filter((platform) => remaining.includes(platform))
  // #937：每个平台的站内回链带 utm_source=平台 id，订单按首次来源对账。
  job.sourceLinks = buildDistributionSourceLinks(row.url, job.platformIds)

  const platformIds = parseJson(row.platforms_json, [])
  const contentShape = row.content_shape || 'article'

  if (contentShape === 'short') {
    const prep = parseJson(row.prep_json, {})
    return {
      ...job,
      contentShape: 'short',
      body: row.body_text,
      media: parseJson(row.media_json, []),
      variants: prep.variants || {},
      platformModes: parseJson(row.platform_modes_json, buildPlatformModes(platformIds, 'short')),
      appendSourceLink: Boolean(row.append_source_link),
    }
  }

  const firstPublishShortUrl = extractFirstPublishShortLinkFromMarkdown(row.markdown)
  if (firstPublishShortUrl) job.shortLinks = buildDistributionSourceLinks(firstPublishShortUrl, job.platformIds)
  const markdown = finalizeDistributionMarkdown(absolutizeMarkdownUrls(row.markdown), { firstPublishShortUrl })
  const base = { ...job, contentShape: 'article', markdown, authorIntroHtml: getAuthorIntroHtml() }
  if (needsRichArticleBodyPaste(platformIds)) {
    base.richArticleBodyPaste = buildRichArticleBodyPasteFromMarkdown({
      title: row.title,
      summary: job.summary,
      markdown,
    })
    if (platformIds.includes('twitter')) {
      base.xArticlePaste = buildXArticlePaste({
        bodyHtml: base.richArticleBodyPaste.html,
        subtitle: base.richArticleBodyPaste.subtitle,
        firstPublishShortUrl: firstPublishShortUrl || extractFirstPublishShortLinkFromMarkdown(markdown),
      })
    }
  }
  if (!platformIds.includes('xiaohongshu')) return base
  const { html, text, lead } = buildXhsLongArticlePasteFromMarkdown({
    title: row.title,
    summary: job.summary,
    markdown,
  })
  return { ...base, xhsTiptapPaste: { html, text, lead } }
}

export async function reportDistributionResult(db, id, token, raw, now = Date.now()) {
  const row = await authorizeAgent(db, id, token, now)
  if (!row) return null
  const result = normalizeDistributionResult(raw)
  if (!parseJson(row.platforms_json, []).includes(result.platformId)) throw new RangeError('PLATFORM_NOT_IN_JOB')
  await db
    .prepare(`INSERT INTO distribution_job_results (job_id, platform_id, status, article_url, notes, playbook_deviation, agent, model, reported_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(job_id, platform_id) DO UPDATE SET status = excluded.status, article_url = excluded.article_url,
        notes = excluded.notes, playbook_deviation = excluded.playbook_deviation, agent = excluded.agent, model = excluded.model,
        attempts = distribution_job_results.attempts + 1, reported_at = excluded.reported_at`)
    .bind(id, result.platformId, result.status, result.articleUrl, result.notes, result.playbookDeviation, result.agent, result.model, now)
    .run()
  // 任务级记最近一次回报的执行者，台账列表直接显示；逐平台的执行者留在 results。
  await db
    .prepare(`UPDATE distribution_jobs SET status = 'claimed', claimed_at = COALESCE(claimed_at, ?), agent_client = ?, agent_model = ?, updated_at = ?
      WHERE id = ?`)
    .bind(now, result.agent, result.model, now, id)
    .run()
  return { ok: true, platformId: result.platformId, status: result.status, agent: result.agent, model: result.model }
}

export async function finishDistributionJob(db, id, token, now = Date.now()) {
  const row = await authorizeAgent(db, id, token, now)
  if (!row) return null
  const rows = await readResults(db, id)
  const results = rows.map((result) => ({ platformId: result.platform_id, status: result.status, attempts: result.attempts }))
  const platformIds = parseJson(row.platforms_json, [])
  // #717：每个平台都要回报；未成功的平台要先自主重试，不能把首次失败直接收尾。
  const { unreported, needRetry } = finishBlockers(platformIds, results)
  if (unreported.length) throw new RangeError(`PLATFORMS_NOT_REPORTED:${unreported.join(',')}`)
  if (needRetry.length) throw new RangeError(`RETRY_REQUIRED:${needRetry.join(',')}`)
  // #743：收尾前必须先交复盘（action: retro），且复盘要晚于最后一次平台回报。
  const retro = await readRetro(db, id)
  if (!retro) throw new RangeError('RETRO_REQUIRED')
  const lastReportedAt = Math.max(0, ...rows.map((result) => Number(result.reported_at) || 0))
  if ((Number(retro.updated_at) || 0) < lastReportedAt) throw new RangeError('RETRO_STALE')
  const status = summarizeJobStatus(platformIds, results)
  await db
    .prepare(`UPDATE distribution_jobs SET status = ?, token_hash = '', token_expires_at = 0, finished_at = ?, updated_at = ?
      WHERE id = ? AND status IN ('pending', 'claimed')`)
    .bind(status, now, now, id)
    .run()
  const succeeded = results.filter((result) => SUCCESS_RESULT_STATUSES.includes(result.status)).length
  const last = rows[rows.length - 1] || {}
  const advice = executorAdvice({
    agent: last.agent || row.agent_client,
    model: last.model || row.agent_model,
    succeeded,
    total: executedPlatformIds(platformIds, results).length,
  })
  return advice ? { ok: true, status, advice } : { ok: true, status }
}

// 超过计划时间这么久还没人领的观点帖已经过时，读台账时自动取消（#897）。
export const SHORT_JOB_STALE_AFTER_MS = 24 * 60 * 60 * 1000

// 读台账前的惰性清理（#897），只动已经没人能继续推进的任务：
// - 领取后 token 已过期的 claimed：一条回报都没有的退回 pending（站长或调度重新签发即可再领）；
//   已有回报的按已报结果收尾，未报平台不算成功。
// - 观点帖（short）计划时间过去 24 小时仍未领取：取消。
// 长文待领取不自动取消，留给站长判断。
export async function sweepStaleDistributionJobs(db, now = Date.now()) {
  const summary = { released: 0, settled: 0, expired: 0 }
  const { results: stale } = await db
    .prepare(`SELECT id, platforms_json FROM distribution_jobs
      WHERE status = 'claimed' AND token_expires_at <= ?`)
    .bind(now)
    .all()
  for (const row of stale || []) {
    const results = (await readResults(db, row.id)).map((result) => ({ platformId: result.platform_id, status: result.status }))
    if (!results.length) {
      const changed = await db
        .prepare(`UPDATE distribution_jobs SET status = 'pending', claimed_at = NULL, claimed_by = '', token_hash = '', token_expires_at = 0, updated_at = ?
          WHERE id = ? AND status = 'claimed' AND token_expires_at <= ?`)
        .bind(now, row.id, now)
        .run()
      if (changed.meta?.changes) {
        summary.released += 1
      }
      continue
    }
    const status = summarizeJobStatus(parseJson(row.platforms_json, []), results)
    const changed = await db
      .prepare(`UPDATE distribution_jobs SET status = ?, token_hash = '', token_expires_at = 0, finished_at = ?, updated_at = ?
        WHERE id = ? AND status = 'claimed' AND token_expires_at <= ?`)
      .bind(status, now, now, row.id, now)
      .run()
    if (changed.meta?.changes) {
      summary.settled += 1
    }
  }
  const { results: overdue } = await db
    .prepare(`SELECT id FROM distribution_jobs
      WHERE status = 'pending' AND content_shape = 'short' AND COALESCE(planned_at, created_at) <= ?`)
    .bind(now - SHORT_JOB_STALE_AFTER_MS)
    .all()
  for (const row of overdue || []) {
    const changed = await db
      .prepare(`UPDATE distribution_jobs SET status = 'cancelled', token_hash = '', token_expires_at = 0, finished_at = ?, updated_at = ?
        WHERE id = ? AND status = 'pending'`)
      .bind(now, now, row.id)
      .run()
    if (changed.meta?.changes) {
      summary.expired += 1
    }
  }
  return summary
}

// #743 执行者复盘：收尾前提交，可重复提交覆盖。被拒、重试、有平台未成功时，issues 不能为空。
export async function reportDistributionRetro(db, id, token, raw, now = Date.now()) {
  const row = await authorizeAgent(db, id, token, now)
  if (!row) return null
  const platformIds = parseJson(row.platforms_json, [])
  const retro = normalizeDistributionRetro(raw, { platformIds })
  const results = (await readResults(db, id)).map((result) => ({
    platformId: result.platform_id,
    status: result.status,
    attempts: result.attempts,
  }))
  const events = (await readEvents(db, id)).filter((event) => event.action !== 'retro')
  const signals = retroSignals({ results, events, successStatuses: SUCCESS_RESULT_STATUSES })
  if (signals.length && !retro.issues.length) throw new RangeError(`RETRO_ISSUES_REQUIRED:${signals.join(';')}`)
  await db
    .prepare(`INSERT INTO distribution_job_retros (job_id, agent, model, summary, issues_json, suggestions_json, note_feedback_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(job_id) DO UPDATE SET agent = excluded.agent, model = excluded.model, summary = excluded.summary,
        issues_json = excluded.issues_json, suggestions_json = excluded.suggestions_json,
        note_feedback_json = excluded.note_feedback_json, updated_at = excluded.updated_at`)
    .bind(
      id,
      retro.agent,
      retro.model,
      retro.summary,
      JSON.stringify(retro.issues),
      JSON.stringify(retro.suggestions),
      JSON.stringify(retro.noteFeedback),
      now,
      now,
    )
    .run()
  return { ok: true, issues: retro.issues.length, signals }
}

// #743 拒绝事件：只记 token 有效的请求被 400 拒绝的情况，作为复盘与后台汇总的客观信号。尽力而为，失败不影响原响应。
export async function recordDistributionJobEvent(db, id, token, { action = '', platformId = '', agent = '', model = '', code = '' } = {}, now = Date.now()) {
  try {
    const executor = normalizeExecutor({ agent, model })
    const row = await authorizeAgent(db, id, token, now)
    if (!row || !code) return false
    const platformIds = parseJson(row.platforms_json, [])
    await db
      .prepare(`INSERT INTO distribution_job_events (job_id, platform_id, action, code, agent, model, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(
        id,
        platformIds.includes(String(platformId)) ? String(platformId) : '',
        line(action, 20),
        line(code, 200),
        line(executor.agent, 60),
        line(executor.model, 100),
        now,
      )
      .run()
    return true
  } catch {
    return false
  }
}

// 后台「执行者表现」：按智能体 · 模型统计逐平台回报的成功率，附换模型建议。
export async function summarizeDistributionExecutors(db) {
  const { results: rows } = await db
    .prepare(`SELECT agent, model, COUNT(*) AS total, COUNT(DISTINCT job_id) AS jobs,
        SUM(CASE WHEN status IN ('published', 'reviewing') THEN 1 ELSE 0 END) AS succeeded,
        SUM(CASE WHEN attempts > 1 THEN 1 ELSE 0 END) AS retried,
        MAX(reported_at) AS lastReportedAt
      FROM distribution_job_results
      WHERE (TRIM(agent) != '' OR TRIM(model) != '') AND status != 'skipped'
      GROUP BY agent, model
      ORDER BY lastReportedAt DESC`)
    .all()
  return (rows || []).map((row) => {
    const total = Number(row.total) || 0
    const succeeded = Number(row.succeeded) || 0
    return {
      agent: row.agent,
      model: row.model,
      label: executorLabel(row),
      jobs: Number(row.jobs) || 0,
      total,
      succeeded,
      retried: Number(row.retried) || 0,
      successRate: total ? succeeded / total : 0,
      fast: isFastModel(row.model),
      lastReportedAt: row.lastReportedAt,
      advice: executorAdvice({ agent: row.agent, model: row.model, succeeded, total }),
    }
  })
}

export const NO_STORE = { 'Cache-Control': 'private, no-store' }

// 路由共用的错误映射：入参错误 400，任务表未建 503 MIGRATION_REQUIRED。
export function distributionJobErrorResponse(error, label) {
  if (error instanceof RangeError || error instanceof SyntaxError) {
    return Response.json({ error: error.message }, { status: 400, headers: NO_STORE })
  }
  console.error(`${label} failed`, error?.message)
  const missing = isMissingTable(error)
  return Response.json({ error: missing ? 'MIGRATION_REQUIRED' : 'DISTRIBUTION_JOBS_UNAVAILABLE' }, { status: 503, headers: NO_STORE })
}
