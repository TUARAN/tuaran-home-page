import { liveCopy } from './live-copy.mjs'
import { validCopy } from './card-copy.mjs'
const families = { creative: '创意互动', shows: '影视娱乐', benefits: '会员权益' }
const clean = (s) => s.normalize('NFKC').replace(/\s/g, '').toLowerCase()
function safeUrl(s) {
  try {
    const u = new URL(s)
    return u.protocol === 'https:' && !u.username && !u.password
  } catch {
    return false
  }
}
const good = (a, now) => a.mainAuditStatus === 0 && a.materialStatus === 1 && Number(a.until) > now + 60000
function picture(a, now) {
  return (
    a.materialType === 1 &&
    good(a, now) &&
    a.size > 0 &&
    a.tinySize > 0 &&
    [a.maapUrl, a.tinyMaapUrl, a.url, a.tinyUrl].every(safeUrl) &&
    Date.parse(String(a.tinyUntil).replace(' ', 'T') + '+08:00') > now + 60000
  )
}
// arrange() and compose() rebuild the plan. Pin only the style, never an expired URL.
const selections = new WeakMap()
function variant(row, group, now, event, random, general) {
  const key = general || row.key
  if (!group || group.question !== (general || row.question) || !Array.isArray(group.styles)) return
  const pool = new Map()
  const urls = new Set()
  for (const item of group.styles) {
    if (
      !Number.isInteger(item?.slot) ||
      item.slot < 1 ||
      item.slot > (general ? 10 : 5) ||
      pool.has(item.slot)
    )
      continue
    const asset = item.asset
    if (!asset || !picture(asset, now) || urls.has(asset.maapUrl)) continue
    urls.add(asset.maapUrl)
    pool.set(item.slot, asset)
  }
  if (!pool.size) return
  const chosen = selections.get(event) || new Map()
  let slot = chosen.get(row.key)
  if (!pool.has(slot)) {
    slot = [...pool.keys()][Math.floor(random() * pool.size)]
    if (event) {
      chosen.set(row.key, slot)
      selections.set(event, chosen)
    }
  }
  return { asset: pool.get(slot), match: general ? 'category' : 'exact', variant: key + '-' + slot }
}

export function selectCover(row, assets, question, now, groups, event, random = Math.random) {
  const picked = variant(row, groups?.[row.key], now, event, random)
  if (picked || row.key === 'P18') return picked
  if (groups?.UB || groups?.UA) {
    const key = row.kind === 'business' ? 'UB' : row.category === 'creative' ? 'UA' : null
    return key ? variant(row, groups[key], now, event, random, key) : undefined
  }
  const photos = assets.filter((a) => picture(a, now))
  const exact = photos.find((a) => a.name === row.name + '玩法封面')
  if (exact) return { asset: exact, match: 'exact' }
  // Only generic library art tagged by operators can be shared across products.
  const pool = photos.filter((a) => a.category === row.category && a.generic === true)
  const query = clean(question + ' ' + row.question)
  const hit = pool
    .flatMap((asset) =>
      (asset.keywords || [])
        .filter((k) => k.length >= 2 && query.includes(clean(k)))
        .map((k) => ({ asset, len: k.length })),
    )
    .sort((a, b) => b.len - a.len)[0]
  if (hit) return { asset: hit.asset, match: 'keyword' }
  const asset = photos.find((a) => a.name === families[row.category] + '通用封面')
  return asset && { asset, match: 'category' }
}
function open(row, assets, now) {
  if (!row.href) return
  const asset = assets.find(
    (a) =>
      a.materialType === 6 &&
      a.name === row.name + '体验入口' &&
      a.url === row.href &&
      good(a, now) &&
      safeUrl(a.shortUrl),
  )
  if (!asset) return
  const label =
    row.key === 'P18'
      ? '立即开通'
      : row.key === 'B28'
        ? '查订单'
        : /云包场/.test(row.name)
          ? '参与包场'
          : /跨年/.test(row.name)
            ? '看宣传片'
            : /周边/.test(row.name)
              ? '逛周边'
              : /会员日|芒盒/.test(row.name)
                ? '查看活动'
                : '去体验'
  return { type: 'action', label, url: asset.shortUrl, host: new URL(row.href).hostname }
}
const related = {
  B1: [2, 3, 10],
  B2: [3, 10, 11],
  B3: [4, 5, 7],
  B4: [5, 7, 6],
  B5: [4, 7, 10],
  B8: [9, 29],
  B9: [3, 8],
  B10: [11, 13, 22],
  B11: [13, 10],
  B17: [21, 10],
  B22: [11, 13, 10],
  B29: [8, 9],
  P13: [17, 21, 10],
  P14: [10, 11],
  P15: [21, 10],
  P17: [11, 10],
}
const labels = {
  2: '如何办理',
  3: '套餐资费',
  4: '流量版详情',
  5: '宽带版详情',
  6: '定向流量范围',
  7: '套餐外资费',
  8: '芒果包资费',
  9: '两者区别',
  10: '有哪些权益',
  11: '会员怎么领',
  13: '权益有效期',
  17: '芒盒怎么玩',
  21: '会员日时间',
  22: '怎么进专区',
  29: '芒果包办理',
}
const reply = (row) => ({
  type: 'reply',
  key: row.key,
  label: labels[row.key.slice(1)] || '查看说明',
  keyword: row.question,
})
export function plan({
  event,
  groups,
  random,
  names,
  question,
  rows,
  assets,
  copies,
  seen = [],
  now = Date.now(),
}) {
  if (!names?.length || names.length > 5 || new Set(names).size !== names.length) return
  const cards = []
  const byKey = new Map(rows.map((r) => [r.key, r]))
  for (const name of names) {
    const row = rows.find((x) => x.name === name)
    // Binding and the unverified seasonal campaign have no registered reply action.
    if (!row || ['B26', 'B27'].includes(row.key)) return
    const draft = copies[row.version],
      cover = selectCover(row, assets, question, now, groups, event, random)
    if (!validCopy(row, draft) || !cover) return
    const live = row.key !== 'P18' && names.length === 1 && liveCopy(event, row)
    const copy = live || draft
    const button = row.kind === 'play' || row.key === 'B28' ? open(row, assets, now) : reply(row)
    if (!button) return
    const work = name.endsWith('云包场') ? name.slice(0, -3) : ''
    const title = work && [...name].length <= 10 && !copy.title.includes(work) ? name : copy.title
    cards.push({
      ...(live ? { copyMode: 'live' } : {}),
      key: row.key,
      name,
      category: row.category,
      cover,
      title,
      body: copy.body,
      button,
    })
  }
  const used = new Set([...seen, ...cards.map((c) => c.key)])
  const floats = []
  const add = (b) => {
    if (
      !b ||
      floats.length === 3 ||
      used.has(b.key) ||
      floats.some((v) => v.label === b.label || (v.url && v.url === b.url))
    )
      return
    used.add(b.key)
    floats.push(b)
  }
  for (const c of cards) {
    for (const id of related[c.key] || []) {
      const row = byKey.get('B' + id)
      if (row && !clean(question).includes(clean(row.question))) add(reply(row))
    }
  }
  if (cards.every((c) => c.category === 'creative') && cards.length === 1) {
    const preferred = /照片|写真|滤镜|换装/.test(question) ? [3, 2, 5, 4] : [12, 11, 3, 2]
    for (const id of preferred) {
      const row = byKey.get('P' + id)
      const link = row && open(row, assets, now)
      if (link) add({ ...link, key: row.key, label: row.name })
    }
  }
  return { cards, floats }
}
function suggestion(b, p, t) {
  const data = JSON.stringify({ p, t, ...(b.keyword ? { k: b.keyword } : {}) })
  if (Buffer.byteLength(b.label) > 25 || Buffer.byteLength(data) > 256) throw Error('Invalid button')
  return {
    [b.type]: {
      displayText: b.label,
      postback: { data },
      ...(b.url ? { urlAction: { openUrl: { application: 'browser', url: b.url } } } : {}),
    },
  }
}
export function message(plan, t, h5 = false) {
  const content = plan.cards.map((c) => {
    const a = c.cover.asset
    return {
      title: c.title,
      description: c.body,
      media: {
        mediaUrl: h5 ? a.url : a.maapUrl,
        mediaContentType: a.contentType,
        mediaFileSize: Number(a.size),
        thumbnailUrl: h5 ? a.tinyUrl : a.tinyMaapUrl,
        thumbnailContentType: a.tinyContentType,
        thumbnailFileSize: Number(a.tinySize),
        height: 'MEDIUM_HEIGHT',
      },
      suggestions: [suggestion(c.button, 'card', t)],
    }
  })
  const message =
    content.length === 1
      ? { generalPurposeCard: { layout: { cardOrientation: 'VERTICAL' }, content: content[0] } }
      : { generalPurposeCardCarousel: { layout: { cardWidth: 'MEDIUM_WIDTH' }, content } }
  return {
    contents: [{ contentType: 3, message }],
    ...(plan.floats.length ? { suggestions: plan.floats.map((b) => suggestion(b, 'float', t)) } : {}),
  }
}
export function previewPlan(p) {
  const button = (b) =>
    b.type === 'reply' ? { label: b.label, keyword: b.keyword } : { label: b.label, host: b.host }
  return {
    items: p.cards.map((c) => ({
      name: c.name,
      ...(c.copyMode ? { copyMode: c.copyMode } : {}),
      title: c.title,
      body: c.body,
      category: c.category,
      match: c.cover.match,
      ...(c.cover.variant ? { variant: c.cover.variant } : {}),
      button: button(c.button),
    })),
    floats: p.floats.map(button),
  }
}
