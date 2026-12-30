import { readFileSync, existsSync } from 'node:fs'
import { current } from './corpus.mjs'
import { sources } from './card-copy.mjs'
import { message, plan, previewPlan } from './card-plan.mjs'
import { payload } from '../csp-natural1228.mjs'
import { offerSession } from './guard.mjs'
import { declinesCard } from './topic.mjs'
const load = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url)))
const db = current()
const rows = sources(db, load('approved.json'))
for (const row of rows) if (row.kind === 'play') row.href = db.play.find((x) => x.name === row.name)?.row[4]
const { matched, newRows } = load('extra.json')
const links = load('verified-links.json')
for (const row of rows) if (row.kind === 'business' && links[row.key]?.question === row.question)
  row.href = links[row.key].href
// Order tracking is a self-service page. Never ask for account verification in chat.
const order = rows.find((r) => r.key === 'B28' && r.name === '号卡订单查询')
if (order && order.href !== newRows.find((v) => v[0] === order.name)?.[4]) delete order.href
const optional = (f) => (existsSync(new URL(f, import.meta.url)) ? load(f) : {})
const copies = optional('card-drafts.json')
const groups = optional('cover-groups.json')
if (order && !copies[order.version])
  copies[order.version] = { title: '号卡订单查询', body: '请在中国移动官方页面核验后查看订单与配送进度。' }
function prepare(event, names) {
  try {
    const tags = optional('cover-tags.json')
    const assets = [...matched, ...load('../catalog/target.json')].map((a) => {
      const entry = Object.hasOwn(tags, a.name) && tags[a.name]
      return entry ? { ...a, category: entry.category, generic: true, keywords: entry.keywords } : a
    })
    return plan({
      event,
      groups,
      names,
      question: event.text || '',
      rows,
      copies,
      assets,
      seen: event.cardSeen,
    })
  } catch {
    return undefined
  }
}
export function available(name) {
  return !!prepare({}, [name])
}
export function arrange(event, result) {
  const session = offerSession()
  if (declinesCard(event.text) || event.postback?.result === 'detail' || session?.skipOffers)
    return { text: result.fallback || result.text }
  let names = result.cards
  if (!names?.length && /^business/.test(event.branch) && (!event.postback || (event.postback.source === 'menu' && event.postback.result === 'matched')) && event.businessKey) {
    const row = rows.find((x) => x.key === event.businessKey)
    if (row && available(row.name)) names = [row.name]
  }
  if (!names?.length) return result
  event.cardSeen = session?.shownActions || []
  const p = prepare(event, names)
  if (!p) return { text: result.fallback || result.text }
  if (session)
    session.shownActions = [
      ...new Set([...event.cardSeen, ...p.floats.map((x) => x.key), ...p.cards.map((x) => x.key)]),
    ].slice(-12)
  return { ...result, cards: names, cardPlan: previewPlan(p) }
}
export function compose(event, text, id, names) {
  const p = prepare(event, names)
  if (!p) return
  const mime = 'application/vnd.gsma.botmessage.v1.0+json'
  const body = message(p, id)
  return {
    ...payload(event, text, id),
    bodyTextContentType: mime,
    bodyText: body,
    iosBodyTextContentType: mime,
    iosBodyText: body,
    h5BodyText: message(p, id, true),
  }
}

import { catalog as offerCatalog } from './mango-offer.mjs'
export const offerRows = offerCatalog(rows.filter(row=>row.key!=='B35' && row.href),load('approved.json'))
