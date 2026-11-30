/** 站点荣誉墙：各平台里程碑、徽章与外部认可的可核对记录。 */

export const SITE_HONOR_PROVIDERS = {
  google: {
    id: 'google',
    name: 'Google',
    program: '搜索影响力',
    programEn: 'Search Influence',
    accent: '#fbbc04',
  },
}

/** @type {Array<{
 *   id: string
 *   providerId: keyof typeof SITE_HONOR_PROVIDERS
 *   date: string
 *   dateLabel: string
 *   title: string
 *   titleEn: string
 *   summary: string
 *   summaryEn: string
 *   metric?: string
 *   metricLabel?: string
 *   periodDays?: number
 *   image?: string
 *   imageWidth?: number
 *   imageHeight?: number
 *   imageAlt?: string
 *   sourceUrl?: string
 * }>} */
export const SITE_HONORS = [
  {
    id: 'google-search-clicks-1k-2026-11-26',
    providerId: 'google',
    date: '2026-11-26',
    dateLabel: '2026年11月26日',
    title: 'Google 搜索 1K 次点击',
    titleEn: '1K clicks from Google Search',
    summary: '过去 28 天内通过 Google 搜索获得 1K 次点击。',
    summaryEn: '1K clicks from Google Search in the past 28 days.',
    metric: '1K',
    metricLabel: '搜索点击',
    periodDays: 28,
    image: '/images/honors/google-search-influence-1k-2026-11-26.jpg',
    imageWidth: 815,
    imageHeight: 1024,
    imageAlt: 'Google 搜索影响力里程碑卡片：2aran.com 在 28 天内获得 1K 次搜索点击',
  },
]

export function getSiteHonorProvider(providerId) {
  return SITE_HONOR_PROVIDERS[providerId] || null
}

export function listSiteHonorsSorted() {
  return [...SITE_HONORS].sort((left, right) => right.date.localeCompare(left.date))
}