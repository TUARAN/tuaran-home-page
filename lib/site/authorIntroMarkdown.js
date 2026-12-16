/** 分发任务正文文首作者介绍（单块 blockquote 三行，行间 `>` 连续不换段）。 */

export const AUTHOR_SITE_URL = 'https://2aran.com'
export const AUTHOR_LIBRARY_URL = 'https://2aran.com/resources/books'
export const AUTHOR_PRACTICE_URL = 'https://2aran.com/topics/ai-agents'
export const AUTHOR_ALLIANCE_URL = 'https://blogger-alliance.cn/'

export const AUTHOR_LINE_1_EMOJI = '✨'
export const AUTHOR_LINE_2_EMOJI = '📚'
export const AUTHOR_LINE_3_EMOJI = '🔗'

/** 去掉行首一个或多个 emoji（含 ZWJ 复合表情，如 👨‍💻）。 */
export function stripLeadingLineEmoji(text) {
  return String(text || '').replace(
    /^(?:\p{Extended_Pictographic}\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*)+\s*/u,
    '',
  )
}

export const AUTHOR_LINE_1 =
  `${AUTHOR_LINE_1_EMOJI} 涂阿燃 · AI Agent 前沿部署工程师（FDE）· 社会观察 · 技术作者 · 社区 KOL，粉丝 5 万+，内容月曝光百万+`

export const AUTHOR_LINE_2_BEFORE_PRACTICE = '，深度参与开源社区与智能体'

export const AUTHOR_LINE_2_TAIL = '，全面拥抱 AI 与去中心化。'

export const AUTHOR_LINE_2 = `${AUTHOR_LINE_2_EMOJI} 持续出版多部技术作品${AUTHOR_LINE_2_BEFORE_PRACTICE}工程实践${AUTHOR_LINE_2_TAIL}`

export const AUTHOR_LINE_2_MARKDOWN = [
  `${AUTHOR_LINE_2_EMOJI} 持续出版多部[技术作品](${AUTHOR_LIBRARY_URL})`,
  `${AUTHOR_LINE_2_BEFORE_PRACTICE}[工程实践](${AUTHOR_PRACTICE_URL})`,
  AUTHOR_LINE_2_TAIL,
].join('')

export const AUTHOR_LINE_3 =
  `${AUTHOR_LINE_3_EMOJI} 更多请关注个人网络日志 ${AUTHOR_SITE_URL}；推广合作在博主联盟。`

export const AUTHOR_LINE_3_MARKDOWN =
  `${AUTHOR_LINE_3_EMOJI} 更多请关注个人[网络日志](${AUTHOR_SITE_URL})；推广合作在[博主联盟](${AUTHOR_ALLIANCE_URL})。`

export const AUTHOR_INTRO_MARKDOWN = [
  `> ${AUTHOR_LINE_1}`,
  `> ${AUTHOR_LINE_2_MARKDOWN}`,
  `> ${AUTHOR_LINE_3_MARKDOWN}`,
].join('\n')

export const AUTHOR_INTRO_LEAD_RE =
  /^>\s*(?:(?:\p{Extended_Pictographic}\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*)+\s*)?涂阿燃\s*·/mu

export function headSectionLacksAuthorIntro(markdown) {
  const head = String(markdown || '').split(/^##\s+/m)[0] || ''
  return !AUTHOR_INTRO_LEAD_RE.test(head)
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** 富文本平台粘贴用 HTML（单块 blockquote 三行，与 AUTHOR_INTRO_MARKDOWN 一致）。 */
export const AUTHOR_INTRO_HTML = [
  '<blockquote>',
  `<p>${escapeHtml(AUTHOR_LINE_1)}</p>`,
  `<p>${escapeHtml(AUTHOR_LINE_2_EMOJI)} 持续出版多部<a href="${AUTHOR_LIBRARY_URL}" target="_blank" rel="noopener noreferrer">技术作品</a>${escapeHtml(AUTHOR_LINE_2_BEFORE_PRACTICE)}<a href="${AUTHOR_PRACTICE_URL}" target="_blank" rel="noopener noreferrer">工程实践</a>${escapeHtml(AUTHOR_LINE_2_TAIL)}</p>`,
  `<p>${escapeHtml(AUTHOR_LINE_3_EMOJI)} 更多请关注个人<a href="${AUTHOR_SITE_URL}" target="_blank" rel="noopener noreferrer">网络日志</a>；推广合作在<a href="${AUTHOR_ALLIANCE_URL}" target="_blank" rel="noopener noreferrer">博主联盟</a>。</p>`,
  '</blockquote>',
].join('\n')

export function getAuthorIntroHtml() {
  return AUTHOR_INTRO_HTML
}