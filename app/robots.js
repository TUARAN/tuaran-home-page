import { geoCrawlerAgents } from '../lib/site/geoGovernance.js'

// AI 抓取口径的唯一来源是 lib/site/geoGovernance.js 的 GEO_AI_CRAWLER_POLICY；
// 这里只把表翻译成 robots.txt，改放行/拦截请改那张表，管理台与 robots 才会一致。
const DISALLOW = ['/api/', '/admin/', '/agent-ops/', '/gpt/go']

function policy(userAgent, allow = true) {
  return allow ? { userAgent, allow: '/', disallow: DISALLOW } : { userAgent, disallow: '/' }
}

export default function robots() {
  return {
    rules: [
      policy('*'),
      ...geoCrawlerAgents('allow').map((agent) => policy(agent)),
      ...geoCrawlerAgents('block').map((agent) => policy(agent, false)),
    ],
    sitemap: 'https://2aran.com/sitemap.xml',
  }
}
