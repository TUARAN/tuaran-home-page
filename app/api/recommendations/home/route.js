import { orderHomeLatestCatalogWithPins } from '../../../../lib/home/homeRecommendationEngine'
import { getRuntimeHomeRecommendationCatalog } from '../../../../lib/home/homeRecommendationRuntime'
import { getHomeRecommendationSettings } from '../../../../lib/site/recommendationSettings'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export async function GET(request) {
  const [settings, catalog] = await Promise.all([getHomeRecommendationSettings(), getRuntimeHomeRecommendationCatalog()])
  const preview = new URL(request.url).searchParams.get('view') === 'latest-preview'
  const result = preview ? orderHomeLatestCatalogWithPins(catalog, settings).slice(0, 5) : catalog
  return Response.json({ settings, catalog: result }, {
    headers: { 'Cache-Control': 'no-store' },
  })
}
