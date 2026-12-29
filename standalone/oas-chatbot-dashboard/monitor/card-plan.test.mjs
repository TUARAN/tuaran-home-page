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
const assets = [picture, link, { ...picture, name: faq.name + '玩法封面' }]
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
  assert.equal(p.floats.length, 3)
  assert.equal(plan({ ...setup, seen: ['B11', 'B10'] }).floats.length, 1)
  const body = message(p, 'demo')
  const [a, b] = body.contents[0].message.generalPurposeCardCarousel.content
  assert.equal(a.suggestions[0].action.urlAction.openUrl.url, link.shortUrl)
  assert.deepEqual(JSON.parse(b.suggestions[0].reply.postback.data), {
    p: 'card',
    t: 'demo',
    k: faq.question,
  })
  assert.equal(JSON.parse(body.suggestions[0].reply.postback.data).p, 'float')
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
    { ...p, floats: [...p.floats, ...p.floats] },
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
test('authenticated dashboard exposes the SVG paths and class thumbnails', () => {
  const files = new Map(bundle())
  const html = files.get('/details')[1]
  assert.match(html, /id="co-form"/)
  assert.match(html, /<svg class="card-flow"[^]*?是否需要卡片[^]*?悬浮按钮推荐[^]*?校验失败[^]*?纯文字回答/)
  assert.equal((html.match(/data-flow="/g) || []).length, 4)
  for (const category of ['shows', 'benefits', 'creative'])
    assert.match(JSON.parse(files.get('/card-images.json')[1])[category], /^data:image\/jpeg;base64,/)
})

test('category covers never activate unavailable callback keys', () => {
  const fallback = { ...picture, name: '会员权益通用封面' }
  const input = { ...setup, assets: [fallback], names: [faq.name] }
  assert.equal(plan(input).cards[0].cover.match, 'category')
  for (const key of ['B26', 'B27']) {
    assert.equal(plan({ ...input, rows: [{ ...faq, key }] }), undefined)
  }
})
