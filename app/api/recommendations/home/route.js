import { listHomeArticleScopeCatalog, orderHomeLatestCatalogWithPins } from '../../../../lib/home/homeRecommendationEngine'
import { getRuntimeHomeRecommendationCatalog } from '../../../../lib/home/homeRecommendationRuntime'
import { getHomeRecommendationSettings } from '../../../../lib/site/recommendationSettings'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export async function GET(request) {
  const [settings, catalog] = await Promise.all([getHomeRecommendationSettings(), getRuntimeHomeRecommendationCatalog()])
  const view = new URL(request.url).searchParams.get('view')
  let result = catalog
  if (view === 'latest-preview') result = orderHomeLatestCatalogWithPins(catalog, settings).slice(0, 5)
  if (view === 'recent-preview') result = listHomeArticleScopeCatalog(catalog, settings, 'latest').slice(0, 6)
  if (view === 'ai-preview') result = listHomeArticleScopeCatalog(catalog, settings, 'ai_dev').slice(0, 6)
  return Response.json({ settings, catalog: result }, {
    headers: { 'Cache-Control': 'no-store' },
  })
}
