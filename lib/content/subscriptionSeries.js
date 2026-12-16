// 系列订阅注册表：热门内容页文末按 contentKey 匹配系列，订阅框换成「下一篇上线时通知你」。
// contentKey 约定与评论 articleKey、燃币 resourceKey 相同（见 contentPipeline）。

export const SUBSCRIPTION_SERIES = [
  {
    key: 'shen-zhi-x-nei',
    title: '置身X内',
    eyebrow: 'Series · 大厂职场观察',
    heading: '订阅「置身X内」，下一家上线时通知你',
    pitch: '钉内、团内、米内、抖内之后，下一篇写哪家公司，写好后发一封邮件给你。只发这个系列，不附带别的。',
    resourceSlugs: ['shen-zhi-ding-nei'],
    researchPrefixes: ['research:topics:shen-zhi-'],
  },
  {
    key: 'people',
    title: '人物观察',
    eyebrow: 'Series · 人物观察',
    heading: '订阅「人物观察」，下一位上线时通知你',
    pitch: '公共人物的履历、决策和关键节点，写好一位发一封邮件。只发这个系列，不附带别的。',
    resourceSlugs: ['liang-wenfeng-investor-meeting'],
    researchPrefixes: ['research:people:'],
  },
]

const SERIES_BY_KEY = new Map(SUBSCRIPTION_SERIES.map((series) => [series.key, series]))

export function getSubscriptionSeries(key) {
  return SERIES_BY_KEY.get(String(key || '').trim()) || null
}

/** 按 contentKey 找到所属系列；不属于任何系列时返回 null。 */
export function getSeriesForContentKey(contentKey) {
  const key = String(contentKey || '').trim()
  if (!key) return null
  for (const series of SUBSCRIPTION_SERIES) {
    if (series.resourceSlugs.some((slug) => key === `resource:${slug}`)) return series
    if (series.researchPrefixes.some((prefix) => key.startsWith(prefix))) return series
  }
  return null
}

/** 前端只需要展示字段，避免把匹配规则带进客户端包。 */
export function toSeriesProps(series) {
  if (!series) return null
  const { key, title, eyebrow, heading, pitch } = series
  return { key, title, eyebrow, heading, pitch }
}
