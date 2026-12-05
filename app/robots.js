// AI 检索类：决定页面能否进入 ChatGPT / Perplexity / Claude / Apple 的答案与引用。
const AI_SEARCH_AGENTS = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'PerplexityBot',
  'Perplexity-User',
  'Claude-SearchBot',
  'Claude-User',
  'Applebot',
  'Googlebot',
  'Bingbot',
]

// 训练类：允许，让模型认识站点；若改为只保留引用，把这些条目改为不出现即可。
// Google-Extended 只是 Gemini 训练开关，不影响 Google 搜索收录与 AI Overviews。
const AI_TRAINING_AGENTS = [
  'GPTBot',
  'ClaudeBot',
  'Google-Extended',
  'CCBot',
  'Bytespider',
  'Meta-ExternalAgent',
  'Amazonbot',
]

function policy(userAgent) {
  return {
    userAgent,
    allow: '/',
    disallow: ['/api/', '/admin/', '/agent-ops/'],
  }
}

export default function robots() {
  return {
    rules: [
      policy('*'),
      ...AI_SEARCH_AGENTS.map(policy),
      ...AI_TRAINING_AGENTS.map(policy),
    ],
    sitemap: 'https://2aran.com/sitemap.xml',
  }
}
