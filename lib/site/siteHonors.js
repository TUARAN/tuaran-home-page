/** 站点荣誉墙：各平台里程碑、徽章与外部认可的可核对记录。 */

export const SITE_HONOR_PROVIDERS = {
  google: {
    id: 'google',
    name: 'Google',
    program: '搜索影响力',
    programEn: 'Search Influence',
    accent: '#fbbc04',
  },
  alibabaCloud: {
    id: 'alibaba-cloud',
    name: '阿里云',
    program: '职业认证',
    programEn: 'Cloud Certification',
    accent: '#ff6a00',
  },
  pmi: {
    id: 'pmi',
    name: 'PMI',
    program: '专业认证',
    programEn: 'Professional Certification',
    accent: '#6e56cf',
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
    id: 'alibaba-cloud-acp-llm-2026-12-13',
    providerId: 'alibabaCloud',
    date: '2026-12-13',
    dateLabel: '2026年12月13日',
    title: '阿里云 ACP 认证 · 大模型',
    titleEn: 'Alibaba Cloud Certified Professional · LLM',
    summary: '通过阿里云 ACP（Alibaba Cloud Certified Professional）大模型认证，证书有效期至 2028 年 12 月 13 日。编号中间几位已隐藏。',
    summaryEn: 'Alibaba Cloud Certified Professional in LLM, valid through December 13, 2028. The middle of the certificate ID is hidden.',
    image: '/images/honors/alibaba-cloud-acp-llm-2026-12-13.jpg',
    imageWidth: 1024,
    imageHeight: 682,
    imageAlt: '阿里云 ACP 大模型认证证书，编号中间几位已隐藏',
  },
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
  {
    id: 'pmp-2025-03-15',
    providerId: 'pmi',
    date: '2025-03-15',
    dateLabel: '2025年3月15日',
    title: 'PMP 项目管理专业人士',
    titleEn: 'Project Management Professional (PMP)',
    summary: '通过 PMI PMP 认证，证书有效期至 2028 年 3 月 15 日。证书编号中间几位和验证二维码已隐藏。',
    summaryEn: 'PMI Project Management Professional, valid through March 15, 2028. The middle of the certification number and the verification QR code are hidden.',
    image: '/images/honors/pmp-2025-03-15.png',
    imageWidth: 1024,
    imageHeight: 791,
    imageAlt: 'PMI PMP 证书，编号中间几位与验证二维码已隐藏',
  },
  {
    id: 'alibaba-cloud-clouder-ecs-2023-03-02',
    providerId: 'alibabaCloud',
    date: '2023-03-02',
    dateLabel: '2023年3月2日',
    title: '阿里云 Apsara Clouder · 云服务器 ECS 入门',
    titleEn: 'Alibaba Cloud Apsara Clouder · ECS Basics',
    summary: '取得阿里云 Apsara Clouder 专项技能认证，方向为云服务器 ECS 入门。证书载明有效期至 2025 年 3 月 2 日。编号中间几位已隐藏。',
    summaryEn: 'Alibaba Cloud Apsara Clouder skill certification for ECS basics. The certificate lists validity through March 2, 2025. The middle of the certificate ID is hidden.',
    image: '/images/honors/alibaba-cloud-clouder-ecs-2023-03.jpg',
    imageWidth: 1024,
    imageHeight: 683,
    imageAlt: '阿里云 Apsara Clouder 云服务器 ECS 入门认证证书，编号中间几位已隐藏',
  },
]

export function getSiteHonorProvider(providerId) {
  return SITE_HONOR_PROVIDERS[providerId] || null
}

export function listSiteHonorsSorted() {
  return [...SITE_HONORS].sort((left, right) => right.date.localeCompare(left.date))
}