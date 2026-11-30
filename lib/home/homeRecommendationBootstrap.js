import { getHomeRecommendationSettings } from '../site/recommendationSettings.js'
import {
  chooseHomeRecommendationBatch,
  DEFAULT_HOME_RECOMMENDATION_CLIENT_SETTINGS,
  mergeHomeRecommendationSettings,
} from './homeRecommendationEngine.js'
import { getHomeRecommendationCatalog } from './homeRecommendationCatalog.js'
import { getRuntimeHomeRecommendationCatalog } from './homeRecommendationRuntime.js'

/** 与客户端首屏 batchNumber=0、batchOffset=0 的「主线」批次一致。 */
export function chooseHomeRecommendationInitialBatch(catalog, rawSettings) {
  return chooseHomeRecommendationBatch(catalog, rawSettings, 0, [], { includeHighlights: true })
}

/**
 * 首页文章推荐与 /api/recommendations/home 同口径。
 * settings 与 runtime catalog 分开拉取：任一路失败不拖垮另一路；两者齐备才标记 primed。
 */
export async function getHomeRecommendationBootstrap() {
  const fallbackCatalog = getHomeRecommendationCatalog()
  let settings = mergeHomeRecommendationSettings(DEFAULT_HOME_RECOMMENDATION_CLIENT_SETTINGS)
  let catalog = fallbackCatalog
  let runtimeCatalogReady = false
  let settingsReady = false

  try {
    settings = mergeHomeRecommendationSettings(await getHomeRecommendationSettings())
    settingsReady = true
  } catch {
    settingsReady = true
  }

  try {
    const nextCatalog = await getRuntimeHomeRecommendationCatalog()
    if (Array.isArray(nextCatalog) && nextCatalog.length) {
      catalog = nextCatalog
      runtimeCatalogReady = true
    }
  } catch {
    // 构建期或无 D1 时保留静态目录。
  }

  const recommendationPrimed = settingsReady && runtimeCatalogReady
  const initialItems = chooseHomeRecommendationInitialBatch(catalog, settings)

  return {
    settings,
    catalog,
    runtimeCatalogReady,
    recommendationPrimed,
    initialItems,
  }
}