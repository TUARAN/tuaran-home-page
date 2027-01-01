import assert from 'node:assert/strict'
import test from 'node:test'

import {
  containsInlineSvgOrHtmlFigure,
  ensureDistributionHeaderOrder,
  finalizeDistributionMarkdown,
  listMarkdownImageUrls,
  normalizeDistributionSourcesHeading,
  unifyIntroBlockquoteLines,
  prepareDistributionMarkdown,
  normalizeDistributionSourcesSection,
  relocateBoundaryNotesToEnd,
  stripDistributionTranslationOpener,
  stripDuplicateTitleHeading,
} from '../lib/distribution/markdownPrep.js'
import { AUTHOR_INTRO_MARKDOWN } from '../lib/site/authorIntroMarkdown.js'
import { normalizeDistributionJobInput } from '../lib/distribution/jobs.js'
import { buildDistributionTaskPrompt } from '../lib/distribution/taskPrompt.js'
import { SITE_ORIGIN } from '../lib/distribution/harness.js'

test('stripDuplicateTitleHeading removes matching leading H1/H2', () => {
  const title = '中国移动 OAS 是什么'
  const raw = `# ${title}\n\n> 署名\n\n## 正文`
  assert.equal(stripDuplicateTitleHeading(raw, title), `> 署名\n\n## 正文`)
  assert.equal(stripDuplicateTitleHeading(`## ${title}\nbody`, title), 'body')
  assert.equal(stripDuplicateTitleHeading('# 别的标题\nbody', title), `# 别的标题\nbody`)
})

test('author intro markdown is one blockquote with three consecutive quote lines', () => {
  assert.match(
    AUTHOR_INTRO_MARKDOWN,
    /> ✨ 涂阿燃 ·[\s\S]*\n> 📚 持续出版[\s\S]*\n> 🔗 更多请关注/,
  )
  assert.doesNotMatch(AUTHOR_INTRO_MARKDOWN, />\n\n>/)
})

test('unifyIntroBlockquoteLines removes blank lines between consecutive quote lines', () => {
  const split = `> 涂阿燃 · A\n\n> 第二行\n\n> 第三行\n\n## 正文\n\n段落。`
  const out = unifyIntroBlockquoteLines(split)
  assert.match(out, /> 涂阿燃 · A\n> 第二行\n> 第三行/)
})

test('prepareDistributionMarkdown prepends author intro when missing', () => {
  const out = prepareDistributionMarkdown('## 正文\n\n段落。', { title: '标题' })
  assert.match(out, /^> ✨ 涂阿燃 ·[\s\S]*## 正文/)
})

test('prepareDistributionMarkdown replaces a split author intro with one standard block', () => {
  const raw = `> 涂阿燃 · 旧头衔\n\n> 持续出版多部技术作品。\n\n> 更多请关注个人网络日志。\n\n## 正文\n\n段落。`
  const out = prepareDistributionMarkdown(raw, { title: '标题' })
  assert.equal(out, `${AUTHOR_INTRO_MARKDOWN}\n\n## 正文\n\n段落。`)
})

// #708：文首是与标题相同的 `# 标题`，后面已有作者介绍时，不应再补一份。
test('prepareDistributionMarkdown keeps one intro when the title heading comes first', () => {
  const title = 'Continuous Batching'
  const raw = `# ${title}\n\n${AUTHOR_INTRO_MARKDOWN}\n\n## 一、正文\n\n段落。`
  const out = prepareDistributionMarkdown(raw, { title })
  assert.equal(out, `${AUTHOR_INTRO_MARKDOWN}\n\n## 一、正文\n\n段落。`)
  assert.equal(out.match(/涂阿燃 ·/g).length, 1)
})

test('prepareDistributionMarkdown merges duplicated intros around the title heading', () => {
  const title = 'Continuous Batching'
  const raw = `${AUTHOR_INTRO_MARKDOWN}\n\n# ${title}\n\n${AUTHOR_INTRO_MARKDOWN}\n\n> 第二段引用\n\n## 一、正文\n\n> 正文里的引用`
  const out = prepareDistributionMarkdown(raw, { title })
  assert.equal(out.match(/涂阿燃 ·/g).length, 1)
  assert.doesNotMatch(out, /^# /m)
  assert.match(out, /> 正文里的引用$/)
})

test('prepareDistributionMarkdown is idempotent', () => {
  const title = '标题'
  const once = prepareDistributionMarkdown(`# ${title}\n\n## 正文\n\n段落。`, { title })
  assert.equal(prepareDistributionMarkdown(once, { title }), once)
})

test('relocateBoundaryNotesToEnd moves scope blockquote after intro, before 信息来源', () => {
  const raw = [
    '> 涂阿燃 · 作者',
    '',
    '> 适用范围：数据截至 2026-11-20。',
    '',
    '## 一、正文',
    '',
    '段落。',
    '',
    '## 信息来源与持续验证',
    '',
    '- 来源 A',
  ].join('\n')
  const out = relocateBoundaryNotesToEnd(raw)
  assert.match(out, /^> 涂阿燃 · 作者[\s\S]*## 一、正文/)
  assert.doesNotMatch(out.split('## 一、正文')[0], /适用范围/)
  assert.match(out, /段落。[\s\S]*> 适用范围：[\s\S]*## 信息来源与持续验证/)
})

test('prepareDistributionMarkdown is used when normalizing jobs', () => {
  const input = normalizeDistributionJobInput({
    title: '标题 A',
    url: 'https://2aran.com/articles/x',
    markdown: '# 标题 A\n\n正文',
    platformIds: ['juejin'],
  })
  assert.match(input.markdown, /^> ✨ 涂阿燃 ·[\s\S]*\n正文$/)
})

test('normalizeDistributionJobInput relocates boundary notes like site rendering', () => {
  const input = normalizeDistributionJobInput({
    title: '标题 A',
    url: 'https://2aran.com/articles/x',
    markdown:
      '> 适用范围：边界。\n\n## 正文\n\n内容。\n\n## 信息来源\n\n- 参考：[示例](https://example.com/ref)，2026-01-01。',
    platformIds: ['juejin'],
  })
  assert.match(input.markdown, /内容。[\s\S]*> 适用范围：[\s\S]*## 来源/)
  assert.doesNotMatch(input.markdown.split('## 正文')[0], /适用范围/)
})

test('prepareDistributionMarkdown inserts short link after author intro', () => {
  const short = 'https://2aran.com/s/xyz99'
  const out = prepareDistributionMarkdown('## 正文\n\n段落。', { title: '标题', firstPublishShortUrl: short })
  assert.match(out, /^> ✨ 涂阿燃 ·[\s\S]*\n文章首发在：https:\/\/2aran\.com\/s\/xyz99\n\n## 正文/)
})

test('prepareDistributionMarkdown reorders short link before author intro', () => {
  const short = 'https://2aran.com/s/abc12'
  const raw = `${short}\n\n${AUTHOR_INTRO_MARKDOWN}\n\n## 正文\n\n段落。`
  const out = prepareDistributionMarkdown(raw, { title: '标题' })
  const idxIntro = out.indexOf('> ✨ 涂阿燃 ·')
  const idxShort = out.indexOf(short)
  const idxBody = out.indexOf('## 正文')
  assert.ok(idxIntro < idxShort && idxShort < idxBody)
})

test('stripDistributionTranslationOpener removes translation lead-in only for distribution', () => {
  const raw = '张三在 2026 年 1 月 1 日发表了英文原文。\n\n## 一、正文\n\n段落。'
  const out = stripDistributionTranslationOpener(raw)
  assert.doesNotMatch(out, /发表了英文原文/)
  assert.match(out, /## 一、正文/)
})

test('normalizeDistributionSourcesHeading aligns footer heading', () => {
  assert.equal(normalizeDistributionSourcesHeading('## 信息来源与说明\n\n- a'), '## 来源\n\n- a')
})

test('prepareDistributionMarkdown is idempotent with short link', () => {
  const short = 'https://2aran.com/s/test1'
  const once = prepareDistributionMarkdown('## 节\n\n正文', { title: 't', firstPublishShortUrl: short })
  assert.equal(prepareDistributionMarkdown(once, { title: 't', firstPublishShortUrl: short }), once)
  assert.equal(ensureDistributionHeaderOrder(once, { firstPublishShortUrl: short }), once)
})

test('finalizeDistributionMarkdown refreshes legacy author intro and short link copy', () => {
  const short = 'https://2aran.com/s/legacy1'
  const legacy = [
    '> ✨ 涂阿燃 · AI Agent 前沿部署工程师（FDE）· 社会观察 · 技术作者 · 社区 KOL，粉丝 5 万+，内容月曝光百万+',
    '> 📚 持续出版多部技术作品，深度参与开源社区与智能体工程实践，全面拥抱 AI 与去中心化。',
    '> 🔗 更多请关注个人网络日志；推广合作在博主联盟。',
    '',
    short,
    '',
    '## 正文',
    '',
    '段落。',
  ].join('\n')
  const out = finalizeDistributionMarkdown(legacy)
  assert.match(out, /> ✨ 涂阿燃 · Agent 工程师 · 技术作者 · 社区 KOL · 社会观察/)
  assert.match(out, /\n文章首发在：https:\/\/2aran\.com\/s\/legacy1\n/)
  assert.doesNotMatch(out, /前沿部署工程师|FDE|AI Agent/)
})

test('offline task prompt drops duplicate title in markdown fence', () => {
  const prompt = buildDistributionTaskPrompt({
    title: '标题 B',
    url: `${SITE_ORIGIN}/articles/x`,
    markdown: '# 标题 B\n\n段落',
  })
  assert.match(prompt, /```markdown\n> ✨ 涂阿燃 ·[\s\S]*\n段落\n```/)
  assert.doesNotMatch(prompt, /```markdown\n# 标题 B/)
})

test('listMarkdownImageUrls flags on-site images', () => {
  const urls = listMarkdownImageUrls('![a](/images/x.png) ![b](https://example.com/y.png)')
  assert.equal(urls.length, 2)
  assert.equal(urls[0].onSite, true)
  assert.equal(urls[0].url, `${SITE_ORIGIN}/images/x.png`)
  assert.equal(urls[1].onSite, false)
})

test('containsInlineSvgOrHtmlFigure detects research diagrams', () => {
  assert.equal(containsInlineSvgOrHtmlFigure('<figure><svg></svg></figure>'), true)
  assert.equal(containsInlineSvgOrHtmlFigure('# 纯 Markdown'), false)
})

const COPILOT_SOURCE_BODY = [
  '## 正文',
  '',
  '段落。',
  '',
  '## 来源',
  '',
  '- 原创：2aran.com/s/IybRzRz',
  '- 转译原文：Alejandro Carderera de Diego、Timothée Defoin, More agents, fewer blind spots: Inside GitHub Copilot code review, github.blog/…, 2026-11-30, GitHub Blog.',
].join('\n')

test('normalizeDistributionSourcesSection removes 原创/转译原文 labels and short link repeat', () => {
  const out = normalizeDistributionSourcesSection(COPILOT_SOURCE_BODY)
  assert.match(out, /## 来源\n\n- Alejandro Carderera de Diego/)
  assert.doesNotMatch(out, /原创/u)
  assert.doesNotMatch(out, /转译原文/u)
  assert.doesNotMatch(out, /转译/u)
  assert.doesNotMatch(out, /2aran\.com\/s\//i)
})

test('normalizeDistributionSourcesSection collapses site 信息来源 bullets to one external line', () => {
  const raw = [
    '## 一、正文',
    '',
    '段落。',
    '',
    '## 信息来源与说明',
    '',
    '- 一手来源：Alejandro Carderera de Diego & Timothée Defoin，[More agents](https://github.blog/ai-and-ml/github-copilot/more-agents-fewer-blind-spots-inside-github-copilot-code-review/)，2026-11-30，GitHub Blog。',
    '- 资料截至 2026-12-01。',
    '- 版权归 GitHub 所有。',
  ].join('\n')
  const out = normalizeDistributionSourcesSection(raw)
  assert.match(out, /^## 一、正文[\s\S]*## 来源\n\n- Alejandro Carderera de Diego/u)
  assert.doesNotMatch(out, /资料截至/)
  assert.doesNotMatch(out, /一手来源/)
})

test('normalizeDistributionSourcesSection omits footer when no external source', () => {
  const raw = [
    '## 正文',
    '',
    '纯原创段落。',
    '',
    '## 信息来源',
    '',
    '- 本文由站长撰写。',
    '- 首发：2aran.com/s/abc99',
  ].join('\n')
  const out = normalizeDistributionSourcesSection(raw)
  assert.doesNotMatch(out, /^##\s+(?:信息来源|来源)/m)
})

test('prepareDistributionMarkdown applies source footer tightening at job prep', () => {
  const out = prepareDistributionMarkdown(COPILOT_SOURCE_BODY, { title: 'Copilot review' })
  assert.match(out, /段落。[\s\S]*## 来源\n\n- Alejandro/u)
  assert.doesNotMatch(out, /2aran\.com\/s\/IybRzRz/i)
  assert.doesNotMatch(out, /转译/u)
})

test('normalizeDistributionSourcesSection strips 来源 label and 非站内原创 from research-style bullets', () => {
  const raw = [
    '## 正文',
    '',
    '段落。',
    '',
    '## 来源',
    '',
    '- 来源：转译自 Dan Koe（@thedankoe）的 [How to fix your entire life in 1 day](https://x.com/thedankoe/status/2010751592346030461)，2026-01-12 16:31 UTC（2026-01-13 00:31 Asia/Shanghai）。非站内原创。',
  ].join('\n')
  const out = normalizeDistributionSourcesSection(raw)
  const bodyAfterHeading = out.split('## 来源\n\n')[1] || ''
  assert.match(out, /## 来源\n\n- 自 Dan Koe/u)
  assert.doesNotMatch(bodyAfterHeading, /来源/u)
  assert.doesNotMatch(out, /非站内原创/u)
  assert.doesNotMatch(out, /转译/u)
})