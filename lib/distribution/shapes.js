// 分发内容形态。文章与观点可以建任务；电子书、开源项目先出现在平台清单里。

import { distributionCatalogShapeLabel, listDistributionCatalogShapes } from './platformCatalog.js'
import { shortPlatformProduct } from './shortPlatformLabels.js'

export const DISTRIBUTION_CONTENT_SHAPES = listDistributionCatalogShapes().map((shape) => shape.id)

export function normalizeContentShape(value) {
  const shape = String(value || 'article').trim().toLowerCase()
  return DISTRIBUTION_CONTENT_SHAPES.includes(shape) ? shape : 'article'
}

export function contentShapeLabel(shape) {
  return distributionCatalogShapeLabel(shape) || '文章'
}

export function platformModeLabel(mode, platformId = '') {
  if (mode === 'short' && platformId) return shortPlatformProduct(platformId).shortLabel
  return mode === 'short' ? '观点' : '文章'
}

export const CONTENT_SHAPE_FILTER_OPTIONS = [
  { value: '', label: '全部形态' },
  ...listDistributionCatalogShapes().map((shape) => ({ value: shape.id, label: shape.label })),
]