import { developmentPlan, releaseRecords } from './doc-cycle.js'
import { getD1 } from './db/d1.js'

const pageSize = 12
const sources = ['biz', 'play', 'requirements', 'tests']
const anySource = (predicate) => sources.map((key) => predicate('$.' + key)).join(' OR ')
const states = (values) => anySource((path) => `json_extract(report, '${path}.state') IN (${values})`)
const filters = {
  all: '1',
  changed: anySource((path) => `json_array_length(report, '${path}.changes') > 0`),
  review: states("'review','assess'"),
  tracking: states("'working','pending','testing','rejected'"),
  failed: states("'failed','rejected'"),
  published: states("'published'"),
  verified: states("'verified'"),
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
    const { biz, play, requirements, tests, trigger } = JSON.parse(report)
    return legacy ? { started, biz, play } : { started, biz, play, requirements, tests, trigger }
  })
  if (legacy) return Response.json(runs, { headers })
  const latest =
    filter === 'all' && !cursor
      ? (runs[0]?.started ?? null)
      : await db.prepare('SELECT MAX(started) AS latest FROM mango_doc_checks').first('latest')
  // The latest plan and release history must not change when a user pages through older runs.
  let current = runs[0]
  if (latest && latest !== current?.started) {
    const { results } = await db
      .prepare('SELECT report FROM mango_doc_checks WHERE started = ?')
      .bind(latest)
      .all()
    current = results[0] && JSON.parse(results[0].report)
  }
  const { results: published } = await db
    .prepare(
      'SELECT started, report FROM mango_doc_checks WHERE (' +
        filters.published +
        ') ORDER BY started DESC LIMIT ?',
    )
    .bind(pageSize)
    .all()
  const releases = releaseRecords(
    published.map(({ started, report }) => ({ ...JSON.parse(report), started })),
  )
  const plan = current ? developmentPlan({ ...current, started: latest }) : []
  return Response.json(
    { runs, latest, plan, releases, next: results.length > pageSize ? runs.at(-1).started : null },
    { headers },
  )
}
