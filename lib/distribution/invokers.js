// 分发任务的调用者（谁触发建任务）：与执行者（谁领取并回报）区分，后台任务台显示。

export const DISTRIBUTION_JOB_INVOKERS = Object.freeze(['owner_manual', 't3_schedule', 'grokbot_schedule'])

export const DISTRIBUTION_JOB_INVOKER_LABELS = Object.freeze({
  owner_manual: '站长手动',
  t3_schedule: 'T3 定时',
  grokbot_schedule: 'Grokbot 定时',
})

export function normalizeInvokedBy(value, { createdBy = '' } = {}) {
  const raw = String(value ?? '').trim().toLowerCase().replace(/-/g, '_')
  if (raw === 't3_schedule' || raw === 't3') return 't3_schedule'
  if (raw === 'grokbot_schedule' || raw === 'grokbot') return 'grokbot_schedule'
  if (raw === 'owner_manual' || raw === 'manual') return 'owner_manual'
  const by = String(createdBy ?? '').trim().toLowerCase().replace(/-/g, '_')
  if (by === 't3_schedule' || by === 't3') return 't3_schedule'
  if (by === 'grokbot_schedule' || by === 'grokbot') return 'grokbot_schedule'
  return 'owner_manual'
}

export function isScheduledInvoker(value) {
  const normalized = normalizeInvokedBy(value)
  return normalized === 't3_schedule' || normalized === 'grokbot_schedule'
}

export function invokedByLabel(value) {
  return DISTRIBUTION_JOB_INVOKER_LABELS[normalizeInvokedBy(value)] || DISTRIBUTION_JOB_INVOKER_LABELS.owner_manual
}

// 列表 / 迁移未跑时的展示兜底：计划时间明显晚于创建时间，视为定时建单。
export function inferInvokedBy({ invokedBy = '', plannedAt = 0, createdAt = 0 } = {}) {
  const normalized = normalizeInvokedBy(invokedBy)
  if (isScheduledInvoker(normalized)) return normalized
  const planned = Number(plannedAt) || 0
  const created = Number(createdAt) || 0
  if (planned > created + 60_000) return 'grokbot_schedule'
  return normalized
}
