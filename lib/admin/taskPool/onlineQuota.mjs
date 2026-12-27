const snapshotKey = 'private.tony-quota.v1'
const writerKey = 'private.tony-quota.writer-sha256'
const integer = Number.isSafeInteger

export function fresh(rows, now = Date.now()) {
  return (
    Array.isArray(rows) &&
    rows.length > 0 &&
    rows.length <= 2 &&
    rows.every(
      (w) =>
        integer(w?.at) &&
        w.at === rows[0].at &&
        w.at <= now &&
        now - w.at < 7200000 &&
        integer(w.left) &&
        w.left >= 0 &&
        w.left <= 100 &&
        integer(w.reset) &&
        w.reset > now &&
        w.reset < now + 366 * 86400000 &&
        integer(w.minutes) &&
        w.minutes > 0 &&
        w.minutes <= 527040 &&
        Object.keys(w).length === 4,
    )
  )
}

export async function readQuota(db) {
  const row = await db.prepare('SELECT value FROM site_settings WHERE key=?').bind(snapshotKey).first()
  if (!row) return []
  const windows = JSON.parse(row.value)
  return fresh(windows) ? windows : []
}

// A separate device credential only permits replacing the latest quota sample.
export async function writeQuota(req, getD1) {
  const reply = (status) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })
  const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.get('authorization') || '')?.[1]
  if (!token) return reply(401)
  try {
    const db = getD1()
    const stored = await db.prepare('SELECT value FROM site_settings WHERE key=?').bind(writerKey).first()
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
    if (Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('') !== stored?.value)
      return reply(403)
    const windows = await req.json().catch(() => null)
    if (!fresh(windows)) return reply(400)
    await db
      .prepare(
        `INSERT INTO site_settings(key,value,updated_at,updated_by) VALUES(?,?,?,?)
      ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,updated_by=excluded.updated_by
      WHERE site_settings.updated_at < excluded.updated_at`,
      )
      .bind(snapshotKey, JSON.stringify(windows), windows[0].at, 'quota-device')
      .run()
    return reply(204)
  } catch {
    return reply(503)
  }
}
