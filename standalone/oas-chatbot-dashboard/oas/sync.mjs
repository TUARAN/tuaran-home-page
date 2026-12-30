import { permitsReport, reconcile } from './doc-approval.mjs'
import { createHmac, timingSafeEqual } from 'node:crypto'

// Separate from login and the Ed25519 audit feed. Accept only the two local report formats.
export function signedPayload(request, raw, env, now = Date.now()) {
  const key = env.REPORT_KEY
  const signature = request.headers.get('x-report-signature') || ''
  if (!/^[a-f0-9]{64}$/.test(key) || !/^[a-f0-9]{64}$/.test(signature)) return 403
  const expected = createHmac('sha256', key).update(raw).digest()
  if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) return 403
  let payload
  try {
    payload = JSON.parse(raw)
  } catch {
    return 400
  }
  if (!Number.isSafeInteger(payload?.sent) || Math.abs(now - payload.sent) > 300000) return 400
  return payload
}

export function receiveReport(request, raw, env, now = Date.now()) {
  const payload = signedPayload(request, raw, env, now)
  if (typeof payload === 'number') return payload
  const { source, started, finished, report, sent } = payload
  if (
    !Number.isSafeInteger(started) ||
    started < 1e12 ||
    started > sent ||
    !report ||
    typeof report !== 'object' ||
    Array.isArray(report)
  )
    return 400
  const db = env.HEALTH
  if (source === 'docs' && report.biz?.state && report.play?.state) {
    if (!permitsReport(db, started, report)) return 409
    db.batch([
      db
        .prepare(
          'INSERT INTO mango_doc_checks(started,report) VALUES(?,?) ON CONFLICT(started) DO UPDATE SET report=excluded.report',
        )
        .bind(started, JSON.stringify(report)),
    ])
    reconcile(db, now)
  } else if (
    ['mac', 'mac-prod'].includes(source) &&
    Number.isSafeInteger(finished) &&
    finished >= started &&
    finished <= sent
  ) {
    db.batch([
      db
        .prepare('INSERT OR IGNORE INTO checks(started,finished,source,report) VALUES(?,?,?,?)')
        .bind(started, finished, source, JSON.stringify(report)),
    ])
  } else return 400
  return 204
}
