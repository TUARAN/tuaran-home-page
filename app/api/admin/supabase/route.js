import { getOptionalRequestContext } from '@cloudflare/next-on-pages'

import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { loadSupabaseSnapshot, loadSupabaseTable } from '../../../../lib/admin/supabaseTables'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const PRIVATE = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
}

function json(body, status = 200) {
  return Response.json(body, { status, headers: PRIVATE })
}

function runtimeEnv() {
  return getOptionalRequestContext()?.env || {}
}

export async function GET(req) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  const env = runtimeEnv()
  const table = new URL(req.url).searchParams.get('table')
  try {
    if (!table) return json(await loadSupabaseSnapshot(env))
    return json({ table: await loadSupabaseTable(env, table) })
  } catch (error) {
    if (error?.code === 'SECRET_MISSING' || error?.message === 'SECRET_MISSING') {
      return json({ error: 'SECRET_MISSING' }, 503)
    }
    if (error?.message === 'TABLE_NAME') return json({ error: 'TABLE_NAME' }, 400)
    return json({ error: error?.code || 'SUPABASE_READ_FAILED' }, 500)
  }
}
