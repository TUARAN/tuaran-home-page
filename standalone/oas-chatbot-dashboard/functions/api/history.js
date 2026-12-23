import { groups } from './summary.js'

export function cleanReport(raw, environment) {
  const report = JSON.parse(raw)
  const clean = {}
  for (const key of [...groups[environment], ...(environment === 'uat' ? ['volume'] : [])]) {
    const item = report?.[key]
    if (!['ok', 'fail', 'partial', 'skip'].includes(item?.status)) continue
    const entry = (clean[key] = { status: item.status })
    if (Number.isSafeInteger(item.ms) && item.ms >= 0) entry.ms = item.ms
    if (
      typeof item.code === 'string' &&
      /^(http[45]\d\d|redirect|auth|dns|network|tls|timeout|unexpected|rpc|tool|pending|cleanup|stale|limit|missing|nohit|irrelevant|duplicate|empty)$/.test(
        item.code,
      )
    )
      entry.code = item.code
  }
  return clean
}

import { getD1 } from '../../lib/db/d1.js'
export function onRequestGet(context) {
  return readHistory(context, (row) => row, false)
}

export async function readHistory({ env, request }, project, publicView) {
  const params = new URL(request.url).searchParams
  const environment = params.get('environment') ?? 'uat'
  if (!['uat', 'production'].includes(environment)) return new Response(null, { status: 400 })
  const sources = environment === 'production' ? ['mac-prod'] : publicView ? ['mac'] : ['local', 'mac']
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
    results.map((row) =>
      project({
        started: row.started,
        finished: row.finished,
        source: row.source,
        report: cleanReport(row.report, environment),
      }),
    ),
    {
      headers: {
        'Cache-Control': publicView ? 'public, max-age=60' : 'no-store',
        'X-Robots-Tag': 'noindex',
      },
    },
  )
}
