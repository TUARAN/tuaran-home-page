import { setTimeout as sleep } from 'node:timers/promises'
import { performance } from 'node:perf_hooks'

export const acceptedAt = () => performance.now()
export async function waitForCard(at, clock = acceptedAt, pause = sleep) {
  if (!Number.isFinite(at)) return
  // Timer resolution may wake us just before the full interval.
  for (let ms; (ms = 500 - (clock() - at)) > 0;) await pause(Math.ceil(ms))
}

// Local only. Keep bounded counts per minute, never callback content or identifiers.
export function intakeCounters(db) {
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS mango_intake (
      minute INTEGER, stage TEXT, n INTEGER NOT NULL, PRIMARY KEY(minute,stage))`)
    const inc = db.prepare(`INSERT INTO mango_intake VALUES(?,?,1)
      ON CONFLICT(minute,stage) DO UPDATE SET n=n+1`)
    const prune = db.prepare('DELETE FROM mango_intake WHERE minute<?')
    let last
    const stages = new Set(['received','busy','address','oversize','parse','invalid','duplicate',
      'limited','silent','queued','error','float_reply','float_action','float_invalid'])
    return stage => {
      if (!stages.has(stage)) return
      try {
        const minute = Math.floor(Date.now()/60000)
        if (minute !== last) { prune.run(minute-1439); last=minute }
        inc.run(minute,stage)
      } catch { /* Diagnostics cannot interrupt the queue. */ }
    }
  } catch { return () => {} }
}
