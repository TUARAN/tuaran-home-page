// Isolated verification only. Does not import the outbound sender.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { current } from './corpus.mjs'
import { sources } from './card-copy.mjs'
import { selectCover } from './card-plan.mjs'
import { available, arrange, compose } from './card-runtime.mjs'

const read = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url)))
const rows = sources(current(), read('approved.json'))
const groups = read('cover-groups.json')
const urls = new Set()
for (const [key, group] of Object.entries(groups)) {
  const general = ['UA', 'UB'].includes(key)
  const row = general
    ? { key: 'test', kind: key === 'UB' ? 'business' : 'play', category: 'creative' }
    : rows.find((r) => r.key === key)
  assert(row, key)
  assert.equal(group.question, general ? key : row.question)
  assert.equal(group.styles.length, general ? 10 : 5)
  for (const [i, { asset }] of group.styles.entries()) {
    assert(!urls.has(asset.maapUrl))
    urls.add(asset.maapUrl)
    const event = {}
    const cover = selectCover(row, [], '', Date.now(), groups, event, () => (i + 0.5) / group.styles.length)
    assert.equal(cover.variant, key + '-' + (i + 1))
    assert.equal(selectCover(row, [], '', Date.now(), groups, event).asset, asset)
  }
}
assert.equal(urls.size, 135)
const all = rows.filter((r) => available(r.name))
assert.equal(all.length, 48)
for (const row of all) {
  const event = { text: row.name, sender: 'tel:+8610000000000', contributionID: 'fixture' }
  const { cardPlan } = arrange(event, { text: 'fixture', cards: [row.name] })
  const [key, slot] = cardPlan.items[0].variant.split('-')
  assert.equal(key, groups[row.key] ? row.key : 'UB')
  const asset = groups[key].styles[slot - 1].asset
  const out = compose(event, 'fixture', 'fixture', [row.name])
  for (const prop of ['bodyText', 'iosBodyText', 'h5BodyText']) {
    const media = out[prop].contents[0].message.generalPurposeCard.content.media
    assert.equal(media.mediaUrl, prop === 'h5BodyText' ? asset.url : asset.maapUrl)
    assert.equal(media.thumbnailUrl, prop === 'h5BodyText' ? asset.tinyUrl : asset.tinyMaapUrl)
  }
}
console.log('verified', urls.size, 'covers', all.length, 'cards x 3')
