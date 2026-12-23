// 任务台状态展示：把等待中的任务分成待处理（人工判断）与排队中（定时任务接手）。

import { isScheduledInvoker } from './invokers.js'

export const DISTRIBUTION_STATUS_META = Object.freeze({
  todo: { label: '待处理', tone: 'warning' },
  queued: { label: '排队中', tone: 'info' },
  claimed: { label: '执行中', tone: 'info' },
  paused: { label: '已暂停', tone: 'neutral' },
  done: { label: '分发完成', tone: 'success' },
  partial: { label: '部分完成', tone: 'warning' },
  failed: { label: '失败', tone: 'danger' },
  cancelled: { label: '已取消', tone: 'neutral' },
})

export const DISTRIBUTION_STATUS_FILTER_OPTIONS = Object.freeze([
  ['todo', '待处理'],
  ['queued', '排队中'],
  ['claimed', '执行中'],
  ['paused', '已暂停'],
  ['done', '分发完成'],
  ['partial', '部分完成'],
  ['failed', '失败'],
  ['cancelled', '已取消'],
])

export const DISTRIBUTION_FILTER_STATUSES = Object.freeze([
  ...DISTRIBUTION_STATUS_FILTER_OPTIONS.map(([value]) => value),
  'pending',
])

export function distributionQueueKind(job) {
  if (!job || job.status !== 'pending') return ''
  if (job.queueKind === 'todo' || job.queueKind === 'queued') return job.queueKind
  if (job.catchupOrder != null || isScheduledInvoker(job.invokedBy)) return 'queued'
  const values = Array.isArray(job.invokedByValues) ? job.invokedByValues : []
  return values.some(isScheduledInvoker) ? 'queued' : 'todo'
}

export function distributionDisplayStatus(job) {
  const queueKind = distributionQueueKind(job)
  const key = queueKind || job?.status || 'todo'
  const meta = DISTRIBUTION_STATUS_META[key] || { label: key, tone: 'neutral' }
  return { key, ...meta }
}
