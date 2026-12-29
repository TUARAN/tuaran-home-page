import { getD1 } from './db/d1.js'

const pageSize = 12
const filters = {
  all: '1',
  changed:
    "json_array_length(report, '$.biz.changes') > 0 OR json_array_length(report, '$.play.changes') > 0",
  review: "'review' IN (json_extract(report,'$.biz.state'), json_extract(report,'$.play.state'))",
  failed: ['biz', 'play']
    .map((key) => "json_extract(report, '$." + key + ".state') IN ('failed','rejected')")
    .join(' OR '),
  published: "'published' IN (json_extract(report,'$.biz.state'), json_extract(report,'$.play.state'))",
}

export async function docCheckHistory(url, env, headers) {
  const filter = url.searchParams.get('filter') ?? 'all'
  const cursor = url.searchParams.get('before')
  if (!Object.hasOwn(filters, filter) || (cursor !== null && !/^\d{13}$/.test(cursor)))
    return new Response(null, { status: 400, headers })
  const db = getD1(env)
  // Older open dashboards expect the original array on a query-free refresh.
  const legacy = !url.search
  const limit = legacy ? 24 : pageSize
  // A new run must not shift the boundary between older pages.
  const { results } = await db
    .prepare(
      'SELECT started, report FROM mango_doc_checks WHERE started < ? AND (' +
        filters[filter] +
        ') ORDER BY started DESC LIMIT ?',
    )
    .bind(cursor === null ? Number.MAX_SAFE_INTEGER : Number(cursor), limit + 1)
    .all()
  const runs = results.slice(0, limit).map(({ started, report }) => {
    const { biz, play } = JSON.parse(report)
    return { started, biz, play }
  })
  if (legacy) return Response.json(runs, { headers })
  const latest =
    filter === 'all' && !cursor
      ? (runs[0]?.started ?? null)
      : await db.prepare('SELECT MAX(started) AS latest FROM mango_doc_checks').first('latest')
  return Response.json(
    { runs, latest, next: results.length > pageSize ? runs.at(-1).started : null },
    { headers },
  )
}
