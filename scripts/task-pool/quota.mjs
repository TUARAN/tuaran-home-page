import { readdirSync, statSync, openSync, readSync, closeSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

export function snapshot(event) {
  const { payload, timestamp } = event
  const r = payload?.rate_limits
  const at = Date.parse(timestamp)
  if (payload?.type !== 'token_count' || r?.limit_id !== 'codex' || !Number.isFinite(at)) return []
  const rows = [r.primary, r.secondary].filter(Boolean)
  if (
    !rows.every(
      (w) =>
        Number.isFinite(w.used_percent) &&
        w.used_percent >= 0 &&
        w.used_percent <= 100 &&
        Number.isSafeInteger(w.resets_at) &&
        w.resets_at > 0,
    )
  )
    return []
  return rows.map((w) => ({
    left: Math.floor(100 - w.used_percent),
    reset: w.resets_at * 1000,
    at,
    minutes: w.window_minutes,
  }))
}
// Read recent tails only. No prompts, file names or account metadata leave this function.
export function quota() {
  const files = []
  for (let day = 0; day < 3; day++) {
    const date = new Date(Date.now() - day * 86400000)
    for (const folder of new Set([date.toISOString().slice(0, 10), date.toLocaleDateString('sv-SE')])) {
      const dir = join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'sessions', ...folder.split('-'))
      try {
        for (const name of readdirSync(dir).filter((s) => s.endsWith('.jsonl'))) {
          const path = join(dir, name)
          files.push({ path, ...statSync(path) })
        }
      } catch {}
    }
  }
  let best = []
  for (const { path, size } of files.sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, 12)) {
    let fd
    try {
      fd = openSync(path, 'r')
      const buf = Buffer.alloc(Math.min(size, 512 * 1024))
      readSync(fd, buf, 0, buf.length, size - buf.length)
      for (const line of buf.toString().split('\n').reverse()) {
        if (!line.includes('"rate_limits"')) continue
        let rows
        try {
          rows = snapshot(JSON.parse(line))
        } catch {
          continue
        }
        if (!rows.length) continue
        if (rows[0].at > (best[0]?.at || 0)) best = rows
        break
      }
    } catch {
    } finally {
      if (fd !== undefined) closeSync(fd)
    }
  }
  return best
}
