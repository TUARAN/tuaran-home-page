// 「ego」按钮复制的分发任务：只携带本次任务，规则和平台手册在 `2aran-distributor` skill 里。
// 任务台模式（buildDistributionClaimPrompt）只给任务地址和 token，文章由智能体从接口领取；
// 任务表不可用时退回离线任务（buildDistributionTaskPrompt），整篇 Markdown 随提示词复制。

import {
  DISTRIBUTOR_SKILL_NAME,
  GUEST_EGO_BROWSER_PROFILE,
  HARNESS_VERSION,
  SITE_ORIGIN,
} from './harness.js'
import { INSTALL_GUIDE_URL } from './installGuide.js'
import { prepareDistributionMarkdown } from './markdownPrep.js'
import { getAuthorIntroHtml } from '../site/authorIntroMarkdown.js'
import { summaryFromArticle } from '../site/articleSummary.js'
import { DISTRIBUTION_AGENT_PLATFORM_IDS } from './playbooks.js'
import { getDistributionPlatform } from './platforms.js'
import { buildXhsLongArticlePasteFromMarkdown } from './xhsLongArticlePrep.js'

export function absolutizeMarkdownUrls(markdown) {
  return String(markdown || '').replace(/(\]\()(\/[^)\s]*)/g, (_, open, path) => `${open}${SITE_ORIGIN}${path}`)
}

function longestBacktickRun(text) {
  let longest = 0
  for (const match of String(text || '').matchAll(/`+/g)) longest = Math.max(longest, match[0].length)
  return longest
}

function cleanLine(value) {
  return String(value || '').replace(/\s+/g, ' ').trim()
}

function skillCheckLines(action, { audience = 'owner' } = {}) {
  const install =
    audience === 'guest'
      ? `如果没有这个 skill，或版本不是 ${HARNESS_VERSION}，先按 ${INSTALL_GUIDE_URL} 的说明安装或更新到 ${HARNESS_VERSION}，确认 skill 已加载后再执行；无法更新时再停下告诉我。`
      : `如果没有这个 skill，或版本不是 ${HARNESS_VERSION}，先在调度电脑按 ${INSTALL_GUIDE_URL} 的说明安装或更新到 ${HARNESS_VERSION}（有 tuaran-home-page 仓库时也可运行 \`npm run distributor:skill:install\`），确认 skill 已加载后再执行；无法更新时再停下告诉我。`
  return [`用 \`${DISTRIBUTOR_SKILL_NAME}\` skill ${action}（harness ${HARNESS_VERSION}）。`, install]
}

export function distributionAgentJobUrl(jobId, origin = SITE_ORIGIN) {
  return `${String(origin || SITE_ORIGIN).replace(/\/+$/, '')}/api/distribution/agent/jobs/${jobId}`
}

export function formatPlannedExecutionTime(value) {
  const ms = Number(value)
  if (!Number.isFinite(ms) || ms <= 0) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms))
  const pick = (type) => parts.find((part) => part.type === type)?.value || ''
  const year = pick('year')
  const month = pick('month')
  const day = pick('day')
  const hour = pick('hour')
  const minute = pick('minute')
  if (!year || !month || !day || hour === '' || !minute) return ''
  return `${year}-${month}-${day} ${hour}:${minute}`
}

export function buildDistributionClaimPrompt({ jobId, token, title = '', contentShape = 'article', origin = SITE_ORIGIN, plannedAt = 0 } = {}) {
  const planned = formatPlannedExecutionTime(plannedAt)
  return [
    ...skillCheckLines('领取并执行 2aran 分发任务'),
    '',
    '按 skill 的「任务台模式」领取任务、逐平台回报、最后收尾。',
    '',
    contentShape === 'short'
      ? `- 形态：观点（沸点 / 推文 / 想法等）${title ? ` · ${cleanLine(title)}` : ''}`
      : (title ? `- 文章：${cleanLine(title)}` : null),
    planned ? `- 计划执行时间：${planned}（北京时间）` : null,
    `- 任务地址：${distributionAgentJobUrl(jobId, origin)}`,
    `- token：${token}`,
    '- token 72 小时内有效，任务收尾或取消后失效；不要写进文件或发到别处。',
    '',
  ].filter((line) => line !== null).join('\n')
}

export function buildDistributionTaskPrompt({
  title,
  url,
  summary = '',
  tags = [],
  markdown = '',
  platformIds = DISTRIBUTION_AGENT_PLATFORM_IDS,
} = {}) {
  const platforms = (Array.isArray(platformIds) ? platformIds : [])
    .map(getDistributionPlatform)
    .filter(Boolean)
  const body = absolutizeMarkdownUrls(prepareDistributionMarkdown(markdown, { title })).trim()
  const fence = '`'.repeat(Math.max(3, longestBacktickRun(body) + 1))
  const tagList = (Array.isArray(tags) ? tags : []).map(cleanLine).filter(Boolean)
  const safeSummary = summaryFromArticle({ summary, markdown: body, title, max: 600 })
  const wantsXhs = platforms.some((platform) => platform.id === 'xiaohongshu')

  const lines = [
    ...skillCheckLines('执行下面的 2aran 分发任务'),
    '',
    '## 目标平台',
    ...platforms.map((platform) => `- ${platform.shortLabel}（\`${platform.id}\`）`),
    '',
    '## 文章信息',
    `- 标题：${cleanLine(title)}`,
    `- 站内原文：${url}`,
    safeSummary ? `- 摘要：${cleanLine(safeSummary)}` : null,
    tagList.length ? `- 站内标签：${tagList.join('、')}` : null,
    '',
    '## 作者介绍 HTML（除 X 外，富文本平台先粘这段，再粘站内正文）',
    '',
    '```html',
    getAuthorIntroHtml(),
    '```',
    '',
    '## Markdown 原文',
    '',
    `${fence}markdown`,
    body,
    fence,
    '',
  ]

  if (platforms.some((platform) => platform.id === 'twitter')) {
    lines.push(
      '## X Articles（自动粘贴）',
      '',
      '- X 正文**不要**先粘上文「作者介绍 HTML」：X 卡片摘要取正文开头；粘贴包顺序为正文 → 首发短链（若有）→ 文末分隔线后的作者介绍三段，作者介绍放最末尾。',
      '- 在 `tuaran-home-page` 仓库根执行：`node scripts/distributor-x-paste.mjs --title ' +
        JSON.stringify(cleanLine(title)) +
        ' --summary ' +
        JSON.stringify(cleanLine(safeSummary)) +
        '`，stdin 用上文 Markdown 原文；内联 SVG 自动导出 PNG，按 `localPath` 上传，禁止粘贴图形源码。解析 stdout JSON 后按 X 手册使用（`html`/`text` 粘正文，`images` 对应 `[[IMGn]]`，`coverImageUrl` 作 banner，必填）。',
      '',
    )
  }

  if (wantsXhs) {
    const { lead } = buildXhsLongArticlePasteFromMarkdown({
      title: cleanLine(title),
      summary: cleanLine(safeSummary),
      markdown: body,
    })
    lines.push(
      '## 小红书长文（自动粘贴）',
      '',
      '- tiptap **不要**粘上文「作者介绍 HTML」。',
      '- 在 `tuaran-home-page` 仓库根执行：`node scripts/distributor-xhs-paste.mjs --title ' +
        JSON.stringify(cleanLine(title)) +
        ' --summary ' +
        JSON.stringify(cleanLine(safeSummary)) +
        '`，stdin 用上文 Markdown 原文；解析 stdout JSON 后 `keyboard.paste({ text, html })`。',
      lead ? `- 一键排版后第 1 张须含摘要首句，lead 前缀：\`${lead.slice(0, Math.min(40, lead.length))}\`` : null,
      '',
    )
  }

  return lines.filter((line) => line !== null).join('\n')
}

export function buildGuestDistributionTaskPrompt({
  title,
  url,
  summary = '',
  tags = [],
  platformIds = DISTRIBUTION_AGENT_PLATFORM_IDS,
  profileId = GUEST_EGO_BROWSER_PROFILE.profileId,
} = {}) {
  const platforms = (Array.isArray(platformIds) ? platformIds : [])
    .map(getDistributionPlatform)
    .filter(Boolean)
  const tagList = (Array.isArray(tags) ? tags : []).map(cleanLine).filter(Boolean)
  const excerpt = summaryFromArticle({ summary, title, max: 600 }).slice(0, 600)

  const lines = [
    ...skillCheckLines('执行下面的 2aran 分发任务（自备账号）', { audience: 'guest' }),
    '',
    '- 模式：自备账号（guest）',
    `- ego profileId：\`${String(profileId || GUEST_EGO_BROWSER_PROFILE.profileId).trim() || GUEST_EGO_BROWSER_PROFILE.profileId}\``,
    '- 不要带 Bearer token，不要请求站长任务台接口。',
    '',
    '按 skill 的「自备账号模式」处理；平台手册与站长任务台共用，但浏览器 profile 与登录 handOff 对象以本节为准。',
    '',
    '## 目标平台',
    ...platforms.map((platform) => `- ${platform.shortLabel}（\`${platform.id}\`）`),
    '',
    '## 文章信息',
    `- 标题：${cleanLine(title)}`,
    `- 站内原文：${url}`,
    excerpt ? `- 摘要（可作各平台摘要，不编造）：${excerpt}` : null,
    tagList.length ? `- 站内标签：${tagList.join('、')}` : null,
    '',
    '## 正文获取（默认防全文镜像）',
    `- 打开站内原文 URL，按 skill「内容处理」从 \`article.prose-tuaran\` 或 \`main article\` 获取正文 HTML/Markdown，不要从本提示词复制全文。`,
    '- 发布时文首或文末保留原文链接；转载/翻译填写该 URL；「原创」仅在你本人撰写或已获授权时使用。',
    platforms.some((platform) => platform.id === 'xiaohongshu')
      ? '- 小红书长文：抓取正文 HTML 后 `node scripts/distributor-xhs-paste.mjs --title … --summary … --article-html-file /tmp/body.html`，用 stdout JSON 粘 tiptap；勿粘 authorIntroHtml。'
      : null,
    platforms.some((platform) => platform.id === 'twitter')
      ? '- X Articles：抓取正文 HTML 后 `node scripts/distributor-x-paste.mjs --title … --summary … --article-html-file /tmp/body.html`，按 X 手册使用 stdout JSON，示意图用 `localPath` 指向的 PNG 原位上传（banner 必填用 `coverImageUrl`，作者介绍在文末分隔线之后）；不要再单独粘作者介绍。'
      : null,
    '',
  ]

  return lines.filter((line) => line !== null).join('\n')
}
