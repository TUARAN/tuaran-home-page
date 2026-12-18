// 全历史结果按文章、平台归并。成功证据优先，避免后续失败覆盖已发布记录。
export async function distributionHistory(db) {
  const { results: jobs } = await db.prepare(`SELECT id, content_key, content_shape, title, url, status, platforms_json, catchup_order, planned_at, admin_note FROM distribution_jobs`).all()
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
      if (!group.platforms[id] || group.platforms[id].status === 'cancelled') group.platforms[id] = { status: job.status === 'cancelled' ? 'cancelled' : 'pending' }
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
  const backlog = []
  for (const group of groups.values()) {
    const states = Object.values(group.platforms).map((r) => bucket(r.status))
    for (const state of states) counts[state]++
    const state = ['failed', 'pending', 'published', 'skipped', 'cancelled'].find((s) => states.includes(s)) || 'pending'
    articles[state]++
    for (const job of group.jobs.filter((j) => j.catchup_order != null)) {
      const remaining = Object.entries(group.platforms).filter(([, r]) => !['published', 'reviewing', 'skipped', 'cancelled'].includes(r.status)).map(([id]) => id)
      backlog.push({ id: job.id, order: job.catchup_order, title: job.title, url: job.url, plannedAt: job.planned_at, adminNote: job.admin_note, platforms: group.platforms, remaining, complete: !remaining.length })
    }
  }
  return { articleCount: groups.size, articles, platforms: counts, backlog: backlog.sort((a, b) => a.order - b.order) }
}

async function catchupPlan(db, history, now) {
  const day = new Date(now + 8 * 3600000).toISOString().slice(0, 10)
  const { results } = await db.prepare('SELECT DISTINCT job_id FROM distribution_catchup_days WHERE day < ?').bind(day).all()
  const claimedBefore = new Set(results.map((row) => row.job_id))
  const next = history.backlog.find((job) => !job.complete && !claimedBefore.has(job.id) && (!job.plannedAt || job.plannedAt <= now))
  return { day, next }
}

export async function readCatchupDay(db, history, now = Date.now()) {
  const { day, next } = await catchupPlan(db, history, now)
  const allocation = await db.prepare('SELECT job_id FROM distribution_catchup_days WHERE day = ?').bind(day).first()
  return { day, claimed: !!allocation, jobId: allocation?.job_id ?? next?.id ?? null, now }
}

export async function claimCatchupDay(db, now = Date.now()) {
  const history = await distributionHistory(db)
  const { day, next } = await catchupPlan(db, history, now)
  // INSERT OR IGNORE 的主键约束在并发请求下仍保证同日只有一篇。
  if (next) await db.prepare('INSERT OR IGNORE INTO distribution_catchup_days(day, job_id, created_at) VALUES (?, ?, ?)').bind(day, next.id, now).run()
  const allocation = await db.prepare('SELECT job_id FROM distribution_catchup_days WHERE day = ?').bind(day).first()
  return { day, regularArticleLimit: 2, catchupArticleLimit: 1, job: history.backlog.find((job) => job.id === allocation?.job_id) || null }
}
