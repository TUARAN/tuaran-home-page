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
  const selected = url.searchParams.get('run')
  if (selected !== null && !/^\d{13}$/.test(selected))
    return new Response(null, { status: 400, headers })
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
  // Keep the selected inspection independent of the history filter and page.
  const started = selected === null ? latest : Number(selected)
  let current = runs.find((run) => run.started === started)
  if (started !== null && !current) {
    const { results } = await db
      .prepare('SELECT report FROM mango_doc_checks WHERE started = ?')
      .bind(started)
      .all()
    if (!results[0]) return new Response(null, { status: 404, headers })
    current = JSON.parse(results[0].report)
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
  const plan = current ? developmentPlan({ ...current, started }) : []
  const trace = current ? await traceRequirements(db, current, started, plan) : null
  return Response.json(
    {
      runs,
      latest,
      plan,
      trace,
      releases,
      next: results.length > pageSize ? runs.at(-1).started : null,
    },
    { headers },
  )
}

// Look up the original observation against the same baseline, even outside the visible page.
// Keys come exclusively from developmentPlan's four fixed sources.
async function traceRequirements(db, current, started, plan) {
  const candidates = plan.filter(
    (item) =>
      item.version &&
      item.changes.length &&
      !['same', 'absent', 'failed', 'ignored'].includes(item.state),
  )
  const items = []
  const releases = releaseRecords([{ ...current, started }])
  for (const item of candidates) {
    const path = '$.' + item.key
    const { results } = await db
      .prepare(
        `SELECT MIN(started) AS firstSeen FROM mango_doc_checks
       WHERE started <= ? AND json_extract(report, ?) = ?
       AND json_extract(report, ?) IS ?
       AND json_array_length(report, ?) > 0
       AND json_extract(report, ?) NOT IN ('same','absent','failed','ignored')`,
      )
      .bind(
        started,
        path + '.version',
        item.version,
        path + '.base',
        item.base ?? null,
        path + '.changes',
        path + '.state',
      )
      .all()
    const release = releases.find((record) => record.key === item.key)
    items.push({
      key: item.key,
      firstSeen: results[0].firstSeen,
      progress: current[item.key].progress || [],
      release,
    })
  }
  return { started, trigger: current.trigger, items }
}
