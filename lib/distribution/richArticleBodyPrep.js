// 富文本长文（X / 知乎 / 头条 / 微博 / 公众号 / 抖音文章）：正文 HTML 不含文首作者 blockquote，避免与 authorIntroHtml 重复。

import { renderMarkdown } from '../research/markdown.js'
import { stripDuplicateTitleHeading, stripHeadAuthorIntro, stripHeadFirstPublishShortLink } from './markdownPrep.js'
import { plainFromHtml, stripDuplicateLeadingH1, stripLeadingBlockquotes } from './xhsLongArticlePrep.js'
import { summaryFromArticle } from '../site/articleSummary.js'

export const RICH_ARTICLE_BODY_PLATFORM_IDS = ['twitter', 'zhihu', 'toutiao', 'weibo', 'wechat', 'douyin-article']

export function needsRichArticleBodyPaste(platformIds) {
  const set = new Set(RICH_ARTICLE_BODY_PLATFORM_IDS)
  return (Array.isArray(platformIds) ? platformIds : []).some((id) => set.has(id))
}

/** 平台「简要介绍 / 导语 / 摘要」用文章摘要，不用作者介绍。 */
export function articleSubtitleFromSummary(summary, { max = 280, markdown = '', title = '' } = {}) {
  return summaryFromArticle({ summary, markdown, title, max })
}

/**
 * 从任务 Markdown 渲染站内正文 HTML（已去掉文首三行作者介绍与重复标题）。
 * 其他富文本平台：先粘 authorIntroHtml，再粘本对象的 html；X Articles 只用本对象正文，作者介绍在 xArticlePaste 文末；简要介绍填 subtitle。
 */
export function buildRichArticleBodyPasteFromMarkdown({ title, summary, markdown }) {
  let bodyMd = stripHeadAuthorIntro(String(markdown || '').trim())
  bodyMd = stripHeadFirstPublishShortLink(bodyMd).markdown
  bodyMd = stripDuplicateTitleHeading(bodyMd, title)
  let html = renderMarkdown(bodyMd, { title: String(title || '').trim() })
  html = stripLeadingBlockquotes(html)
  html = stripDuplicateLeadingH1(html, title)
  const text = plainFromHtml(html)
  const subtitle = articleSubtitleFromSummary(summary, { markdown, title })
  return { html, text, subtitle, skippedAuthorIntroInBody: true }
}