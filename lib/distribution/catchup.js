import { listCatchupBatches, syncCatchupBatchCompletion } from './catchupBatches.js'

// 全历史结果按文章、平台归并。成功证据优先，避免后续失败覆盖已发布记录。
export async function distributionHistory(db) {
  const { results: jobs } = await db.prepare(
    `SELECT id, content_key, content_shape, title, url, status, platforms_json, catchup_order, catchup_batch_id, planned_at, admin_note FROM distribution_jobs`,
  ).all()
  const { results } = await db.prepare('SELECT job_id, platform_id, status, article_url, reported_at FROM distribution_job_results ORDER BY reported_at').all()
  const groups = new Map()
  const byId = new Map()
  for (const job of jobs) {
    const key = `${job.content_shape || 'article'}:${job.content_key || job.url || job.id}`
    if (!groups.has(key)) groups.set(key, { title: job.title, url: job.url, platforms: {}, jobs: [] })
    const group = groups.get(key)
    group.jobs.push(job)
    byId.set(job.id, group)
    for (const id of JSON.parse(job.platforms_json)) {
      if (!group.platforms[id] || group.platforms[id].status === 'cancelled') {
        group.platforms[id] = { status: job.status === 'cancelled' ? 'cancelled' : 'pending' }
      }
    }
  }
  for (const result of results) {
    const group = byId.get(result.job_id)
    if (!group) continue
    const previous = group.platforms[result.platform_id]
    if (previous?.status === 'published' || (previous?.status === 'reviewing' && result.status !== 'published')) continue
    group.platforms[result.platform_id] = { status: result.status, articleUrl: result.article_url }
  }
  const counts = { published: 0, reviewing: 0, pending: 0, failed: 0, skipped: 0, cancelled: 0 }
  const bucket = (status) => status === 'reviewing' ? 'published' : Object.hasOwn(counts, status) ? status : status === 'draft' ? 'pending' : 'failed'
  const articles = { ...counts }
  const backlogByBatch = new Map()
  for (const group of groups.values()) {
    const states = Object.values(group.platforms).map((r) => bucket(r.status))
    for (const state of states) counts[state]++
    const state = ['failed', 'pending', 'published', 'skipped', 'cancelled'].find((s) => states.includes(s)) || 'pending'
    articles[state]++
    for (const job of group.jobs.filter((j) => j.catchup_order != null)) {
      const remaining = Object.entries(group.platforms)
        .filter(([, r]) => !['published', 'reviewing', 'skipped', 'cancelled'].includes(r.status))
        .map(([id]) => id)
      const item = {
        id: job.id,
        batchId: job.catchup_batch_id || null,
        order: job.catchup_order,
        title: job.title,
        url: job.url,
        status: job.status,
        plannedAt: job.planned_at,
        adminNote: job.admin_note,
        platforms: group.platforms,
        remaining,
        complete: !remaining.length,
      }
      const batchKey = job.catchup_batch_id || ''
      if (!backlogByBatch.has(batchKey)) backlogByBatch.set(batchKey, [])
      backlogByBatch.get(batchKey).push(item)
    }
  }

  let batchRows = []
  try {
    batchRows = await listCatchupBatches(db)
  } catch {
    batchRows = []
  }

  const catchupBatches = []
  for (const row of batchRows) {
    const items = (backlogByBatch.get(row.id) || []).sort((a, b) => a.order - b.order)
    backlogByBatch.delete(row.id)
    const completed = items.filter((item) => item.complete).length
    if (items.length) {
      await syncCatchupBatchCompletion(db, row.id, { complete: completed, total: items.length })
    }
    catchupBatches.push({
      id: row.id,
      title: row.title,
      note: row.note || '',
      status: items.length && completed >= items.length ? 'completed' : row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      completed,
      total: items.length,
      items,
    })
  }
  for (const [batchKey, items] of backlogByBatch) {
    if (!items.length) continue
    const sorted = items.sort((a, b) => a.order - b.order)
    const completed = sorted.filter((item) => item.complete).length
    catchupBatches.push({
      id: batchKey || 'orphan',
      title: '未关联批次的补发',
      note: '',
      status: completed >= sorted.length ? 'completed' : 'active',
      createdAt: 0,
      updatedAt: 0,
      completed,
      total: sorted.length,
      items: sorted,
    })
  }

  const backlog = catchupBatches
    .flatMap((batch) => batch.items)
    .sort((a, b) => {
      const batchA = catchupBatches.find((batch) => batch.id === a.batchId)
      const batchB = catchupBatches.find((batch) => batch.id === b.batchId)
      const createdA = batchA?.createdAt ?? 0
      const createdB = batchB?.createdAt ?? 0
      if (createdA !== createdB) return createdA - createdB
      return a.order - b.order
    })

  return {
    articleCount: groups.size,
    articles,
    platforms: counts,
    catchupBatches,
    backlog,
  }
}

function batchClaimOrder(catchupBatches) {
  return catchupBatches
    .filter((batch) => batch.status === 'active' && batch.items.length)
    .sort((a, b) => a.createdAt - b.createdAt || String(a.id).localeCompare(String(b.id)))
}

async function catchupPlan(db, history, now, { batchId } = {}) {
  const day = new Date(now + 8 * 3600000).toISOString().slice(0, 10)
  const { results } = await db.prepare('SELECT DISTINCT job_id FROM distribution_catchup_days WHERE day < ?').bind(day).all()
  const claimedBefore = new Set(results.map((row) => row.job_id))
  const batches = batchId
    ? history.catchupBatches.filter((batch) => batch.id === batchId)
    : batchClaimOrder(history.catchupBatches)
  const queue = batches.flatMap((batch) => batch.items)
  const next = queue.find((job) => !job.complete && job.status !== 'paused' && !claimedBefore.has(job.id) && (!job.plannedAt || job.plannedAt <= now))
  return { day, next, batchId: next?.batchId ?? batchId ?? null }
}

export async function readCatchupDay(db, history, now = Date.now(), options = {}) {
  const { day, next } = await catchupPlan(db, history, now, options)
  const allocation = await db.prepare('SELECT job_id FROM distribution_catchup_days WHERE day = ?').bind(day).first()
  const allocated = allocation?.job_id ? history.backlog.find((item) => item.id === allocation.job_id) : null
  const paused = allocated?.status === 'paused'
  return {
    day,
    claimed: !!allocation,
    jobId: paused ? null : (allocation?.job_id ?? next?.id ?? null),
    batchId: paused ? null : (allocation?.job_id ? allocated?.batchId ?? null : next?.batchId ?? null),
    now,
  }
}

export async function claimCatchupDay(db, now = Date.now(), options = {}) {
  const history = await distributionHistory(db)
  const { day, next } = await catchupPlan(db, history, now, options)
  // INSERT OR IGNORE 的主键约束在并发请求下仍保证同日只有一篇。
  if (next) {
    await db.prepare('INSERT OR IGNORE INTO distribution_catchup_days(day, job_id, created_at) VALUES (?, ?, ?)').bind(day, next.id, now).run()
  }
  const allocation = await db.prepare('SELECT job_id FROM distribution_catchup_days WHERE day = ?').bind(day).first()
  const allocated = history.backlog.find((item) => item.id === allocation?.job_id) || null
  const job = allocated?.status === 'paused' ? null : allocated
  return {
    day,
    regularArticleLimit: 2,
    catchupArticleLimit: 1,
    batchId: job?.batchId ?? null,
    job,
  }
}