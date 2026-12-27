import { getOptionalRequestContext } from '@cloudflare/next-on-pages'
import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { getD1 } from '../../../../lib/db/d1'
import { DAY, UPSERT, bucketOf, buckets, startOfDay, summarize, validBatch } from '../../../../lib/admin/macGuard'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const reply = (data, status = 200) => Response.json(data, {
  status, headers: { 'Cache-Control': 'private, no-store' },
})

// Only the SHA-256 fingerprint is distributed. Override to rotate or disable.
const fingerprint = 'ef727e25c88659f7a316e38a8ae446fd67ac270d08c926f7ac645e0b2a64a600'
async function authorized(req) {
  const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.get('authorization') || '')?.[1]
  if (!token) return false
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  const digest = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('')
  return digest === (getOptionalRequestContext()?.env?.MAC_GUARD_SHA256 ?? fingerprint)
}

// Let the local agent wait for deployment without transmitting its credential.
export function HEAD() {
  return new Response(null, { status: 204, headers: { 'X-Mac-Guard': '1', 'Cache-Control': 'no-store' } })
}

export async function POST(req) {
  if (!await authorized(req)) return reply({ error: 'Unauthorized' }, 401)
  const now = Math.floor(Date.now() / 1000)
  const rows = await req.json().catch(() => null)
  if (!validBatch(rows, now)) return reply({ error: 'Invalid samples' }, 400)
  const db = getD1()
  const statements = buckets(rows).map(args => db.prepare(UPSERT).bind(...args))
  statements.push(db.prepare('DELETE FROM mac_guard_history WHERE bucket < ?').bind(bucketOf(now - 30 * DAY)))
  await db.batch(statements)
  return reply({ accepted: rows.length })
}

export async function GET(req) {
  const auth = await getOwnerOrReject(req)
  if (!auth.ok) return auth.response
  const now = Math.floor(Date.now() / 1000)
  const offset = Number(new URL(req.url).searchParams.get('offset'))
  if (!Number.isInteger(offset) || offset < 0 || offset > 29) return reply({ error: 'Invalid day' }, 400)
  const start = startOfDay(now) - offset * DAY
  const db = getD1()
  const [day, last] = await db.batch([
    db.prepare('SELECT samples FROM mac_guard_history WHERE bucket >= ? AND bucket < ?').bind(start, start + DAY),
    db.prepare('SELECT samples FROM mac_guard_history ORDER BY bucket DESC LIMIT 1'),
  ])
  const unpack = result => result.results.flatMap(r => Object.values(JSON.parse(r.samples)))
  const latest = unpack(last).sort((a, b) => b.ts - a.ts)[0] || null
  return reply({ now, start, latest, ...summarize(unpack(day), start, now) })
}
