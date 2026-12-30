import test from 'node:test'
import assert from 'node:assert/strict'
import { compare } from './doc-diff.mjs'
const rows = [
  ['问题', '关键词', '答案', '卡片封面（URL 地址）', 'H5链接'],
  ['问题一', '词', '原始答案', '/', '/'],
  ['编号', '风格', '封面标题与副标题', '封面URL', '适用场景'],
  ['UB01', '图', '文', 'https://example.org/a', '场景'],
]
test('校验快照，不把缺失或重复表格当作删除', () => {
  assert.equal(compare('biz', rows, rows).state, 'same')
  for (const input of [[], rows.slice(0, 2), rows.slice(1), [...rows, rows.at(-1)]])
    assert.throws(() => compare('biz', rows, input))
})
test('正文、链接、封面与新增独立计数，报告不含正文或链接', () => {
  const now = structuredClone(rows)
  now[1][2] = '新答案'
  assert.equal(compare('biz', rows, now).state, 'assess')
  now[1][4] = 'https://example.org/new'
  now[3][3] = 'https://example.org/image'
  now.splice(2, 0, ['问题二', '关键词', '正文', '/', '/'])
  const diff = compare('biz', rows, now)
  assert.equal(diff.state, 'review')
  assert.equal(diff.added, 1)
  assert.equal(diff.edited, 2)
  assert.equal(compare('biz', now, rows).removed, 1)
  assert.doesNotMatch(JSON.stringify(diff), /example|答案二|新答案|问题二/)
})
test('四列封面、按名读取、独立跟踪反例和说明，不回传原文', () => {
  const next = {
    rows: rows.map((r) =>
      r[0] === '编号' || r[0] === 'UB01' ? r.slice(0, 4) : [r[0], r[2], r[1], ...r.slice(3)],
    ),
    cases: [['1', '敏感原文']],
    history: [['日期值', '变更']],
    headers: [
      ['序号', '案例'],
      ['日期', '内容'],
    ],
    notes: ['规范'],
  }
  const a = compare('biz', rows, next)
  assert.equal(a.edited, 0)
  assert.equal(a.state, 'review')
  assert.equal(compare('biz', next, next).state, 'same')
  const b = compare('biz', next, { ...next, cases: [['1', '变化原文']] })
  assert.notEqual(b.base, b.version)
  assert.match(b.changes.join(), /反例 1 修改/)
  assert.doesNotMatch(JSON.stringify(b), /原文/)
  assert.throws(() => compare('biz', next, { ...next, cases: [] }))
})
