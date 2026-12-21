import { getD1 } from '../../lib/db/d1.js'
export async function onRequestGet({ env, request }) {
  const params = new URL(request.url).searchParams
  const environment = params.get('environment') ?? 'uat'
  if (!['uat', 'production'].includes(environment)) return new Response(null, { status: 400 })
  const sources = environment === 'production' ? ['mac-prod'] : ['local', 'mac']
  const hours = Number(params.get('hours') || 24)
  if (![24, 168, 720].includes(hours)) return new Response(null, { status: 400 })
  const since = (Math.floor(Date.now() / 7200000) - hours / 2 + 1) * 7200000
  const { results } = await getD1(env)
    .prepare(
      `SELECT started, finished, source, report FROM checks
       WHERE source IN (${sources.map(() => '?').join(', ')}) AND started>=?
       ORDER BY started DESC LIMIT 750`,
    )
    .bind(...sources, since)
    .all()
  return Response.json(
    results.map((row) => ({ ...row, report: JSON.parse(row.report) || {} })),
    { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } },
  )
}
