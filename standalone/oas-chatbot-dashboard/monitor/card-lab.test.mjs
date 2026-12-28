import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { select, draft } from '../lab/model.mjs'
import { labAssets } from '../lab/build.mjs'
import { renderInventory } from '../lib/mango-inventory.mjs'

const rows = Array.from({ length: 17 }, (_, i) => ({
  name: '玩法' + (i + 1),
  words: '示例' + (i + 1),
  description: '详情',
  image: '',
  host: 'example.test',
}))
test('single card links, detail postback and safe text paths', () => {
  const item = select(rows, '示例12').items
  assert.equal(item[0], rows[11])
  const result = draft(item)
  const buttons = result.contents[0].message.generalPurposeCard.content.suggestions
  const { k, t } = JSON.parse(buttons[1].reply.postback.data)
  assert.ok(t)
  assert.equal(select(rows, k).text, '玩法12 · 详情')
  assert.ok(!JSON.stringify(result).includes('example.test'))
  for (const q of ['月租多少', '我还剩多少流量', '未收录', '']) assert.ok(select(rows, q).text)
  assert.throws(() => draft([]))
  assert.throws(() => draft(rows))
})
test('carousel pages cover every row once and wrap, with no empty link action', () => {
  const pages = [0, 5, 10, 15, 17].map((n) => select(rows, '还有什么玩法', n).items)
  assert.deepEqual(pages.slice(0, 4).flat(), rows)
  assert.deepEqual(pages[4], pages[0])
  const result = draft(pages[0].map((row) => ({ ...row, host: '' })))
  const list = result.contents[0].message.generalPurposeCardCarousel.content
  assert.equal(list.length, 5)
  assert.equal(list[0].suggestions.length, 1)
  assert.equal(JSON.parse(result.suggestions[0].reply.postback.data).p, 'float')
})
test('preview input stays private and cannot inject executable HTML', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'card-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'sample.json')
  writeFileSync(path, JSON.stringify([{ ...rows[0], name: '</script>private-only' }]))
  const js = new Map(labAssets(path)).get('/card-lab.js')[1]
  assert.match(js, /private-only/)
  assert.doesNotMatch(js, /<\/script>|fetch\(|window\.open/)
  assert.doesNotMatch(renderInventory(false), /card-lab|private-only/)
  assert.match(renderInventory(true), /card-lab/)
  writeFileSync(path, JSON.stringify([{ ...rows[0], url: 'private' }]))
  assert.throws(() => labAssets(path))
})
