import test from 'node:test'
import assert from 'node:assert/strict'
import { draft, sources, validCopy } from '../bridge/card-copy.mjs'
import { message, plan, previewPlan, selectCover } from '../bridge/card-plan.mjs'
import { safePlan } from '../lib/card-preview.js'
import { simulate } from '../public/card-preview.js'
import { bundle } from '../package-assets.mjs'
import { validPostback } from '../lib/audit-postback.js'
import { trial } from '../lib/mango-trial.js'

const now = Date.parse('2026-12-29T08:00:00Z')
const active = { mainAuditStatus: 0, materialStatus: 1, until: now + 100000 }
const picture = {
  ...active,
  name: '影视娱乐通用封面',
  materialType: 1,
  tinyUntil: '2027-01-05 12:00:00',
  size: 22,
  tinySize: 10,
  url: 'https://example.org/img',
  tinyUrl: 'https://example.org/t',
  maapUrl: 'https://maap.example.org:9001/img',
  tinyMaapUrl: 'https://maap.example.org:9001/t',
  contentType: 'image/jpeg',
  tinyContentType: 'image/jpeg',
}
const work = {
  name: '春日云包场',
  key: 'P17',
  kind: 'play',
  source: '春日云包场，看看还有没有免费观影券',
  question: '春日云包场',
  version: 'one',
  href: 'https://example.org/work',
  category: 'shows',
}
const link = {
  ...active,
  name: work.name + '体验入口',
  materialType: 6,
  url: work.href,
  shortUrl: 'https://example.org/short',
}
const faq = {
  kind: 'business',
  name: '权益专区',
  key: 'B22',
  href:'https://example.org/faq',
  version: 'two',
  question: '芒果卡权益专区在哪',
  source: '会员权益专区',
  category: 'benefits',
}
const rows = [work, faq, ...[10, 11, 13].map((id) => ({ ...faq, key: 'B' + id, question: '会员权益' + id }))]
const copies = {
  one: { title: '一起看春日', body: '看看还有没有观影券' },
  two: { title: '权益专区', body: '去看看有哪些会员权益' },
}
const faqLink={...link,name:faq.name+'体验入口',url:faq.href,shortUrl:'https://example.org/f'}
const assets = [picture, link, faqLink, { ...picture, name: faq.name + '玩法封面' }]
const setup = { rows, assets, now, names: [work.name, faq.name], question: '想看春日和权益', copies }
test('material hash invalidates stale copy, no online generation for existing copy', async () => {
  const row = { id: 1, name: '春日', row: ['春日', '', '', '一起追剧'] }
  const [a] = sources({ play: [row], business: [] }, [])
  const cache = await draft([a], async () =>
    JSON.stringify([{ key: a.key, ...copies.one, url: 'https://bad.invalid' }]),
  )
  assert.deepEqual(cache[a.version], copies.one)
  await draft([a], () => assert.fail('unexpected model call'), cache)
  row.row[3] = '修改后的资料'
  assert.notEqual(sources({ play: [row], business: [] }, [])[0].version, a.version)
  for (const change of [
    { title: '字'.repeat(11) },
    { body: '字'.repeat(31) },
    { body: '领免费观影券' },
    { body: '先退订再来' },
    { body: '只需19元' },
    { body: 'https://bad.invalid' },
  ])
    assert.equal(validCopy(work, { ...copies.one, ...change }), false)
})
test('art precedence, expiry and missing or incorrect destination', () => {
  const tag = { ...picture, generic: true, category: 'shows', name: '通用影视', keywords: ['春日'] }
  const exact = { ...picture, name: work.name + '玩法封面' }
  assert.equal(selectCover(work, [picture, tag, exact], '春日', now).match, 'exact')
  assert.equal(selectCover(work, [picture, tag, { ...exact, until: now }], '春日', now).match, 'keyword')
  assert.equal(selectCover(work, [picture, { ...tag, category: 'creative' }], '春日', now).match, 'category')
  for (const bad of [
    { until: now },
    { tinySize: 0 },
    { mainAuditStatus: -1 },
    { materialStatus: 0 },
    { maapUrl: 'http://bad.invalid' },
  ])
    assert.equal(selectCover(work, [{ ...picture, ...bad }], '', now), undefined)
  for (const bad of [
    { url: faq.name },
    { until: now },
    { shortUrl: 'javascript:void(0)' },
    { mainAuditStatus: 1 },
  ])
    assert.equal(plan({ ...setup, assets: [picture, { ...link, ...bad }] }), undefined)
  assert.equal(plan({ ...setup, copies: {} }), undefined)
})
test('carousel has a single set of recommendations and controlled callback identifiers', () => {
  const p = plan(setup)
  assert.equal(p.floats.length, 0)
  assert.equal(plan({ ...setup, seen: ['B11', 'B10'] }).floats.length, 0)
  const body = message(p, 'demo')
  const [a, b] = body.contents[0].message.generalPurposeCardCarousel.content
  assert.equal(a.suggestions[0].action.urlAction.openUrl.url, link.shortUrl)
  assert.deepEqual(JSON.parse(b.suggestions[0].action.postback.data), {
    p: 'card',
    t: 'demo',

  })
  assert.equal(b.suggestions[0].action.urlAction.openUrl.url,faqLink.shortUrl)
  assert.doesNotMatch(JSON.stringify(body), /"reply"/)
  assert.equal(a.media.mediaUrl, picture.maapUrl)
  assert.equal(
    message(p, 'demo', true).contents[0].message.generalPurposeCardCarousel.content[0].media.mediaUrl,
    picture.url,
  )
  assert.equal(
    validPostback(
      { source: 'float', type: 'reply', key: 'B11', label: 'B11', result: 'matched' },
      'accepted',
    ),
    true,
  )
  assert.equal(plan({ ...setup, names: [work.name, work.name] }), undefined)
})
test('preview strips secrets and rejects malformed cards', () => {
  const p = previewPlan(plan(setup))
  assert.deepEqual(safePlan(p, setup.names), p)
  assert.doesNotMatch(JSON.stringify(p), /https:|materialId|sender/)
  for (const invalid of [
    { ...p, items: [] },
    { ...p, floats: Array(4).fill({label:'打开',host:'example.org'}) },
    { ...p, floats: [{ label: '打开', host: 'evil/x' }] },
  ])
    assert.throws(() => safePlan(invalid, setup.names))
})
test('signed button simulation can carry only text and source, never delivery options', async () => {
  const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify'])
  const key = await crypto.subtle.exportKey('jwk', pair.privateKey)
  const env = { MANGO_TRIAL: JSON.stringify({ host: 'oas-fixture.oas.139.com', key }) }
  const result = await simulate(faq.question, 'card', async (path, opts) => {
    assert.equal(path, '/api/mango-trial')
    const req = new Request('https://example.org' + path, opts)
    req.headers.set('content-length', String(Buffer.byteLength(opts.body)))
    return trial(req, env, {}, async (url, request) => {
      const body = JSON.parse(request.body)
      assert.deepEqual(Object.keys(body), ['ts', 'id', 'text', 'position'])
      assert.equal(body.position, 'card')
      assert.equal(body.text, faq.question)
      return Response.json({
        decision: 'rule',
        route: 'business_static',
        level: 'normal',
        calls: 0,
        web: 0,
        ms: 5,
        text: '权益说明',
        cards: [],
      })
    })
  })
  assert.deepEqual(result.cards, [])
})
test('authenticated dashboard exposes the SVG paths and uses only document covers', () => {
  const files = new Map(bundle())
  const html = files.get('/details')[1]
  assert.match(html, /id="co-form"/)
  assert.match(html, /<svg class="card-flow"[^]*?相关且有入口[^]*?可选直达按钮[^]*?校验失败[^]*?纯文字回答/)
  assert.equal((html.match(/data-flow="/g) || []).length, 4)
  for (const category of ['shows', 'benefits', 'creative'])
    assert.equal(JSON.parse(files.get('/card-images.json')[1])[category], undefined)
})

test('category covers never activate unavailable callback keys', () => {
  const fallback = { ...picture, name: '会员权益通用封面' }
  const input = { ...setup, assets: [fallback,faqLink], names: [faq.name] }
  assert.equal(plan(input).cards[0].cover.match, 'category')
  for (const key of ['B26', 'B27']) {
    assert.equal(plan({ ...input, rows: [{ ...faq, key }] }), undefined)
  }
})

import { withCopy } from '../bridge/live-copy.mjs'
const custom = { key: 'B22', title: '追剧看权益', body: '爱追剧？先看看会员权益专区吧' }
const single = { ...setup, names: [faq.name] }
test('one intent call personalizes a single card without changing route, buttons, images or shared copy', async () => {
  const event = { text: '我平时喜欢追剧，有什么会员权益' }
  let count = 0
  const result = await withCopy(event, '判断用户意图。原意图输入：{}', async (prompt) => {
    count++
    assert.match(prompt, /^判断用户意图。原意图.*同时写card.*输入：{}$/)
    return JSON.stringify({ route: 'B22', mode: 'new', card: custom })
  })
  assert.equal(count, 1)
  assert.deepEqual(JSON.parse(result), { route: 'B22', mode: 'new' })
  const before = plan(single)
  const after = plan({ ...single, event })
  assert.deepEqual(after, {
    ...before,
    cards: [{ ...before.cards[0], title: custom.title, body: custom.body, copyMode: 'live' }],
  })
  assert.deepEqual(plan({ ...single, event }), after)
  assert.equal(safePlan(previewPlan(after), single.names).items[0].copyMode, 'live')
  assert.deepEqual(plan({ ...single, event: { ...event } }), before)
  assert.deepEqual(plan({ ...setup, event }), plan(setup))
  assert.equal(JSON.stringify(event).includes(custom.title), false)
  for (const h5 of [false, true]) assert.ok(JSON.stringify(message(after, 't', h5)).includes(custom.body))
})
test('untrusted copy cannot change the route, invent offers, leak contact details or cross cards', async () => {
  for (const change of [
    { key: 'B11' },
    { title: '一'.repeat(11) },
    { body: '看看会员权益'.repeat(6) },
    { body: '看看宽带套餐' },
    { body: '看看免费会员权益' },
    { body: '看看会员权益，联系张三' },
    { body: '看看会员权益９元' },
    { body: '看看会员权益，保证中奖' },
    { body: [] },
    { body: '看看会员权益 https://evil.example' },
  ]) {
    const event = { text: '我喜欢追剧' }
    assert.equal(
      await withCopy(event, 'q', async () =>
        JSON.stringify({ route: 'B22', card: { ...custom, ...change } }),
      ),
      '{"route":"B22"}',
    )
    assert.deepEqual(plan({ ...single, event }), plan(single))
  }
})
test('ordinary queries and postbacks preserve the prompt and original model error handling', async () => {
  for (const event of [{ text: '芒果卡多少钱一个月' }, { text: '我喜欢追剧', postback: {} }]) {
    assert.equal(await withCopy(event, 'q', async (p) => p), 'q')
  }
  for (const raw of ['B22', '{', '{"route":"GENERAL","answer":"好"}'])
    assert.equal(await withCopy({ text: '我喜欢追剧' }, 'q', async () => raw), raw)
  await assert.rejects(
    withCopy({ text: '我喜欢追剧' }, 'q', async () => {
      throw Error('timeout')
    }),
    /timeout/,
  )
})

test('monthly price synonyms are scoped to B3 and explicit text-only requests skip drafting', async () => {
  const event = { text: '我是学生，想省钱，芒果卡哪款适合我' }
  const card = { key: 'B3', title: '按需求选套餐', body: '想省点月费？先对比流量版和宽带版看看' }
  const price = { ...faq, key: 'B3', question: '芒果卡多少钱一个月', source: '流量版和宽带版' }
  await withCopy(event, '判断用户意图。', async () => JSON.stringify({ route: 'B3', card }))
  assert.equal(plan({ ...single, event, rows: [price] }).cards[0].title, card.title)
  assert.equal(await withCopy({ text: '我喜欢追剧，只发文字' }, '原提示', async (p) => p), '原提示')
})

const groupFor = (row) => ({
  question: row.question,
  styles: Array.from({ length: 5 }, (_, i) => ({
    slot: i + 1,
    asset: {
      ...picture,
      maapUrl: picture.maapUrl + '/' + row.key + '/' + i,
      url: picture.url + '/' + row.key + '/' + i,
    },
  })),
})
test('five styles are reachable per row and pinned across planning, preview and delivery', () => {
  const groups = { P17: groupFor(work), B22: groupFor(faq) }
  for (let i = 0; i < 5; i++) {
    const event = {}
    const a = plan({ ...setup, groups, event, random: () => i / 5 + 0.01 })
    const b = plan({ ...setup, groups, event, random: () => assert.fail('redraw') })
    assert.deepEqual(a, b)
    const view = safePlan(previewPlan(a), setup.names)
    assert.deepEqual(
      view.items.map((c) => c.variant),
      ['P17-' + (i + 1), 'B22-' + (i + 1)],
    )
    assert.ok(!JSON.stringify(view).includes('https:'))
    for (const card of b.cards) {
      const asset = groups[card.key].styles[i].asset
      assert.ok(JSON.stringify(message(b, 'id')).includes(asset.maapUrl))
      assert.ok(JSON.stringify(message(b, 'id', true)).includes(asset.url))
    }
  }
})
test('only valid distinct styles for this item compete, expired selections and unrelated rows fall back', () => {
  const groups = { P17: groupFor(work) },
    event = {}
  const pick = () => selectCover(work, assets, '', now, groups, event, () => 0)
  const { styles } = groups.P17
  styles[0].asset.mainAuditStatus = -1
  styles[1].asset.materialStatus = 0
  styles[2].asset.tinyUntil = '2020-01-01 00:00:00'
  styles[4].asset.maapUrl = styles[3].asset.maapUrl
  assert.equal(pick().variant, 'P17-4')
  assert.equal(selectCover(work, assets, '', now, groups, {}, () => 0.99).variant, 'P17-4')
  styles[3].asset.until = now + 30000
  assert.equal(pick().variant, 'P17-5')
  styles[4].asset.tinySize = 0
  assert.equal(pick().match, 'category')
  groups.P17 = groupFor(faq)
  assert.equal(pick().match, 'category')
  assert.equal(selectCover(faq, assets, '', now, groups, event).variant, undefined)
})

test('document-only pools use all ten general styles and never reuse retired defaults', () => {
  const general = (key) => ({
    question: key,
    styles: Array.from({ length: 10 }, (_, i) => ({
      slot: i + 1,
      asset: { ...picture, maapUrl: picture.maapUrl + '/' + key + i },
    })),
  })
  const groups = { UA: general('UA'), UB: general('UB') }
  const selected = plan({ ...single, groups, event: {}, random: () => 0.99 })
  assert.equal(safePlan(previewPlan(selected), single.names).items[0].variant, 'UB-10')
  assert.equal(
    selectCover({ ...work, category: 'creative' }, assets, '', now, groups, {}, () => 0).variant,
    'UA-1',
  )
  assert.equal(selectCover(work, assets, '', now, groups, {}), undefined)
  groups.UB.styles = []
  assert.equal(plan({ ...single, groups }), undefined)
})

test('preview accepts only a bounded style identifier, never a remote image URL', () => {
  const view = previewPlan(plan(single))
  for (const key of ['B22-0','B22-6','UB-11','P1-1/../../other','https://example.org/photo']) {
    view.items[0].variant = key
    assert.equal(safePlan(view,single.names).items[0].variant,undefined)
  }
})

test('通用封面不能触发无链接、过期链接或错配入口的业务卡',()=>{
 for(const href of [null, '/', 'https://example.org/other'])assert.equal(plan({...single,rows:[{...faq,href}]}),undefined)
 for(const change of [{until:now},{mainAuditStatus:1},{shortUrl:'javascript:void(0)'}])
   assert.equal(plan({...single,assets:[picture,{...faqLink,...change}]}),undefined)
})
