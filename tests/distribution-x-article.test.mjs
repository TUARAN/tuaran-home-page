import assert from 'node:assert/strict'
import test from 'node:test'

import { DISTRIBUTION_PLAYBOOKS } from '../lib/distribution/playbooks.js'
import { buildRichArticleBodyPasteFromMarkdown } from '../lib/distribution/richArticleBodyPrep.js'
import { AUTHOR_INTRO_MARKDOWN } from '../lib/site/authorIntroMarkdown.js'
import { X_ARTICLE_FALLBACK_COVER_URL, buildXArticlePaste, tableToList, toXArticleBodyHtml } from '../lib/distribution/xArticlePrep.js'

const MD = `${AUTHOR_INTRO_MARKDOWN}

导语第一段。

## 一、结论

正文 **加粗**

![图一](https://img.example/a.png)

### 小节

| 产品 | star | 备注 |
|---|---|---|
| T3 | 8.1万 | 头部 |
`

function paste(markdown = MD) {
  const rich = buildRichArticleBodyPasteFromMarkdown({ title: 'T', summary: '摘要', markdown })
  return buildXArticlePaste({ bodyHtml: rich.html, subtitle: rich.subtitle })
}

test('X 粘贴包：正文开头是正文，作者介绍三段在文末分隔线之后', () => {
  const x = paste()
  assert.match(x.html, /^<p>导语第一段。<\/p>/)
  const [body, tail] = x.html.split('<hr>')
  assert.doesNotMatch(body, /涂阿燃/)
  assert.equal((tail.match(/<p>/g) || []).length, 3)
  assert.match(tail, /^<p>✨ 涂阿燃 ·/)
  assert.doesNotMatch(x.html, /<blockquote/)
  assert.ok(x.authorIntroAtEnd)
  assert.match(x.text, /^导语第一段。/)
  assert.match(x.text, /---\n\n✨ 涂阿燃/)
})

test('X 粘贴包：两级标题、表格改列表、图片占位与 banner', () => {
  const x = paste()
  assert.match(x.html, /<h1>一、结论<\/h1>/)
  assert.match(x.html, /<h2>小节<\/h2>/)
  assert.doesNotMatch(x.html, /<h3|<table|<img|<figure|class=|id=/)
  assert.match(x.html, /<li><strong>T3<\/strong>：star：8\.1万；备注：头部<\/li>/)
  assert.match(x.html, /<p>\[\[IMG1\]\]<\/p>/)
  assert.deepEqual(x.images, [{ src: 'https://img.example/a.png', caption: '图一' }])
  assert.equal(x.coverImageUrl, 'https://img.example/a.png')
  assert.equal(x.subtitle, '摘要')
})

test('X 粘贴包：正文无图时 banner 用站点分享卡', () => {
  const x = paste('## 一\n\n正文')
  assert.deepEqual(x.images, [])
  assert.equal(x.coverImageUrl, X_ARTICLE_FALLBACK_COVER_URL)
})

test('表格无表头时每行首列加粗、其余原样', () => {
  assert.equal(tableToList('<table><tr><td>a</td><td>b</td></tr></table>'), '<ul><li><strong>a</strong>：b</li></ul>')
  assert.equal(toXArticleBodyHtml('<p>x</p>').images.length, 0)
  const inline = toXArticleBodyHtml('<p>前 <img src="https://i/a.png" alt="a"> 后</p><figure><img src="https://i/b.png"></figure>')
  assert.equal(inline.html, '<p>前</p><p>[[IMG1]]</p><p>后</p><p>[[IMG2]]</p>')
  assert.equal(inline.images.length, 2)
})

test('X 手册：banner 必填，正文只用 xArticlePaste', () => {
  const steps = DISTRIBUTION_PLAYBOOKS.twitter.steps.join('\n')
  assert.match(steps, /Banner（\*\*必填\*\*）/)
  assert.match(steps, /coverImageUrl/)
  assert.match(steps, /xArticlePaste\.html/)
  assert.doesNotMatch(steps, /封面（可选）/)
  assert.doesNotMatch(steps, /先 `keyboard\.paste\(\{ text, html: authorIntroHtml \}\)`/)
})
