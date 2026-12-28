import { decisions, graph, flowOption } from './intent-flow.js'

const $ = (s) => document.querySelector(s)
const form = $('#filters')
const states = {
  queued: '排队中',
  processing: '处理中',
  accepted: '已受理',
  waiting: '等待投递',
  delivered: '终端已送达',
  web: '网页端收到',
  failed: '发送失败',
  rejected: '校验未通过',
  expired: '已过期',
  interrupted: '处理中断',
  unconfirmed: '受理待确认',
}
const routes = {
  business: '业务问答',
  play: '指定玩法',
  list: '玩法推荐',
  detail: '详情',
  help: '能力介绍',
  chat: '普通对话',
  general: '通识 · DeepSeek',
  business_model: '业务 · 知识库与 DeepSeek',
  chat_model: '闲聊 · DeepSeek',
  general_failed: '通识 · 模型未返回',
  current_unavailable: '实时查询 · 未联网',
  chat_local: '闲聊 · 快速回复',
  chat_failed: '闲聊 · 模型未返回',
  business_static: '业务 · 标准答案',
  model_retry: '意图未确定 · 请重试',
  private: '个人业务',
  ask: '澄清',
  unsupported: '超出资料',
  fallback: '降级',
  unknown: '未记录',
}
const kinds = { text: '文字', single: '单卡', carousel: '横滑卡片', unknown: '未记录' }
const errors = new Set(['failed', 'rejected', 'expired', 'interrupted'])
for (const [name, options] of Object.entries({ decision: decisions, state: states, route: routes, kind: kinds })) {
  for (const [value, label] of Object.entries(options))
    form.elements[name].add(new Option(label, value))
}
const time = (ms) => new Date(ms).toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' }).slice(5)
const duration = (ms) =>
  ms == null ? '—' : ms < 1000 ? Math.round(ms) + ' ms' : (ms / 1000).toFixed(2) + ' s'
function el(tag, text, cls = '') {
  const node = document.createElement(tag)
  node.textContent = text
  node.className = cls
  return node
}
let chart
function renderFlow(flow, total) {
  const wrap = $('#flow-wrap')
  const { data, links } = graph(flow, routes, states)
  $('#flow-summary').textContent = total ? '查看 ' + flow.length + ' 条路径 · 共 ' + total + ' 条消息' : '所选范围没有上行消息'
  $('#paths').replaceChildren(...flow.map((item) => {
    const button = el('button', [decisions[item.decision], routes[item.route], states[item.state]].join(' → ') + ' · ' + item.total + ' 条')
    button.onclick = () => {
      for (const field of ['decision', 'route', 'state']) form.elements[field].value = item[field]
      search()
    }
    return button
  }))
  wrap.hidden = !total || !window.echarts
  if (wrap.hidden) {
    if (total) $('#flow-summary').parentElement.open = true
    return
  }
  const height = Math.max(300, ...[1, 2, 3].map((d) => data.filter((x) => x.depth === d).length * 38 + 80))
  $('#flow').style.height = height + 'px'
  if (!chart) {
    chart = window.echarts.init($('#flow'), null, { renderer: 'svg' })
    chart.on('click', { dataType: 'node' }, ({ data }) => {
      if (data.field === 'entry') return
      form.elements[data.field].value = data.key
      search()
    })
    new ResizeObserver(() => { if (!wrap.hidden) chart.resize() }).observe(wrap)
  }
  chart.resize()
  chart.setOption(flowOption({ data, links }), true)
}
$('#clear-flow').onclick = () => {
  for (const field of ['decision', 'route', 'state']) form.elements[field].value = ''
  search()
}
function render({ summary: s, rows, next, groups = [], flow = [] }) {
  try {
    renderFlow(flow, s.total)
  } catch {
    $('#flow-wrap').hidden = true
    $('#flow-summary').parentElement.open = true
  }
  const stats = [
    ['上行消息', s.total],
    ['平台受理', s.accepted],
    ['5G 终端送达', s.delivered],
    ['异常', s.errors || 0],
    ['平均受理', duration(s.apiMean)],
    ['平均送达', duration(s.mean)],
  ]
  $('#stats').replaceChildren(
    ...stats.map(([label, n]) => {
      const box = el('div', '')
      box.append(el('span', label), el('b', n, label === '异常' && n ? 'bad' : ''))
      return box
    }),
  )
  const cards = groups.map((g) => {
    const item = el('button', '')
    item.type = 'button'
    item.append(
      el('b', routes[g.route] + ' · ' + g.total + ' 条'),
      el('span', '送达 ' + g.delivered + ' · 异常 ' + g.errors + ' · 平均分类 ' + duration(g.classify)),
    )
    item.onclick = () => {
      form.elements.route.value = g.route
      search()
    }
    return item
  })
  $('#groups').replaceChildren(...(cards.length ? cards : [el('span', '所选范围没有上行记录')]))
  const body = $('tbody')
  body.replaceChildren()
  for (const x of rows) {
    const row = el('tr', ''),
      more = el('tr', ''),
      cell = el('td', '', 'detail'),
      button = el('button', '展开')
    more.hidden = true
    cell.colSpan = 8
    const section = el(
      'section',
      '编号 ' +
        x.id +
        '　·　意图判断 ' + decisions[x.decision || 'unknown'] +
        '　·　回执渠道 ' +
        (x.channel === 'none' ? '—' : x.channel) +
        '　·　错误 ' +
        (x.error === 'none' ? '—' : x.error),
    )
    const details = el('div', '')
    for (const [label, ms] of [
      ['队列等待', x.queue],
      ['处理总计', x.process],
      ['其中意图判断', x.classify],
      ['平台请求', x.send],
      ['入队至回执', x.receipt],
    ]) {
      const metric = el('span', label)
      metric.append(el('b', duration(ms)))
      details.append(metric)
    }
    section.append(details)
    cell.append(section)
    more.append(cell)
    button.setAttribute('aria-expanded', 'false')
    button.onclick = () => {
      more.hidden = !more.hidden
      button.textContent = more.hidden ? '展开' : '收起'
      button.setAttribute('aria-expanded', String(!more.hidden))
    }
    const action = el('td', '')
    action.append(button)
    row.append(
      el('td', time(x.created)),
      el('td', x.id.slice(0, 10)),
      el('td', routes[x.route]),
      el('td', kinds[x.kind] + (x.count ? ' × ' + x.count : '')),
      el('td', states[x.state], errors.has(x.state) ? 'bad' : x.state === 'delivered' ? 'good' : ''),
      el('td', duration(x.accepted)),
      el('td', duration(x.delivered)),
      action,
    )
    body.append(row, more)
  }
  $('#empty').hidden = rows.length > 0
  $('#page').textContent = '第 ' + cursors.length + ' 页 · 本页 ' + rows.length + ' 条'
  $('#previous').disabled = cursors.length === 1
  $('#next').disabled = !next
  nextCursor = next
}
let cursors = [''],
  nextCursor = '',
  filter = '',
  request = 0
async function load(target = cursors, query = filter) {
  const seq = ++request
  const params = new URLSearchParams(query)
  if (target.at(-1)) params.set('before', target.at(-1))
  const notice = $('#notice')
  notice.className = ''
  notice.textContent = '正在更新…'
  try {
    const res = await fetch('/api/mango-audit?' + params, {
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    })
    if (res.status === 401) {
      location.replace('/details')
      return
    }
    if (!res.ok) throw Error()
    const data = await res.json()
    if (seq !== request) return
    filter = query
    cursors = target
    render(data)
    notice.textContent =
      '查询时间 ' +
      time(Date.now()) +
      ' · 最近一次入队 ' +
      (data.rows.length ? time(data.rows[0].created) : '—') +
      '（本页）'
  } catch {
    if (seq !== request) return
    notice.className = 'error'
    notice.textContent = '审计数据读取失败，结果未更新。请稍后刷新。'
  }
}
function search() {
  const params = new URLSearchParams(new FormData(form))
  params.set('id', params.get('id').trim().toLowerCase())
  load([''], params.toString())
}
form.onsubmit = (e) => {
  e.preventDefault()
  search()
}
form.onreset = () => setTimeout(search, 0)
$('#refresh').onclick = () => load()
$('#next').onclick = () => load([...cursors, nextCursor])
$('#previous').onclick = () => load(cursors.slice(0, -1))
setInterval(() => {
  if (
    !document.hidden &&
    $('#auto').checked &&
    cursors.length === 1 &&
    !$('tbody button[aria-expanded=true]')
  )
    load()
}, 30000)
search()
