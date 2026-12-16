import assert from 'node:assert/strict'
import test from 'node:test'

import { BOOK_CONVENTION } from '../../lib/admin/bookConvention.js'
import { outlineBook, splitMarkdownBlocks } from '../../lib/admin/bookOutline.js'

test('outline numbers parts and chapters, and keeps the preface unnumbered', () => {
  const groups = outlineBook([
    { id: 'preface', label: '序 · 全书概览', preface: true, items: [{ id: 'open', title: '翻开这本书' }] },
    {
      id: 'writing',
      label: '写法',
      items: [
        { id: 'rules', title: '写作规范', sections: [{ id: 'a', title: '规则的来源' }, { id: 'b', title: '第一节　已经编过' }] },
        { id: 'styles', title: '写作方法' },
      ],
    },
    { id: 'subjects', label: '对象', items: [{ id: 'person', title: '人物观察' }] },
  ])

  assert.equal(groups[0].label, '序 · 全书概览')
  assert.equal(groups[0].items[0].title, '翻开这本书')
  assert.equal(groups[0].items[0].chapter, '序 · 全书概览')
  assert.equal(groups[1].label, '第一篇 · 写法')
  assert.equal(groups[1].items[0].title, '第一章　写作规范')
  assert.equal(groups[1].items[0].heading, '写作规范')
  assert.equal(groups[1].items[0].chapter, '第一章')
  assert.equal(groups[1].items[0].sections[0].title, '第一节　规则的来源')
  assert.equal(groups[1].items[0].sections[0].heading, '规则的来源')
  assert.equal(groups[1].items[0].sections[1].title, '第一节　已经编过')
  assert.equal(groups[1].items[1].title, '第二章　写作方法')
  assert.equal(groups[2].label, '第二篇 · 对象')
  assert.equal(groups[2].items[0].title, '第三章　人物观察')
})

test('markdown blocks split chapters and sections outside code fences', () => {
  const blocks = splitMarkdownBlocks(`# 标题

开篇

## 基本模型

模型正文

### 一条

细节

\`\`\`
## 不算章节
### 也不算
\`\`\`

## 命名

命名正文
`)

  assert.equal(blocks.intro, '开篇')
  assert.equal(blocks.sections.length, 2)
  assert.equal(blocks.sections[0].title, '基本模型')
  assert.match(blocks.sections[0].lead, /模型正文/)
  assert.doesNotMatch(blocks.sections[0].lead, /不算章节/)
  assert.equal(blocks.sections[0].sections[0].title, '一条')
  assert.match(blocks.sections[0].sections[0].body, /^细节/)
  assert.match(blocks.sections[0].sections[0].body, /不算章节/)
  assert.equal(blocks.sections[1].title, '命名')
  assert.doesNotMatch(blocks.sections[1].lead, /不算章节/)
  assert.equal(blocks.sections[1].sections.length, 0)
})

test('shared convention entry stays a single short line', () => {
  assert.equal(BOOK_CONVENTION.label, '体例')
  assert.equal(BOOK_CONVENTION.entry, '篇 · 章 · 节 · 段 · 点 · 表 · 图')
  assert.ok(BOOK_CONVENTION.summary.length < 120)
})
