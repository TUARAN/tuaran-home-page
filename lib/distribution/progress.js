// 列表与筛选共用合并行的最新平台回报。执行状态 done 也可能包含审核中的平台。
export function distributionProgress(job, platformId = '') {
  const counts = { total: 0, published: 0, reviewing: 0, failed: 0, pending: 0, skipped: 0, cancelled: 0 }
  const results = new Map((job.results || []).map((item) => [item.platformId, item.status]))
  for (const id of new Set(job.platformIds)) {
    if (platformId && id !== platformId) continue
    const status = results.get(id)
    counts.total++
    if (!status && job.status === 'cancelled') counts.cancelled++
    else if (!status || status === 'draft') counts.pending++
    else counts[status]++
  }
  return counts
}

const PROGRESS_FILTERS = ['published', 'reviewing', 'failed', 'pending']

// 每个进度按篇计数，同一篇可出现在多个进度中。切换进度不改变其他入口的数量。
export function filterDistributionProgress(records, { platform, progress }) {
  const progressCounts = { all: records.length, published: 0, reviewing: 0, failed: 0, pending: 0 }
  const filter = PROGRESS_FILTERS.includes(progress) ? progress : ''
  const jobs = records.filter((job) => {
    const counts = distributionProgress(job, platform)
    for (const key of PROGRESS_FILTERS) {
      if (counts[key]) progressCounts[key]++
    }
    return !filter || counts[filter] > 0
  })
  return { jobs, progressCounts }
}
