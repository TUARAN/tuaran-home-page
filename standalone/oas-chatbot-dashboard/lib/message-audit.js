import { validPostback } from './audit-postback.js'
import { validDiagnostics } from './answer-diagnostics.js'
import { sessionId, validSafety } from './audit-safety.js'
import { actorId, validUser } from './audit-user.js'
import { getD1 } from './db/d1.js'

const day = 86400000
const states = [
  'silent',
  'queued',
  'processing',
  'accepted',
  'unconfirmed',
  'waiting',
  'delivered',
  'failed',
  'rejected',
  'expired',
  'interrupted',
  'web', 'web_read', 'read', 'mixed', 'mixed_read',
]
const routes = [
  'postback',
  'safety',
  'reset',
  'unknown',
  'help',
  'business',
  'play',
  'list',
  'detail',
  'chat',
  'general',
  'business_model',
  'chat_model',
  'general_failed',
  'current_unavailable',
  'net_weather',
  'net_fx',
  'net_search',
  'net_unverified',
  'net_error',
  'chat_local',
  'chat_failed',
  'business_static',
  'model_retry',
  'private',
  'ask',
  'fallback',
  'unsupported',
]
const decisions = ['rule', 'model', 'context', 'clarify', 'fallback', 'unknown']
const decisionSQL = "COALESCE(json_extract(data,'$.decision'),'unknown')"
const kinds = ['none', 'unknown', 'text', 'single', 'carousel']
const timings = ['queue', 'classify', 'process', 'send', 'accepted', 'delivered', 'receipt']
const keys = [
  'id',
  'created',
  'revision',
  'state',
  'route',
  'kind',
  'count',
  'error',
  'channel',
  ...timings,
]
const bytes = (s) => new TextEncoder().encode(s)
const decode = (s) =>
  Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
const integer = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max
const sent = new Set(['delivered', 'web', 'read', 'web_read', 'mixed', 'mixed_read'])
const laneStates = new Set(['none', 'pending', 'failed', 'delivered', 'read'])
function validChannels(x) {
  const parts = x.parts || [x]
  if (!Array.isArray(x.channels) || x.channels.length !== parts.length) return false
  const via = new Set()
  let allRead = true
  for (const [i, p] of parts.entries()) {
    const pair = x.channels[i]
    if (!pair || Object.keys(pair).length !== 2 || !laneStates.has(pair.mobile) || !laneStates.has(pair.web)) return false
    const read = pair.mobile === 'read' || pair.web === 'read'
    const ok = read || pair.mobile === 'delivered' || pair.web === 'delivered'
    if (ok !== (p.delivered !== null) || ok !== sent.has(p.state)) return false
    if (!ok) continue
    const mobile = read ? pair.mobile === 'read' : pair.mobile === 'delivered'
    const expected = mobile ? (read ? 'read' : 'delivered') : (read ? 'web_read' : 'web')
    if (p.state !== expected || p.receipt === null || p.receipt < p.delivered) return false
    via.add(mobile ? '5G' : 'H5')
    allRead &&= read
  }
  if (parts.some(p => p.delivered === null)) return !sent.has(x.state) && x.delivered === null
  const channel = via.size === 2 ? 'mixed' : [...via][0]
  const expected = channel === 'mixed' ? (allRead ? 'mixed_read' : 'mixed')
    : channel === '5G' ? (allRead ? 'read' : 'delivered') : (allRead ? 'web_read' : 'web')
  return x.error === 'none' && x.channel === channel && x.state === expected &&
    x.delivered === Math.max(...parts.map(p => p.delivered)) && x.receipt === Math.max(...parts.map(p => p.receipt))
}
// Ordered as the text introduction followed by the card. Platform IDs stay on OAS.
function validParts(x) {
  const parts = x.parts
  if (!Array.isArray(parts) || parts.length !== 2) return false
  const fields = ['accepted', 'delivered', 'receipt']
  for (const [i, part] of parts.entries()) {
    if (!part || Object.keys(part).length !== 4) return false
    if (!states.includes(part.state) && !(i === 1 && part.state === 'skipped')) return false
    if (!fields.every((k) => part[k] === null || integer(part[k], 30 * day))) return false
    if (Object.hasOwn(x, 'channels')) {
      if (part.state === 'skipped' && fields.some(k => part[k] !== null)) return false
      continue
    }
    if (['read','web_read','mixed','mixed_read'].includes(part.state)) return false
    if ((part.state === 'delivered') !== (part.delivered !== null)) return false
    if (part.delivered !== null && part.receipt !== part.delivered) return false
    if (part.state === 'skipped' && fields.some((k) => part[k] !== null)) return false
  }
  if (Object.hasOwn(x, 'channels')) return true
  const both = parts.every((p) => p.delivered !== null)
  return both
    ? x.state === 'delivered' && x.delivered === Math.max(...parts.map((p) => p.delivered))
    : x.state !== 'delivered' && x.delivered === null
}
function validProgress(p) {
  return p && Object.keys(p).length === 4 && integer(p.started, 60000) && p.started >= 12000 &&
    ['sending','accepted','unconfirmed','waiting','failed','rejected','read','web','web_read','delivered'].includes(p.state) &&
    (['sending','unconfirmed'].includes(p.state) ? p.accepted === null :
      integer(p.accepted, day) && p.accepted >= p.started) &&
    (['read','web','web_read','delivered'].includes(p.state) ?
      integer(p.delivered, day) && p.delivered >= p.accepted : p.delivered === null)
}
function valid(x, now) {
  return (
    x &&
    typeof x === 'object' &&
    Object.keys(x).length ===
      keys.length +
        Number(Object.hasOwn(x, 'postback')) +
        Number(Object.hasOwn(x, 'channels')) +
        Number(Object.hasOwn(x, 'decision')) +
        Number(Object.hasOwn(x, 'safety')) +
        Number(Object.hasOwn(x, 'diagnostics')) +
        Number(Object.hasOwn(x, 'progress')) +
        Number(Object.hasOwn(x, 'parts')) &&
    (!Object.hasOwn(x, 'progress') || (x.state !== 'silent' && validProgress(x.progress))) &&
    (!Object.hasOwn(x, 'postback') || validPostback(x.postback, x.state)) &&
    (x.state === 'silent'
      ? !!x.postback && x.route === 'postback' && x.kind === 'none' && x.count === 0 &&
        x.channel === 'none' && x.error === 'none' && !x.parts && !x.channels &&
        ['accepted', 'delivered', 'send', 'receipt'].every(k => x[k] === null)
      : x.route !== 'postback' && x.kind !== 'none') &&
    (!Object.hasOwn(x, 'diagnostics') || validDiagnostics(x.diagnostics)) &&
    (!Object.hasOwn(x, 'parts') || validParts(x)) &&
    (Object.hasOwn(x, 'channels') ? validChannels(x) : !['read','web_read','mixed','mixed_read'].includes(x.state) && x.channel !== 'mixed') &&
    (!Object.hasOwn(x, 'safety') || validSafety(x.safety, x.created)) &&
    (!Object.hasOwn(x, 'decision') || decisions.includes(x.decision)) &&
    keys.every((k) => Object.hasOwn(x, k)) &&
    typeof x.id === 'string' &&
    /^[a-f0-9]{32}$/.test(x.id) &&
    integer(x.created, now + 300000) &&
    x.created > now - 30 * day &&
    integer(x.revision, 1000000) &&
    states.includes(x.state) &&
    routes.includes(x.route) &&
    kinds.includes(x.kind) &&
    ['none', '5G', 'H5', 'other', 'mixed'].includes(x.channel) &&
    typeof x.error === 'string' &&
    /^(none|model|delivery|validation|interrupted|expired|timeout|unknown|(?:CSP|HTTP)-\d{3,6})$/.test(
      x.error,
    ) &&
    integer(x.count, 5) &&
    timings.every((k) => x[k] === null || integer(x[k], 30 * day)) &&
    (x.state !== 'delivered' || (x.channel === '5G' && x.delivered !== null))
  )
}
const upsert = `INSERT INTO mango_audit(id,created,revision,state,route,kind,accepted_ms,delivered_ms,data)
VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
revision=excluded.revision,state=excluded.state,route=excluded.route,kind=excluded.kind,
accepted_ms=excluded.accepted_ms,delivered_ms=excluded.delivered_ms,data=excluded.data
WHERE excluded.revision>mango_audit.revision AND excluded.created=mango_audit.created`
export async function ingest(request, env, headers) {
  const stop = (status) => new Response(null, { status, headers })
  const pub = env.MANGO_AUDIT_PUBLIC_KEY
  const ts = request.headers.get('x-audit-time') || ''
  const sig = request.headers.get('x-audit-signature') || ''
  const now = Date.now()
  if (
    !pub ||
    !/^\d{13}$/.test(ts) ||
    Math.abs(now - Number(ts)) > 300000 ||
    !/^[a-zA-Z0-9_-]{86}$/.test(sig)
  )
    return stop(403)
  if (
    request.headers.get('content-type') !== 'application/json' ||
    !(Number(request.headers.get('content-length')) <= 32768) ||
    !request.headers.has('content-length')
  )
    return stop(400)
  const raw = await request.text()
  if (bytes(raw).length > 32768) return stop(413)
  let rows
  try {
    const key = await crypto.subtle.importKey('raw', decode(pub), 'Ed25519', false, ['verify'])
    if (
      !(await crypto.subtle.verify(
        'Ed25519',
        key,
        decode(sig),
        bytes('mango-audit-v1\n' + ts + '\n' + raw),
      ))
    )
      return stop(403)
    rows = JSON.parse(raw)
  } catch {
    return stop(400)
  }
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > 40 ||
    !rows.every((x) => {
      if (!x || !Object.hasOwn(x, 'user')) return valid(x, now)
      const { user, ...event } = x
      return validUser(user) && valid(event, now)
    })
  )
    return stop(400)
  const db = getD1(env)
  await db.batch([
    ...rows.map((x) =>
      db
        .prepare(upsert)
        .bind(
          x.id,
          x.created,
          x.revision,
          x.state,
          x.route,
          x.kind,
          x.accepted,
          x.delivered,
          JSON.stringify(x),
        ),
    ),
    db.prepare('DELETE FROM mango_audit WHERE created<?').bind(now - 30 * day),
  ])
  return new Response(null, { status: 204, headers: { ...headers, 'X-Mango-Loop': '1', 'X-Mango-Memory': '1', 'X-Mango-Postback': '1' } })
}
export async function listAudit(url, env, headers) {
  const p = url.searchParams
  const invalid = () => new Response(null, { status: 400, headers })
  const now = Date.now()
  const zone = 8 * 3600000
  const today = Math.floor((now + zone) / day) * day - zone
  const range = p.get('hours') || '24'
  const view = p.get('view') || 'messages'
  if (!['messages', 'users', 'days'].includes(view)) return invalid()
  const args = []
  const conditions = []
  if (range === 'custom' || range === 'today' || range === 'yesterday') {
    const parseDay = value => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN
      const date = Date.parse(value + 'T00:00:00Z')
      return Number.isFinite(date) && new Date(date).toISOString().startsWith(value) ? date - zone : NaN
    }
    const start = range === 'custom' ? parseDay(p.get('from')) : today - (range === 'yesterday' ? day : 0)
    const end = range === 'custom' ? parseDay(p.get('to')) : start
    if (!(start >= today - 30 * day && start <= end && end <= today)) return invalid()
    conditions.push('created>=?', 'created<?')
    args.push(Math.max(start, now - 30 * day), end + day)
  } else {
    if (!['1','24','168','720'].includes(range)) return invalid()
    args.push(now - Number(range) * 3600000)
    conditions.push('created>=?')
  }
  for (const [key, allowed] of Object.entries({ state: states, route: routes, kind: kinds })) {
    const value = p.get(key)
    if (!value) continue
    if (!allowed.includes(value)) return invalid()
    conditions.push(key + '=?')
    args.push(value)
  }
  const decision = p.get('decision')
  if (decision) {
    if (!decisions.includes(decision)) return invalid()
    conditions.push(decisionSQL + '=?')
    args.push(decision)
  }
  const actors = p.getAll('actor')
  if (actors.length) {
    if (actors.length > 10 || !actors.every(actorId)) return invalid()
    conditions.push("json_extract(data,'$.user.actor') IN (" + actors.map(() => '?').join(',') + ')')
    args.push(...actors)
  }
  const level = p.get('level')
  if (level) {
    if (!['normal', 'review', 'high'].includes(level)) return invalid()
    conditions.push("json_extract(data,'$.safety.level')=?")
    args.push(level)
  }
  const sid = p.get('sid')
  if (sid) {
    if (!sessionId(sid)) return invalid()
    conditions.push("json_extract(data,'$.safety.sid')=?")
    args.push(sid)
  }
  const id = p.get('id')
  if (id) {
    if (!/^[a-f0-9]{4,32}$/.test(id)) return invalid()
    conditions.push('id LIKE ?')
    args.push(id + '%')
  }
  const db = getD1(env)
  const where = ' FROM mango_audit WHERE ' + conditions.join(' AND ')
  const measures = `COUNT(*) total,
    COUNT(DISTINCT json_extract(data,'$.user.actor')) users,
    COUNT(CASE WHEN state <> 'silent' THEN json_extract(data,'$.process') END) processed,
    COUNT(CASE WHEN state='silent' THEN 1 END) silent,
    COUNT(CASE WHEN accepted_ms IS NOT NULL OR state='accepted' THEN 1 END) accepted,
    COUNT(CASE WHEN delivered_ms IS NOT NULL OR (state='web' AND json_type(data,'$.parts') IS NULL) THEN 1 END) delivered,
    COUNT(CASE WHEN state IN ('failed','rejected','expired','interrupted') THEN 1 END) errors`
  const summary = db
    .prepare(
      `SELECT ${measures},
    COUNT(json_extract(data,'$.safety.level')) assessed,
    COUNT(DISTINCT json_extract(data,'$.safety.sid')) sessions,
    COUNT(CASE WHEN json_extract(data,'$.safety.level')='review' THEN 1 END) review,
    COUNT(CASE WHEN json_extract(data,'$.safety.level')='high' THEN 1 END) high,
    COUNT(CASE WHEN json_extract(data,'$.safety.action') IN ('safe','deny') THEN 1 END) protected,
    AVG(delivered_ms) mean,AVG(accepted_ms) apiMean` +
        where,
    )
    .bind(...args)
  const groups = db
    .prepare(
      `SELECT route, COUNT(*) total, COUNT(CASE WHEN delivered_ms IS NOT NULL OR (state='web' AND json_type(data,'$.parts') IS NULL) THEN 1 END) delivered,
       AVG(json_extract(data,'$.classify')) classify,
       SUM(CASE WHEN state IN ('failed','rejected','expired','interrupted') THEN 1 ELSE 0 END) errors` +
        where +
        ' GROUP BY route ORDER BY total DESC, route',
    )
    .bind(...args)
  const flow = db
    .prepare(
      'SELECT ' +
        decisionSQL +
        ' AS decision, route, state, COUNT(*) total' +
        where +
        ' GROUP BY decision, route, state ORDER BY total DESC, decision, route, state',
    )
    .bind(...args)
  // Rank final replies over the entire filtered cohort, before pagination. Exclude progress notices.
  const quality = db.prepare(`WITH cohort AS (
    SELECT id,accepted_ms,json_extract(data,'$.safety.calls') calls,
      json_extract(data,'$.safety.loop.stop') stop,
      row_number() OVER (ORDER BY accepted_ms IS NULL,accepted_ms) pos
      ${where} AND state<>'silent')
    SELECT count(accepted_ms) samples,avg(calls) avgCalls,count(calls) measured,
      count(stop) loops,count(CASE WHEN stop IN ('weak','limit','timeout','error','quota') THEN 1 END) unresolved,
      max(CASE WHEN pos=(SELECT (count(accepted_ms)*95+99)/100 FROM cohort) THEN accepted_ms END) p95,
      avg(effective) effective,count(effective) firstN,avg(followup) followup,count(followup) followN,
      avg(avoidable) avoidable,count(avoidable) clarifyN,avg(wasted) wasted,count(wasted) wastedN
    FROM cohort LEFT JOIN mango_review ON message_id=id`).bind(...args)
  const before = p.get('before')
  let page, offset = 0
  if (view === 'messages') {
    let cursor = ''
    if (before) {
      if (!/^\d{13}:[a-f0-9]{32}$/.test(before)) return invalid()
      const [time, key] = before.split(':')
      cursor = ' AND (created,id)<(?,?)'
      args.push(Number(time), key)
    }
    page = db.prepare('SELECT data,(SELECT json_array(effective,followup,avoidable,wasted) FROM mango_review WHERE message_id=id) labels' + where + cursor + ' ORDER BY created DESC,id DESC LIMIT 51').bind(...args)
  } else {
    if (before && !/^\d{1,8}$/.test(before)) return invalid()
    offset = Number(before || 0)
    const axis = view === 'users'
      ? "json_extract(data,'$.user.actor') actor, MAX(json_extract(data,'$.user.mask')) mask"
      : "date(created/1000,'unixepoch','+8 hours') date"
    const order = view === 'users' ? 'actor ORDER BY total DESC, actor' : 'date ORDER BY date DESC'
    page = db.prepare('SELECT ' + axis + ', MAX(created) latest, ' + measures + where +
      ' GROUP BY ' + order + ' LIMIT 51 OFFSET ?').bind(...args, offset)
  }
  // Provider-wide status must not change with a user, route or page filter.
  const quota = db.prepare(`WITH events AS (
    SELECT created,
      (instr(data, '"model_quota"') > 0 OR instr(data, '"quota_paused"') > 0) AS hit,
      (instr(data, '"quota_restored"') > 0 OR json_extract(data, '$.safety.tokens') > 0) AS success
    FROM mango_audit WHERE created >= ?
  ), last_hit AS (SELECT max(created) AS at FROM events WHERE hit),
  bounds AS (
    SELECT max(CASE WHEN success AND NOT hit AND created < at THEN created END) AS prior,
           min(CASE WHEN success AND NOT hit AND created > at THEN created END) AS restored
    FROM events CROSS JOIN last_hit
  )
  SELECT min(created) AS first, count(*) AS affected, max(restored) AS restored
  FROM events CROSS JOIN bounds WHERE hit AND (prior IS NULL OR created > prior)`).bind(Date.now() - 30 * day)
  const [totals, items, grouped, paths, incident, metrics] = await db.batch([summary, page, groups, flow, quota, quality])
  const records = items.results.slice(0, 50)
  const rows = view === 'messages' ? records.map((x) => x.labels ? {...JSON.parse(x.data), labels:JSON.parse(x.labels)} : JSON.parse(x.data)) : []
  const last = rows.at(-1)
  return Response.json(
    {
      summary: totals.results[0],
      quality: metrics.results[0],
      view,
      breakdown: view === 'messages' ? [] : records,
      quota: incident.results[0]?.affected ? incident.results[0] : null,
      groups: grouped.results,
      flow: paths.results,
      rows: rows.map(({ user, ...row }) => {
        if (!user) return row
        const { actor, mask, incoming, outgoing } = user
        return { ...row, user: { actor, mask, incoming, outgoing } }
      }),
      next: items.results.length <= 50 ? null : last ? last.created + ':' + last.id : String(offset + 50),
    },
    { headers },
  )
}

export async function grade(request, env, headers) {
  const invalid = () => new Response(null, { status: 400, headers })
  if (request.headers.get('content-type') !== 'application/json' ||
    !(Number(request.headers.get('content-length')) > 0 && Number(request.headers.get('content-length')) <= 256)) return invalid()
  let value
  try { value = await request.json() } catch { return invalid() }
  if (!value || Object.keys(value).length !== 2 || typeof value.id !== 'string' ||
    !/^[a-f0-9]{32}$/.test(value.id) || !Array.isArray(value.labels) || value.labels.length !== 4 ||
    !value.labels.every(x => x === null || x === 0 || x === 1)) return invalid()
  const db = getD1(env)
  const result = await db.batch([db.prepare(`INSERT INTO mango_review(message_id,effective,followup,avoidable,wasted)
    SELECT id,?,?,?,? FROM mango_audit WHERE id=? AND state<>'silent' AND accepted_ms IS NOT NULL
    ON CONFLICT(message_id) DO UPDATE SET effective=excluded.effective,followup=excluded.followup,
    avoidable=excluded.avoidable,wasted=excluded.wasted RETURNING message_id`).bind(...value.labels,value.id)])
  return new Response(null, { status: result[0].results.length ? 204 : 404, headers })
}
