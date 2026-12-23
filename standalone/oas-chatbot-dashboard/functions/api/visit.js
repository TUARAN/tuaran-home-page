import { getD1 } from '../../lib/db/d1.js'

export async function onRequestPost({ request, env }) {
  const db = getD1(env)
  const host = new URL(request.url).host
  const raw = request.headers.get('Cookie') || ''
  // Reuse any unexpired daily ID and renew it across days.
  const id =
    /(?:^|;\s*)__Host-oas-uv=(?:\d{4}-\d\d-\d\d\.)?([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})(?:;|$)/.exec(
      raw,
    )
  const visitor = id?.[1] || crypto.randomUUID()
  const [, totals] = await db.batch([
    db
      .prepare(
        `INSERT INTO dashboard_visits (host, day, visitor) VALUES (?, 'all', ?)
      ON CONFLICT(host, day, visitor) DO UPDATE SET views = views + 1`,
      )
      .bind(host, visitor),
    db
      .prepare(
        `SELECT sum(views) AS pv, count(DISTINCT visitor) AS uv FROM dashboard_visits
      WHERE host = ?`,
      )
      .bind(host),
  ])
  return Response.json(totals.results[0], {
    headers: {
      'Cache-Control': 'no-store',
      'Set-Cookie': `__Host-oas-uv=${visitor}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=31536000`,
    },
  })
}
