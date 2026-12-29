// Run inside the isolated preview directory only. No delivery, login or outbound API.
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign, randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import fs from 'node:fs'
import { router } from './next.mjs'
import { guard } from './guard.mjs'
import { current } from './corpus.mjs'
import { compose, available } from './assets.mjs'
import { decode } from './buttons.mjs'
const file = (n) => new URL(n, import.meta.url)
const db = current()
const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const source = fs
  .readFileSync(file('preview.mjs'), 'utf8')
  .replace(
    "readFileSync(new URL('../trial1408/public.pem',import.meta.url))",
    JSON.stringify(publicKey.export({ type: 'spki', format: 'pem' })),
  )
  .replace("'./preview.status'", "'./verify.status'")
fs.writeFileSync(file('verify-preview.mjs'), source)
const { preview } = await import('./verify-preview.mjs')
const ask = guard(
  router('fixture', 'fixture', async () => 'LIST:3,11,6'),
  'fixture',
)
const invoke = preview(ask)
async function test(text, position) {
  const bytes = Buffer.from(JSON.stringify({ text, position, id: randomUUID(), ts: Date.now() }))
  const req = Object.assign(Readable.from([bytes]), {
    method: 'POST',
    headers: { 'x-trial': sign(null, bytes, privateKey).toString('base64') },
  })
  let code, result
  await invoke(req, {
    writeHead(c) {
      code = c
    },
    end(s) {
      result = JSON.parse(s)
    },
  })
  assert.equal(code, 200, text)
  return result
}
const names = [
  ...db.play.map((x) => x.name),
  ...JSON.parse(fs.readFileSync(file('extra.json'))).newRows.map((x) => x[0]),
].filter(available)
assert.equal(names.length, 23)
const keys = new Set()
for (const name of names) {
  const payload = compose(
    { text: name, sender: 'tel:+8610000000000', contributionID: 'trial' },
    'test',
    'fixture',
    [name],
  )
  for (const channel of ['bodyText', 'iosBodyText', 'h5BodyText']) {
    const body = payload[channel]
    const c = body.contents[0].message.generalPurposeCard.content
    assert([...c.title].length <= 10 && [...c.description].length <= 30)
    assert((body.suggestions || []).length <= 3)
    for (const item of [...c.suggestions, ...(body.suggestions || [])]) {
      const type = Object.keys(item)[0],
        b = item[type],
        data = JSON.parse(b.postback.data)
      const event = decode({ button: { ...data, type, title: b.displayText } })
      assert.equal(event.postback.result, type === 'action' ? 'action' : 'matched')
      if (type === 'reply' && !keys.has(data.k)) {
        keys.add(data.k)
        const next = await test(data.k, data.p)
        assert.equal(next.route, 'business_static', data.k + ' ' + next.route)
        assert(!next.cards.length && next.text.length && next.text.length <= 300)
      }
    }
  }
}
console.log('verified', names.length, 'buttons', keys.size)
for (const [q, n] of [
  ['发我AI写真卡片', 1],
  ['芒果卡权益专区在哪、有哪些权益', 1],
  ['AI玩法', 3],
  ['共创画室怎么玩，只发文字', 0],
]) {
  const result = await test(q)
  console.log(
    q,
    result.route,
    result.cards.length,
    result.cardPlan?.items.map((x) => x.title).join('、'),
    result.cardPlan?.floats.length,
    result.ms,
  )
  assert.equal(result.cards.length, n)
  assert.equal(result.cardPlan?.items.length || 0, n)
}
