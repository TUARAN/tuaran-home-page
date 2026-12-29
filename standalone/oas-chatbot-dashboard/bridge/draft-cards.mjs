// Run only on the isolated OAS build, never in a conversation.
import fs from 'node:fs'
import { current } from './corpus.mjs'
import { call } from './voice-route.mjs'
import { sources, draft, validCopy } from './card-copy.mjs'
const load = (path) => JSON.parse(fs.readFileSync(new URL(path, import.meta.url)))
const rows = sources(current(), load('approved.json'))
const token = load('../../openclaw.json').gateway.auth.token
const dest = new URL('card-drafts.json', import.meta.url)
const cache = fs.existsSync(dest) ? load('card-drafts.json') : {}
await draft(
  rows,
  (prompt) => call(token, prompt, crypto.randomUUID(), 60000),
  cache,
  (data) => {
    fs.writeFileSync(dest, JSON.stringify(data), { mode: 0o600 })
    console.log('drafts', Object.keys(data).length)
  },
)
console.log(
  'missing',
  rows.filter((x) => !validCopy(x, cache[x.version])).map((x) => x.key),
)
