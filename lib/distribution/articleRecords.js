// 任务台按文章记一条。同一 contentKey + 形态的多次执行是智能体拆批策略，列表里合成一行。

import { DISTRIBUTION_AGENT_PLATFORM_IDS, DISTRIBUTION_SHORT_AGENT_PLATFORM_IDS } from './playbooks.js'
import { SUCCESS_RESULT_STATUSES } from './resultRules.js'

const ACTIVE_STATUSES = ['pending', 'claimed']

const PLATFORM_RANK = new Map()
for (const id of [...DISTRIBUTION_AGENT_PLATFORM_IDS, ...DISTRIBUTION_SHORT_AGENT_PLATFORM_IDS]) {
  if (!PLATFORM_RANK.has(id)) PLATFORM_RANK.set(id, PLATFORM_RANK.size)
}

function byCreated(a, b) {
  return (a.createdAt || 0) - (b.createdAt || 0) || String(a.id).localeCompare(String(b.id))
}

function summarizePlatforms(platformIds, results) {
  if (!platformIds.length) return 'failed'
  const succeeded = new Set(
    results.filter((result) => SUCCESS_RESULT_STATUSES.includes(result.status)).map((result) => result.platformId),
  )
  const count = platformIds.filter((id) => succeeded.has(id)).length
  if (count === platformIds.length) return 'done'
  return count === 0 ? 'failed' : 'partial'
}

function unionPlatformIds(jobs) {
  const ids = []
  for (const job of jobs) {
    for (const id of job.platformIds || []) {
      if (id && !ids.includes(id)) ids.push(id)
    }
  }
  return [...ids].sort((a, b) => {
    const rankA = PLATFORM_RANK.has(a) ? PLATFORM_RANK.get(a) : 1000
    const rankB = PLATFORM_RANK.has(b) ? PLATFORM_RANK.get(b) : 1000
    if (rankA !== rankB) return rankA - rankB
    return ids.indexOf(a) - ids.indexOf(b)
  })
}

function latestResults(jobs, platformIds) {
  const byPlatform = new Map()
  for (const job of [...jobs].sort(byCreated)) {
    for (const result of job.results || []) {
      const prev = byPlatform.get(result.platformId)
      if (!prev || (result.reportedAt || 0) >= (prev.reportedAt || 0)) byPlatform.set(result.platformId, result)
    }
  }
  return platformIds.map((id) => byPlatform.get(id)).filter(Boolean)
}

function articleRecordKey(job) {
  const contentKey = String(job?.contentKey || '').trim()
  if (!contentKey) return ''
  return `${job.contentShape || 'article'}\n${contentKey}`
}

function summarizePass(job, index) {
  return {
    passIndex: index + 1,
    id: job.id,
    status: job.status,
    platformIds: job.platformIds || [],
    plannedAt: job.plannedAt || job.createdAt || 0,
    createdAt: job.createdAt || 0,
    claimedAt: job.claimedAt ?? null,
    finishedAt: job.finishedAt ?? null,
    tokenExpiresAt: ACTIVE_STATUSES.includes(job.status) ? (job.tokenExpiresAt || 0) : 0,
  }
}

function singleRecord(job) {
  return {
    ...job,
    memberIds: [job.id],
    passes: [summarizePass(job, 0)],
    passCount: 1,
    sortAt: job.createdAt || 0,
    invokedByValues: job.invokedBy ? [job.invokedBy] : [],
  }
}

function mergeArticleJobs(jobs) {
  const ordered = [...jobs].sort(byCreated)
  const live = ordered.filter((job) => job.status !== 'cancelled')
  const source = live.length ? live : ordered
  const active = source.filter((job) => ACTIVE_STATUSES.includes(job.status))
  const head = [...(active.length ? active : source)].sort(byCreated).at(-1)
  const platformIds = unionPlatformIds(source)
  const platformModes = {}
  for (const job of source) Object.assign(platformModes, job.platformModes || {})
  const results = latestResults(source, platformIds)
  let status = 'cancelled'
  if (live.length) {
    if (source.some((job) => job.status === 'claimed')) status = 'claimed'
    else if (source.some((job) => job.status === 'pending')) status = 'pending'
    else status = summarizePlatforms(platformIds, results)
  }
  const notes = []
  for (const job of ordered) {
    const note = String(job.adminNote || '').trim()
    if (note && !notes.includes(note)) notes.push(note)
  }
  const retros = ordered.map((job) => job.retro).filter(Boolean).sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0))
  const events = ordered.flatMap((job) => job.events || []).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
  const claimedAt = source.map((job) => job.claimedAt).filter((value) => value != null).sort((a, b) => a - b)[0] ?? null
  const finishedAts = source.map((job) => job.finishedAt).filter((value) => value != null)
  const invokedByValues = [...new Set(ordered.map((job) => job.invokedBy).filter(Boolean))]
  return {
    ...head,
    memberIds: ordered.map((job) => job.id),
    passes: ordered.map((job, index) => summarizePass(job, index)),
    passCount: ordered.length,
    platformIds,
    platformModes,
    results,
    status,
    plannedAt: Math.min(...ordered.map((job) => job.plannedAt || job.createdAt || 0)),
    createdAt: ordered[0].createdAt,
    claimedAt,
    finishedAt: active.length ? null : (finishedAts.length ? Math.max(...finishedAts) : null),
    updatedAt: Math.max(...ordered.map((job) => job.updatedAt || 0)),
    adminNote: notes.join('\n'),
    retro: retros.at(-1) || null,
    events,
    tokenExpiresAt: active.length ? head.tokenExpiresAt || 0 : 0,
    searchText: ordered.map((job) => job.searchText || '').join('\n'),
    sortAt: ordered.at(-1).createdAt || 0,
    invokedByValues,
  }
}

// 没有内容键的任务无法判断是不是同一篇，保持一行一条。
export function groupDistributionJobsByArticle(jobs) {
  const groups = new Map()
  const singles = []
  for (const job of jobs || []) {
    const key = articleRecordKey(job)
    if (!key) {
      singles.push(singleRecord(job))
      continue
    }
    const list = groups.get(key) || []
    list.push(job)
    groups.set(key, list)
  }
  const merged = [...groups.values()].map((list) => (list.length === 1 ? singleRecord(list[0]) : mergeArticleJobs(list)))
  return [...merged, ...singles].sort((a, b) => (b.sortAt || 0) - (a.sortAt || 0) || String(b.id).localeCompare(String(a.id)))
}

export function presentArticleRecord(job) {
  const { searchText, sortAt, invokedByValues, ...record } = job
  return record
}
