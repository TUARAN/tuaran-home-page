import { getD1 } from '../../lib/db/d1.js'

export async function onRequestPost({ request, env }) {
  const db = getD1(env)
  const host = new URL(request.url).host
  const local = new Date(Date.now() + 8 * 3600000)
  const day = local.toISOString().slice(0, 10)
  const expires = new Date(local.setUTCHours(16, 0, 0, 0)).toUTCString()
  const raw = request.headers.get('Cookie') || ''
  const id = /(?:^|;\s*)__Host-oas-uv=(\d{4}-\d\d-\d\d)\.([a-f0-9-]{36})(?:;|$)/.exec(raw)
  const visitor = id?.[1] === day ? id[2] : crypto.randomUUID()
  const [, totals] = await db.batch([
    db.prepare(`INSERT INTO dashboard_visits (host, day, visitor) VALUES (?, ?, ?)
      ON CONFLICT(host, day, visitor) DO UPDATE SET views = views + 1`).bind(host, day, visitor),
    db.prepare(`SELECT sum(views) AS pv, count(*) AS uv FROM dashboard_visits
      WHERE host = ? AND day = ?`).bind(host, day),
  ])
  return Response.json(totals.results[0], {
    headers: {
      'Cache-Control': 'no-store',
      'Set-Cookie': `__Host-oas-uv=${day}.${visitor}; Path=/; Secure; HttpOnly; SameSite=Strict; Expires=${expires}`,
    },
  })
}
