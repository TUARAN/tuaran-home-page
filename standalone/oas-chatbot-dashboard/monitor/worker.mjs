import { getD1 } from '../lib/db/d1.js'
import { collect } from './probes.mjs'

export async function run(db, env, started, probe = collect) {
  // Claim first. Cron redelivery must not repeat mutations or consume another sandbox.
  const claim = await db.prepare('INSERT OR IGNORE INTO checks(started) VALUES (?)').bind(started).run()
  if (!claim.meta.changes) return
  const report = await probe(env)
  await db
    .prepare('UPDATE checks SET finished=?, report=? WHERE started=?')
    .bind(Date.now(), JSON.stringify(report), started)
    .run()
}

export default {
  async scheduled(event, env) {
    await run(getD1(env), env, event.scheduledTime)
  },
}
