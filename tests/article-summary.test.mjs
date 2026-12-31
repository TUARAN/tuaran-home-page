import assert from 'node:assert/strict'
import test from 'node:test'

import { AUTHOR_INTRO_MARKDOWN, AUTHOR_LINE_1, AUTHOR_LINE_2, AUTHOR_LINE_3 } from '../lib/site/authorIntroMarkdown.js'
import { looksLikeAuthorIntro, summaryFromArticle, summaryFromText } from '../lib/site/articleSummary.js'
import { buildRichArticleBodyPasteFromMarkdown } from '../lib/distribution/richArticleBodyPrep.js'
import { DISTRIBUTION_PLAYBOOKS } from '../lib/distribution/playbooks.js'
import { HARNESS_CHANGELOG } from '../lib/distribution/harnessChangelog.js'
import { HARNESS_RULES, HARNESS_VERSION } from '../lib/distribution/harness.js'
import { buildDistributionTaskPrompt } from '../lib/distribution/taskPrompt.js'

test('作者介绍摘要被识别并回退到正文首段', () => {
  const screenshotSummary = `> ✨ ${AUTHOR_LINE_1.replace(/^✨\s*/, '')} > 📚 持续出版多部[技术作品](https://2aran.com/resources/books)`
  assert.equal(looksLikeAuthorIntro(screenshotSummary), true)
  assert.equal(looksLikeAuthorIntro(AUTHOR_INTRO_MARKDOWN), true)
  assert.equal(looksLikeAuthorIntro('文章真正摘要：HOpt 找到了框架里的缓存破坏问题。'), false)

  const markdown = `${AUTHOR_INTRO_MARKDOWN}\n\n## 一、结论\n\n真正的正文首段。\n\n第二段不应该进摘要。`
  assert.equal(summaryFromArticle({ summary: screenshotSummary, markdown }), '真正的正文首段。')
  assert.equal(summaryFromArticle({ summary: AUTHOR_INTRO_MARKDOWN, markdown }), '真正的正文首段。')
  assert.equal(
    summaryFromArticle({ summary: AUTHOR_LINE_1, plainText: `${AUTHOR_LINE_1}\n${AUTHOR_LINE_2}\n${AUTHOR_LINE_3}\n正文第一段。` }),
    '正文第一段。',
  )
  assert.equal(summaryFromText(`${AUTHOR_INTRO_MARKDOWN}\n\n![](https://img.example/a.png)\n\n超短段落。`, { markdown: true }), '超短段落。')
})

test('摘要保护不覆盖正常的任务摘要', () => {
  const markdown = `${AUTHOR_INTRO_MARKDOWN}\n\n## 一、结论\n\n正文第一段。`
  assert.equal(summaryFromArticle({ summary: '任务自己的摘要。', markdown }), '任务自己的摘要。')
  const rich = buildRichArticleBodyPasteFromMarkdown({ title: 'T', summary: AUTHOR_INTRO_MARKDOWN, markdown })
  assert.equal(rich.subtitle, '正文第一段。')
  const prompt = buildDistributionTaskPrompt({
    title: 'T', url: 'https://2aran.com/articles/t', summary: AUTHOR_INTRO_MARKDOWN, markdown,
  })
  assert.match(prompt, /- 摘要：正文第一段。/)
  assert.doesNotMatch(prompt, /- 摘要：> ✨ 涂阿燃/)
})

test('各平台手册明确摘要不能用作者介绍', () => {
  assert.ok(HARNESS_RULES.some((section) => section.rules.some((rule) => /任何平台的摘要都禁止使用作者介绍/.test(rule))))
  const juejin = DISTRIBUTION_PLAYBOOKS.juejin.steps.join('\n')
  assert.match(juejin, /任务 `summary` 压缩/)
  assert.match(juejin, /禁止用正文开头或作者介绍/)
  assert.match(juejin, /弹窗若预填作者介绍先清空再填/)
  for (const playbook of ['csdn', 'weibo', 'wechat', 'toutiao', 'douyin-article', 'xiaohongshu']) {
    assert.match(DISTRIBUTION_PLAYBOOKS[playbook].steps.join('\n'), /禁止作者介绍|禁止用正文开头|摘要不能是作者介绍|不能是作者介绍/, playbook)
  }
  assert.equal(HARNESS_VERSION, '1.25.0')
  assert.equal(HARNESS_CHANGELOG[0].version, HARNESS_VERSION)
})
