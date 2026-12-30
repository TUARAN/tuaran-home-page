import { readFileSync } from 'node:fs'
import { createHmac } from 'node:crypto'

// Membership only. The bridge supplies the verified, normalized sender after
// checking the carrier address. Never consult message text or postback data.
function canonicalSenders(entries) {
  if (!Array.isArray(entries)) throw new Error('Invalid number list')
  const senders = new Set()
  for (const entry of entries) {
    const match = typeof entry === 'string' && /^(?:\+?86)?(1[3-9]\d{9})$/.exec(entry.trim())
    if (!match) throw new Error('Invalid number list entry')
    senders.add('tel:+86' + match[1])
  }
  return senders
}

export function numberMatcher(entries) {
  const senders = canonicalSenders(entries)
  return Object.freeze({
    size: senders.size,
    matches: (sender) => senders.has(sender),
  })
}

const token = (key, sender) => createHmac('sha256', key).update(sender).digest('hex')

// Only the provisioner receives the approved document column. The runtime
// configuration contains membership tokens, never an address book.
export function provision(entries, key, expected) {
  const list = canonicalSenders(entries)
  if (!/^[a-f0-9]{64}$/.test(key) || !list.size || list.size !== expected || entries.length !== expected)
    throw new Error('Number list validation failed')
  return { key, expected, tokens: Array.from(list, (sender) => token(key, sender)) }
}

export function privateMatcher(
  config = JSON.parse(readFileSync(new URL('./numbers.json', import.meta.url), 'utf8')),
) {
  const { key, expected, tokens } = config
  if (
    !/^[a-f0-9]{64}$/.test(key) ||
    !Array.isArray(tokens) ||
    !tokens.every((x) => /^[a-f0-9]{64}$/.test(x)) ||
    !expected ||
    expected !== tokens.length ||
    new Set(tokens).size !== expected
  )
    throw new Error('Invalid membership configuration')
  const members = new Set(tokens)
  return Object.freeze({
    size: members.size,
    matches: (sender) =>
      typeof sender === 'string' &&
      /^tel:\+861[3-9]\d{9}$/.test(sender) &&
      members.has(token(key, sender)),
  })
}
