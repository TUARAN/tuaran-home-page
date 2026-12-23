// 任务台按文章记一条。同一 contentKey + 形态的多次执行是智能体拆批策略，列表里合成一行。

import { DISTRIBUTION_AGENT_PLATFORM_IDS, DISTRIBUTION_SHORT_AGENT_PLATFORM_IDS } from './playbooks.js'
import { SUCCESS_RESULT_STATUSES, summarizeJobStatus } from './resultRules.js'
import { distributionQueueKind } from './status.js'

const ACTIVE_STATUSES = ['pending', 'claimed']
const OPEN_STATUSES = ['pending', 'claimed', 'paused']

const PLATFORM_RANK = new Map()
for (const id of [...DISTRIBUTION_AGENT_PLATFORM_IDS, ...DISTRIBUTION_SHORT_AGENT_PLATFORM_IDS]) {
  if (!PLATFORM_RANK.has(id)) PLATFORM_RANK.set(id, PLATFORM_RANK.size)
}

function byCreated(a, b) {
  return (a.createdAt || 0) - (b.createdAt || 0) || String(a.id).localeCompare(String(b.id))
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

function receiptRank(result) {
  if (result.status === 'published') return 2
  return result.status === 'reviewing' ? 1 : 0
}

function latestResults(jobs, platformIds) {
  const byPlatform = new Map()
  for (const job of [...jobs].sort(byCreated)) {
    for (const result of job.results || []) {
      const prev = byPlatform.get(result.platformId)
      const priority = prev ? receiptRank(result) - receiptRank(prev) : 1
      if (priority > 0 || (priority === 0 && (result.reportedAt || 0) >= (prev.reportedAt || 0))) {
        byPlatform.set(result.platformId, result)
      }
    }
  }
  return platformIds.map((id) => byPlatform.get(id)).filter(Boolean)
}

function articleRecordKey(job) {
  const contentKey = String(job?.contentKey || '').trim()
  if (!contentKey) return ''
  return `${job.contentShape || 'article'}\n${contentKey}`
}

function catchupAnchorJob(jobs) {
  return (jobs || []).find((job) => job.catchupOrder != null) || null
}

// 并入补发后同篇平台执行批：无 catchup_order，不再作为普通排队领取入口。
function isCatchupMergedSibling(job, ordered) {
  const anchor = catchupAnchorJob(ordered)
  if (!anchor || job.id === anchor.id || job.catchupOrder != null) return false
  return job.status === 'pending' && !job.claimedAt && !(job.results?.length)
}

function summarizePass(job, index) {
  return {
    passIndex: index + 1,
    id: job.id,
    status: job.status,
    queueKind: distributionQueueKind(job),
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
    queueKind: distributionQueueKind(job),
    sortAt: job.createdAt || 0,
    invokedByValues: job.invokedBy ? [job.invokedBy] : [],
  }
}

function mergeArticleJobs(jobs) {
  const ordered = [...jobs].sort(byCreated)
  const live = ordered.filter((job) => job.status !== 'cancelled')
  // 补发计划只占每日名额。另建批次覆盖全部目标后，保留计划关联，不再作为执行批次或领取入口。
  const source = live.length ? live : ordered
  const platformIds = unionPlatformIds(source)
  const results = latestResults(source, platformIds)
  const handled = new Set(results.filter((r) => SUCCESS_RESULT_STATUSES.includes(r.status) || r.status === 'skipped').map((r) => r.platformId))
  const passes = ordered.filter((job) => {
    if (isCatchupMergedSibling(job, ordered)) return false
    return !(job.catchupOrder != null && job.status === 'pending'
      && !job.claimedAt && !job.results?.length && job.platformIds.length && job.platformIds.every((id) => handled.has(id)))
  })
  const active = passes.filter((job) => OPEN_STATUSES.includes(job.status))
  const head = active.at(-1) || passes.findLast((job) => job.status !== 'cancelled') || passes.at(-1)
  const platformModes = {}
  for (const job of source) Object.assign(platformModes, job.platformModes || {})
  let status = 'cancelled'
  if (live.length) {
    if (active.some((job) => job.status === 'claimed')) status = 'claimed'
    else if (active.some((job) => job.status === 'pending')) status = 'pending'
    else if (active.some((job) => job.status === 'paused')) status = 'paused'
    else status = summarizeJobStatus(platformIds, results)
  }
  const pendingActive = active.filter((job) => job.status === 'pending')
  const queueKind = status === 'pending' ? distributionQueueKind(pendingActive.at(-1) || head) : ''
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
    catchupOrder: ordered.find((job) => job.catchupOrder != null)?.catchupOrder ?? null,
    catchupBatchId: ordered.find((job) => job.catchupOrder != null)?.catchupBatchId ?? null,
    hasCoveredPlan: passes.length < ordered.length,
    passes: passes.map(summarizePass),
    passCount: passes.length,
    platformIds,
    platformModes,
    results,
    status,
    queueKind,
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

function recordOrder(a, b) {
  // 列表按分钟显示计划时间；同一分钟内先按补发顺序，再按建单时间，避免倒序混排。
  const plannedA = Math.floor((a.plannedAt || 0) / 60_000)
  const plannedB = Math.floor((b.plannedAt || 0) / 60_000)
  if (plannedA !== plannedB) return plannedB - plannedA
  const catchupA = a.catchupOrder ?? Number.MAX_SAFE_INTEGER
  const catchupB = b.catchupOrder ?? Number.MAX_SAFE_INTEGER
  if (catchupA !== catchupB) return catchupA - catchupB
  return (b.sortAt || 0) - (a.sortAt || 0) || String(b.id).localeCompare(String(a.id))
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
  return [...merged, ...singles].sort(recordOrder)
}

export function presentArticleRecord(job) {
  const { searchText, sortAt, invokedByValues, ...record } = job
  return record
}
