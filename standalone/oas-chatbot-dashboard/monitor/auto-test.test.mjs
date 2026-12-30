import test from 'node:test'
import assert from 'node:assert/strict'
import { cases, assess, runCases } from '../public/mango-auto-test.js'
import { bundle } from '../package-assets.mjs'

const samples = [
  ['business_static', '广东可通过中国移动APP申请芒果卡。'],
  ['net_search', '曾沛慈参加了芒果TV《示例节目》。来源：示例'],
  ['business_static', '从权益专区进入超级现场，选择开票十点半。'],
  ['play', '来看看跨年宣传片吧！', ['跨年演唱会']],
  ['net_weather', '广州 12月31日 多云，10～19℃。来源：中央气象台'],
  ['net_search', '黄轩参演《示例剧》。来源：示例'],
  ['net_search', '推荐芒果TV《示例剧》。来源：示例'],
  ['net_search', '推荐芒果TV《示例剧》。来源：示例'],
  ['net_search', '可以看芒果TV综艺《示例秀》。来源：示例'],
  ['play', '消息还没发出', ['个人通信智能体'], {
    items: [{variant: 'P18-1', button: {label: '立即开通', host: '5gvas01.cmicmaap.com'}}], floats: [],
  }],
].map(([route, text, cards = [], cardPlan]) => ({ route, text, cards, cardPlan, ms: 123 }))

test('private release suite follows audit and keeps six original prompts in order', () => {
  const assets = new Map(bundle())
  const page = assets.get('/details')[1]
  assert.match(page, /href="\/message-audit">消息审计 ↗<\/a>\s*<a href="#mango-auto-test">自动测试/)
  assert.match(page, /id="mango-auto-test"/)
  assert.match(page, /src="\/mango-auto-test.js"/)
  assert.equal(assets.get('/mango-auto-test.js')[0], 'text/javascript')
  assert.deepEqual(cases.map(c => c.question), [
    '广东号码怎么办理', '我喜欢曾沛慈，她最近在芒果有啥综艺', '超级现场怎么参与',
    '芒果tv跨年晚会', '跨年时候广州天气', '最近黄轩的剧是什么',
    '给我推荐最近的热播剧', '给我推荐芒果TV最近的热播剧', '最近有什么好看的综艺',
    '发消息给小王，提醒他开会',
  ])
})

test('checks distinguish evidence gaps, wrong routes, missing cards and irrelevant weather', () => {
  const check = (i, patch) => assess(cases[i], { ...samples[i], ...patch })[0]
  for (const i of cases.keys()) assert.equal(check(i, {}), 'pass')
  assert.equal(check(9, { cardPlan: undefined }), 'fail')
  assert.equal(check(9, { text: '已发送' }), 'fail')
  assert.equal(check(1, { route: 'ask' }), 'fail')
  assert.equal(check(1, { route: 'net_error' }), 'fail')
  assert.equal(check(1, { text: '曾沛慈《示例节目》' }), 'review')
  assert.equal(check(3, { cards: [] }), 'fail')
  assert.equal(check(3, { cards: ['AI写真'] }), 'fail')
  assert.equal(check(3, { text: '点击下方卡片查看跨年宣传片' }), 'fail')
  assert.equal(check(4, { text: '深圳 12月31日 20℃，来源：气象台' }), 'review')
  assert.equal(check(5, { route: 'net_unverified' }), 'review')
})

test('sequential preview only, keeps going after individual error without automatic retries', async () => {
  const seen = [], results = []
  let active = 0
  await runCases(cases, (_, row) => {
    if (row.status !== 'running') results.push(row.status)
  }, new AbortController().signal, async (url, options) => {
    seen.push([url, options.method, options.body, ++active])
    await Promise.resolve()
    active--
    if (seen.length === 2) return new Response(null, { status: 504 })
    return Response.json(samples[seen.length - 1])
  })
  assert.deepEqual(seen, cases.map(c => ['/api/mango-trial', 'POST', c.question, 1]))
  assert.deepEqual(results, cases.map((_, i) => i === 1 ? 'fail' : 'pass'))
})

test('stop, session expiry and throttling prevent remaining calls', async () => {
  for (const status of [401, 403, 429, 0]) {
    const controller = new AbortController()
    const updates = []
    let calls = 0
    await runCases(cases, (_, row) => updates.push(row.status), controller.signal, async () => {
      calls++
      if (status) return new Response(null, { status })
      controller.abort()
      return Response.json(samples[0])
    })
    assert.equal(calls, 1)
    assert.deepEqual(updates, status ? ['running', 'paused'] : ['running'])
  }
})

test('only a single matching screening benefit can accompany a cited drama answer', () => {
  const text = '黄轩主演《示例剧》。想追这部剧的话，可以看看云包场还有没有观影券。\n来源：示例'
  const card = '示例剧云包场'
  const check = (cards, answer = text, i = 5) => assess(cases[i], { ...samples[i], text: answer, cards })[0]
  assert.equal(check([card]), 'pass')
  assert.equal(check([], samples[5].text), 'pass')
  assert.equal(check([card, card]), 'fail')
  assert.equal(check(['别的剧云包场']), 'fail')
  assert.equal(check(['AI写真']), 'fail')
  assert.equal(check([card], samples[5].text), 'fail')
  assert.equal(check([card], text.replace('云包场', '下方卡片的云包场')), 'fail')
  assert.equal(check([card], text.replace('黄轩', '黄轩和《其他剧》')), 'fail')
  assert.equal(check([card], samples[4].text, 4), 'fail')
  assert.equal(check([card], samples[1].text, 1), 'fail')
})

test('automatic checks surface the processing stage instead of blaming delivery', () => {
  const run = (route, diagnostics) => assess(cases[5], { ...samples[5], route, diagnostics })
  assert.deepEqual(run('net_error', ['summary_blocked']), ['fail', '摘要阶段触发内容限制'])
  assert.deepEqual(run('net_unverified', ['evidence_conflict']), ['review', '来源说法不一致'])
  assert.equal(run('net_search', ['search_timeout', 'retry_search', 'recovered'])[0], 'pass')
  assert.equal(run('net_error', ['raw text'])[1], '联网查询失败')
})

test('show discovery rejects the short drama feed, unnecessary clarification and mismatched cards', () => {
  const check = (i, text, cards = [], route = 'net_search') => assess(cases[i], { text, cards, route })[0]
  const intro = '芒果 TV《示例剧》可以看看。云包场还有观影券吗？\n来源：示例'
  assert.equal(check(6, '红果短剧《示例剧》\n来源：示例'), 'fail')
  assert.equal(check(7, '刚才说的是哪一项', [], 'ask'), 'fail')
  assert.equal(check(6, intro, ['示例剧云包场']), 'pass')
  assert.equal(check(7, intro, ['其他剧云包场']), 'fail')
  assert.equal(check(8, intro, ['示例剧云包场']), 'fail')
  assert.equal(check(6, intro), 'fail')
  assert.equal(check(7, '推荐芒果TV《美顺与长生》\n来源：示例'), 'review')
})

import { requirements } from '../public/mango-auto-test.js'
test('对接需求仅在管理视图出现，14 个独立场景均可执行',async()=>{
 const assets=new Map(bundle())
 assert.match(assets.get('/details')[1],/id="mango-requirements"/)
 for(const [path,[mime,body]] of assets)if(mime==='text/html'&&path!=='/details')assert.doesNotMatch(body,/mango-requirements/)
 assert.equal(new Set(requirements.map(x=>x.id)).size,14)
 const sent=[]
 await runCases(requirements,()=>{},new AbortController().signal,async(url,options)=>{
  sent.push(options.headers?.['X-Trial-Scenario'])
  return {ok:true,json:async()=>({text:'示例',ms:1,cards:[],route:'ask'})}
 })
 assert.deepEqual(sent.filter(Boolean),['variety-follow'])
 const assessOne=(id,patch)=>assess(requirements.find(x=>x.id===id),{route:'business_static',text:'会员权益',cards:[],...patch})[0]
 assert.equal(assessOne('B08',{}),'pass')
 assert.equal(assessOne('B08',{cards:['权益']}),'fail')
 assert.equal(assessOne('B04',{cards:['会员'],text:'10 天',cardPlan:{items:[{variant:'B35-1',button:{keyword:'重复'}}],floats:[]}}),'fail')
})

test('文档同步与迭代开发只有一个目录入口，保留旧锚点和只读边界', () => {
  const assets = new Map(bundle())
  const menu = html => html.match(/id="mango-menu"[^>]*>([\s\S]*?)<\/nav>/)[1]
  const admin = assets.get('/details')[1]
  assert.match(menu(admin), /href="#mango-requirements">文档同步与迭代开发</)
  assert.doesNotMatch(menu(admin), /#mango-inventory|对接期望需求/)
  for (const id of ['mango-requirements', 'mango-inventory', 'req-cases', 'doc-checks', 'doc-approval', 'doc-requirements', 'req-results', 'doc-releases', 'mango-iterations']) {
    assert.equal(admin.split('id="' + id + '"').length, 2)
    assert.ok(admin.includes('href="#' + id + '"'))
  }
  assert.match(admin, /id="mango-requirements"(?:(?!<\/section>)[\s\S])*id="mango-iterations"/)
  const reader = assets.get('/reader-details')[1]
  assert.match(menu(reader), /href="#mango-inventory">语料与接口</)
  assert.match(admin, /id="doc-requirements"[\s\S]*id="doc-requirement-rows"[\s\S]*id="req-results">固定回归结果/)
  const docs = admin.slice(admin.indexOf('id="mango-requirements"'), admin.indexOf('id="mango-inventory"'))
  assert.match(docs, /href="#req-cases">查看用例与验证详情/)
  assert.doesNotMatch(docs, /id="req-(list|run|cases)"|req-scroll/)
  assert.match(admin, /id="mango-auto-test"[\s\S]*id="req-cases"[\s\S]*id="req-run"[\s\S]*id="auto-regression"/)
  assert.doesNotMatch(admin, /id="req-list"/)
  assert.match(admin, /id="doc-releases"[\s\S]*<table [^>]*aria-labelledby="doc-release-title"[\s\S]*id="doc-release-rows"/)
  const approvals = admin.match(/<table [^>]*aria-labelledby="doc-approval">([\s\S]*?)<\/table>/)[1]
  assert.deepEqual([...approvals.matchAll(/<th scope="col">([^<]+)</g)].map((m) => m[1]), [
    '来源与快照', '风险与状态', '影响范围', '建议与验收', '操作与结果',
  ])
  assert.match(approvals, /<tbody id="doc-decisions"><\/tbody>/)
  assert.doesNotMatch(reader, /doc-decisions|doc-approval|doc-requirement-rows|doc-release-rows|req-counts|req-run|req-results|mango-iterations|文档同步与迭代开发/)
})

test('自动测试只挂载一份固定用例，复用历史，批测仅执行 14 项并同步摘要', async t => {
  const { mount } = await import('../public/mango-auto-test.js')
  const element = () => ({
    children: [], append(...nodes) { this.children.push(...nodes) },
    replaceChildren(...nodes) { this.children = nodes }, setAttribute() {},
  })
  const nodes = new Map()
  function get(id) {
    if (!nodes.has(id)) nodes.set(id, element())
    return nodes.get(id)
  }
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(options.body)
    return { ok: false, status: 500 }
  })
  for (const [key, value] of Object.entries({
    document: { getElementById: get, createElement: element },
    localStorage: { getItem: () => JSON.stringify([{ time: '09:00', items: [['B01', 'pass'], ['apply', 'pass']] }]), setItem() {} },
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key])
  }
  mount({ querySelector: selector => get(selector.slice(1)) })
  assert.equal(get('auto-special').children.length, 10)
  assert.equal(get('auto-regression').children.length, 14)
  assert.match(get('req-counts').textContent, /待测试 13 · 通过 1/)
  await get('req-run').onclick()
  assert.deepEqual(calls, requirements.map(item => item.question))
  assert.match(get('auto-status').textContent, /14 \/ 14/)
  assert.match(get('req-counts').textContent, /失败 14/)
  await get('auto-start').onclick()
  assert.equal(calls.length, 14 + 24)
  assert.equal(get('auto-progress').max, 24)
})
