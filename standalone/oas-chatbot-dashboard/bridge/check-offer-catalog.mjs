// Offline replay of the two exported Feishu tables. No model, platform or network access.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { sources } from './card-copy.mjs'
import { catalog, recommend } from './mango-offer.mjs'
const [playFile, businessFile, actionsFile] = process.argv.slice(2)
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
function table(file, header) {
  const data = read(file)
  assert.equal(data[0][0], header)
  assert.equal(data[0][1], header === '玩法名称' ? '触发关键词' : '关键词')
  const boundary = data.findIndex((r) => r[0] === '编号')
  const records = data.slice(1, boundary < 0 ? undefined : boundary)
  assert(records.length)
  return records.map((row, i) => {
    assert(row[0]?.trim() && row[1]?.trim())
    return { id: i + 1, name: row[0], keywords: row[1].split(/[,，]/), row }
  })
}
const db = { play: table(playFile, '玩法名称'), business: table(businessFile, '问题') }
const approved = read(actionsFile)
const candidates = catalog(sources(db, approved), approved)
assert.equal(new Set(candidates.map((r) => r.name)).size, candidates.length)
for (const { name, key } of candidates) {
  const input = {
    offer: { key, anchor: name, mode: 'card' },
    candidates,
    event: { branch: 'general', safety: { turn: 1 }, text: '想了解' + name },
    answer: '可以。',
    titles: [],
  }
  assert.deepEqual(recommend({ ...input, session: {}, available: () => true }).cards, [name])
  assert.deepEqual(recommend({ ...input, session: {}, available: () => false }), { text: input.answer })
}
console.log({
  plays: db.play.length,
  questions: db.business.length,
  registeredBusiness: candidates.filter((r) => r.kind === 'business').length,
  matched: candidates.length,
  assets: 'simulated',
})
