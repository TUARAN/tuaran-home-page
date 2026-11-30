import { getHomeRecommendationSettings } from '../site/recommendationSettings.js'
import {
  DEFAULT_HOME_RECOMMENDATION_CLIENT_SETTINGS,
  mergeHomeRecommendationSettings,
} from './homeRecommendationEngine.js'
import { getHomeRecommendationCatalog } from './homeRecommendationCatalog.js'
import { getRuntimeHomeRecommendationCatalog } from './homeRecommendationRuntime.js'

/**
 * 首页文章推荐与 /api/recommendations/home 同口径。
 * Edge 有 D1 时首屏即可带上置顶与运行时目录，避免客户端再 reconcile 造成列表跳动。
 */
export async function getHomeRecommendationBootstrap() {
  const fallbackCatalog = getHomeRecommendationCatalog()
  let settings = mergeHomeRecommendationSettings(DEFAULT_HOME_RECOMMENDATION_CLIENT_SETTINGS)
  let catalog = fallbackCatalog
  let runtimeCatalogReady = false
  let recommendationPrimed = false

  try {
    const [nextSettings, nextCatalog] = await Promise.all([
      getHomeRecommendationSettings(),
      getRuntimeHomeRecommendationCatalog(),
    ])
    settings = mergeHomeRecommendationSettings(nextSettings)
    catalog = Array.isArray(nextCatalog) && nextCatalog.length ? nextCatalog : fallbackCatalog
    runtimeCatalogReady = true
    recommendationPrimed = true
  } catch {
  }

  return {
    settings,
    catalog,
    runtimeCatalogReady,
    recommendationPrimed,
  }
}