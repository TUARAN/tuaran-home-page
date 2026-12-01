import { getD1 } from '../../../lib/db/d1'
import { getIntegrationEnv } from '../../../lib/site/integrationKeys'
import { fetchRecentProbeLatencyMs } from '../../../lib/site/probeLatencyStats.mjs'
import { fetchPublicSiteTrafficSummary } from '../../../lib/site/umamiShareStats.mjs'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export async function GET() {
  let db = null
  try {
    db = getD1()
  } catch {
    db = null
  }
  const now = Date.now()
  const [payload, avgLatencyMs] = await Promise.all([
    fetchPublicSiteTrafficSummary(getIntegrationEnv(), now, db),
    db ? fetchRecentProbeLatencyMs(db, now) : Promise.resolve(null),
  ])
  return Response.json({ ...payload, avgLatencyMs: avgLatencyMs ?? null }, {
    headers: {
      'cache-control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
    },
  })
}