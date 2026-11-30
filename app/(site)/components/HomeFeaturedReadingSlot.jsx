import { getHomeRecommendationBootstrap } from '../../../lib/home/homeRecommendationBootstrap'
import HomeFeaturedReadingClient from './HomeFeaturedReadingClient'

export default async function HomeFeaturedReadingSlot() {
  const bootstrap = await getHomeRecommendationBootstrap()
  return (
    <HomeFeaturedReadingClient
      catalog={bootstrap.catalog}
      initialSettings={bootstrap.settings}
      initialRuntimeCatalogReady={bootstrap.runtimeCatalogReady}
      recommendationPrimed={bootstrap.recommendationPrimed}
      initialItems={bootstrap.initialItems}
    />
  )
}