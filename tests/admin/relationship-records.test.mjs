import test from 'node:test'
import assert from 'node:assert/strict'
import { groupRecords } from '../../app/(admin)/admin/personal-profile/relationshipRecords.mjs'
import { renderMarkdown } from '../../lib/research/markdown.js'

test('按主题保留各版原文，数字版本倒序，排除其他备忘', () => {
  const notes = ['读书｜V2', '旅行｜V1', '读书｜V10', '其他', '旅行｜V0'].map((key, id) => ({
    id, title: `关系原文｜${key}｜2027-01-01`, body: '  **正文**\n',
  }))
  const groups = groupRecords([...notes, { title: '其他｜读书｜V1｜2027-01-01' }])
  assert.deepEqual(groups.map(g => [g.topic, g.records.map(r => r.version)]), [['读书', [10, 2]], ['旅行', [1]]])
  assert.equal(groups[0].records[0].body, notes[2].body)
})

test('阅读模式保留标题、加粗、分行引用、列表、表格、分隔线和链接', () => {
  const html = renderMarkdown('# 主题\n\n## 章节\n\n> **甲**\n> 乙\n\n- 一\n- 二\n\n|甲|乙|\n|---|---|\n|1|2|\n\n---\n\n[来源](https://example.org)', { breaks: true })
  for (const fragment of ['<h1 ', '<h2 ', '<blockquote>', '<strong>甲</strong>', '<br', '<li>', 'class="table-scroll"><table>', '<td>2</td>', '<hr', 'href="https://example.org']) {
    assert.ok(html.includes(fragment), fragment)
  }
})
