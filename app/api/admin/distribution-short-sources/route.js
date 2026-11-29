import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { getD1 } from '../../../../lib/db/d1'
import { buildShortSourceCatalog } from '../../../../lib/distribution/shortSourceCatalog'
import { NO_STORE } from '../../../../lib/distribution/jobs'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export async function GET(req) {
  const auth = await getOwnerOrReject(req)
  if (!auth.ok) return auth.response
  try {
    const origin = new URL(req.url).origin
    let db
    try {
      db = getD1()
    } catch {
      db = null
    }
    const catalog = await buildShortSourceCatalog(db, { origin })
    return Response.json(catalog, { headers: NO_STORE })
  } catch (error) {
    console.error('distribution-short-sources failed', error?.message)
    return Response.json({ error: 'SHORT_SOURCES_UNAVAILABLE' }, { status: 503, headers: NO_STORE })
  }
}