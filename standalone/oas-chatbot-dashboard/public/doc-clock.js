// Fallback for historical deployments without a live schedule.
const anchor = Date.parse('2026-12-29T09:45:57.019Z')
const interval = 2 * 60 * 60 * 1000

export function syncClock(now, latest, scheduled) {
  const slot = Math.floor((now - anchor) / interval)
  const next = scheduled ?? anchor + Math.max(0, slot + 1) * interval
  const due = scheduled ?? next - interval
  const waiting = due >= anchor && (!latest || latest < due)
  const seconds = Math.max(0, Math.ceil((next - now) / 1000))
  const countdown = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':')
  return {
    next,
    countdown,
    waiting,
    delayed: waiting && now - due >= 30 * 60000,
  }
}
