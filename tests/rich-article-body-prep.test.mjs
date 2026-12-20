import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildRichArticleBodyPasteFromMarkdown,
  needsRichArticleBodyPaste,
} from '../lib/distribution/richArticleBodyPrep.js'
import { AUTHOR_INTRO_MARKDOWN } from '../lib/site/authorIntroMarkdown.js'

test('needsRichArticleBodyPaste 只对富文本长文平台', () => {
  assert.equal(needsRichArticleBodyPaste(['twitter', 'juejin']), true)
  assert.equal(needsRichArticleBodyPaste(['juejin', 'csdn', 'segmentfault']), false)
  assert.equal(needsRichArticleBodyPaste(['wechat']), true)
  assert.equal(needsRichArticleBodyPaste(['douyin-article']), true)
})

test('buildRichArticleBodyPasteFromMarkdown 不含文首作者 blockquote', () => {
  const markdown = `${AUTHOR_INTRO_MARKDOWN}\n\n## 正文\n\n段落。`
  const { html, text, subtitle, skippedAuthorIntroInBody } = buildRichArticleBodyPasteFromMarkdown({
    title: '演示',
    summary: '智能体要交付可核验的外部结果。',
    markdown,
  })
  assert.equal(skippedAuthorIntroInBody, true)
  assert.equal(subtitle, '智能体要交付可核验的外部结果。')
  assert.doesNotMatch(html, /<blockquote/)
  assert.doesNotMatch(text, /涂阿燃 ·/)
  assert.ok(html.includes('正文'))
  assert.ok(text.includes('段落'))
})