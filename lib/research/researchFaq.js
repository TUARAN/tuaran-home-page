// 从调研 Markdown 的「## 常见问题 / FAQ / 问答」节抽取问答，生成 FAQPage 结构化数据（GEO「可抽取内容」层）。
// 只认节内 `### 问句` + 紧随的段落；没有该节或少于 2 条时不输出，避免凭空造问答。

const FAQ_HEADING_RE = /^##\s+(?:常见问题|FAQ|问答)\s*$/i
const MAX_ITEMS = 10
const MAX_ANSWER = 600

function plain(markdown) {
  return String(markdown || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_~]{1,3}([^*_~]+)[*_~]{1,3}/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function extractResearchFaq(markdown) {
  const lines = String(markdown || '').split('\n')
  const start = lines.findIndex((line) => FAQ_HEADING_RE.test(line.trim()))
  if (start < 0) return []
  const items = []
  let current = null
  for (const raw of lines.slice(start + 1)) {
    const line = raw.trim()
    if (/^##\s/.test(line)) break
    const question = line.match(/^###\s+(.+)$/)
    if (question) {
      if (current) items.push(current)
      current = { question: plain(question[1]), answer: [] }
      continue
    }
    if (current && line && !/^```/.test(line)) current.answer.push(line)
  }
  if (current) items.push(current)
  const faq = items
    .map((item) => ({ question: item.question, answer: plain(item.answer.join(' ')).slice(0, MAX_ANSWER) }))
    .filter((item) => item.question && item.answer)
    .slice(0, MAX_ITEMS)
  return faq.length >= 2 ? faq : []
}

export function buildFaqPageJsonLd(faq, url) {
  if (!Array.isArray(faq) || faq.length < 2) return null
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    ...(url ? { '@id': `${url}#faq`, url } : {}),
    mainEntity: faq.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  }
}
