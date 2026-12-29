// T3 interval anchor. Update with the task if it is rescheduled.
// Manual runs and delayed reports must never move this estimate.
const anchor = Date.parse('2026-12-29T09:45:21.380Z')
const interval = 2 * 60 * 60 * 1000

export function syncClock(now, latest) {
  const slot = Math.floor((now - anchor) / interval)
  const next = anchor + Math.max(0, slot + 1) * interval
  const due = next - interval
  const waiting = due >= anchor && (!latest || latest < due)
  const seconds = Math.ceil((next - now) / 1000)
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
