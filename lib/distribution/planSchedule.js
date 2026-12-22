// 站内文章点击分发时的默认计划：下一个北京时间 06:30 / 14:30 时段。

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
export const DISTRIBUTION_SLOT_MINUTES = Object.freeze([6 * 60 + 30, 14 * 60 + 30])

export function nextDistributionPlanAt(now = Date.now()) {
  const current = Number(now)
  if (!Number.isFinite(current)) return current
  const beijing = new Date(current + BEIJING_OFFSET_MS)
  const dayStart = Date.UTC(beijing.getUTCFullYear(), beijing.getUTCMonth(), beijing.getUTCDate())
  for (const minutes of DISTRIBUTION_SLOT_MINUTES) {
    const slot = dayStart + minutes * 60_000 - BEIJING_OFFSET_MS
    if (slot > current) return slot
  }
  return dayStart + DAY_MS + DISTRIBUTION_SLOT_MINUTES[0] * 60_000 - BEIJING_OFFSET_MS
}
