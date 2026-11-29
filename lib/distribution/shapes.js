// 分发内容形态：长文与短文共用任务台，平台用 platformId + mode 区分手册。

export const DISTRIBUTION_CONTENT_SHAPES = ['article', 'short']

export function normalizeContentShape(value) {
  const shape = String(value || 'article').trim().toLowerCase()
  return shape === 'short' ? 'short' : 'article'
}

export function contentShapeLabel(shape) {
  return shape === 'short' ? '短文' : '长文'
}

export function platformModeLabel(mode) {
  return mode === 'short' ? '短文' : '长文'
}

export const CONTENT_SHAPE_FILTER_OPTIONS = [
  { value: '', label: '全部形态' },
  { value: 'article', label: '长文' },
  { value: 'short', label: '短文' },
]