import { readHistory } from './history.js'

// Input has already been filtered by cleanReport. Never spread a private row.
export function publicRun({ started, finished, report }) {
  const minute = Math.floor(started / 60000) * 60000
  const round = (ms) => Math.max(100, Math.round(ms / 100) * 100)
  const items = {}
  for (const [key, item] of Object.entries(report)) {
    if (key === 'volume') continue
    const status = item.code === 'duplicate' ? 'partial' : item.status
    items[key] = { status }
    if (item.ms != null) items[key].ms = round(item.ms)
  }
  return {
    started: minute,
    finished: finished ? minute + round(finished - started) : null,
    report: items,
  }
}
export function onRequestGet(context) {
  return readHistory(context, publicRun, true)
}
