import { getD1 } from '../../../lib/db/d1'
import { getIntegrationEnv } from '../../../lib/site/integrationKeys'
import { fetchProbeLatencySummary } from '../../../lib/site/probeLatencyStats.mjs'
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
  const [payload, probeLatency] = await Promise.all([
    fetchPublicSiteTrafficSummary(getIntegrationEnv(), now, db),
    db ? fetchProbeLatencySummary(db, now) : Promise.resolve({ avgLatencyMs: null, lastProbeLatencyMs: null }),
  ])
  return Response.json({
    ...payload,
    statsVersion: 2,
    avgLatencyMs: probeLatency?.avgLatencyMs ?? probeLatency?.lastProbeLatencyMs ?? null,
    lastProbeLatencyMs: probeLatency?.lastProbeLatencyMs ?? null,
  }, {
    headers: {
      'cache-control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
    },
  })
}