import test from 'node:test'
import assert from 'node:assert/strict'
import { draftPrefix, readDrafts, removeMatching, writeDraft } from '../../lib/article/localDrafts.mjs'

function fixture() {
  const values = new Map()
  return {
    get length() { return values.size },
    key: index => [...values.keys()][index],
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  }
}
const draft = { title: '测试', slug: 'a', summary: '', coverUrl: '', tags: '', contentText: '正文',
  content: { type: 'markdown', markdown: '正文' }, revision: 2, savedAt: 1 }
const prefix = draftPrefix('owner', '1')
test('重开只返回同账号同文章，保留不同标签的副本', () => {
  const db = fixture()
  for (const key of [prefix, draftPrefix('owner', '10'), draftPrefix('owner', ''), draftPrefix('other', '1')]) {
    writeDraft(db, key + 'a', draft)
  }
  writeDraft(db, prefix + 'b', { ...draft, savedAt: 3 })
  assert.deepEqual(readDrafts(db, prefix).map(x => x.key), [prefix + 'b', prefix + 'a'])
  assert.deepEqual(readDrafts(db, draftPrefix('', '1')), [])
})
test('保存成功只清理已提交的那一份，后输入的文本以及新稿不变', () => {
  const db = fixture()
  const old = writeDraft(db, prefix + 'a', draft)
  writeDraft(db, draftPrefix('owner', '') + 'a', draft)
  const latest = writeDraft(db, prefix + 'a', { ...draft, title: '更新' })
  removeMatching(db, old)
  assert.equal(readDrafts(db, prefix)[0].draft.title, '更新')
  removeMatching(db, latest)
  assert.equal(db.length, 1)
})
test('损坏和无账号旧副本不载入，写入失败后可以重试', () => {
  const db = fixture()
  db.setItem(prefix + 'a', '{')
  db.setItem(prefix + 'b', JSON.stringify({ ...draft, content: null }))
  db.setItem('article-draft:1', JSON.stringify(draft))
  assert.deepEqual(readDrafts(db, prefix), [])
  const old = writeDraft(db, prefix + 'c', draft)
  assert.throws(() => writeDraft({ setItem() { throw Error('quota') } }, old.key, draft))
  assert.equal(db.getItem(old.key), old.raw)
  writeDraft(db, old.key, { ...draft, content: { type: 'doc', content: [] } })
  assert.equal(readDrafts(db, prefix)[0].draft.content.type, 'doc')
})
