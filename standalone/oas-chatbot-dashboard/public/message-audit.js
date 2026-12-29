import { renderCards } from './card-preview.js'
import { postbackText } from '../lib/audit-postback.js'
import { diagnosticText, loopText } from '../lib/answer-diagnostics.js'
import { decisions, graph, flowLayout, flowOption, matchesTrial } from './intent-flow.js'

const $ = (s) => document.querySelector(s)
function memoryText(s) {
  if (!s.memory) return s.history ? '已引用上文或复用线程' : '未引用上文'
  const { why, refs, us } = s.memory
  const reasons = {
    independent: '独立处理', missing: '未找到可用上文', recall: '回看之前的话题',
    repeat: '同题复用', follow: '接续追问', constraint: '补充或修改条件',
  }
  const turns = refs.map(n => '第 ' + (s.turn - n) + ' 轮').join('、')
  return reasons[why] + (turns ? ' · 选取' + turns : ' · 未选取上文') + ' · 本地筛选 ' + us + ' 微秒'
}

const form = $('#filters')
const states = {
  silent: '仅记录',
  queued: '排队中',
  processing: '处理中',
  accepted: '已受理',
  waiting: '等待投递',
  delivered: '终端已送达',
  web: '网页端已送达',
  web_read: '网页端已读',
  read: '终端已读',
  mixed: '跨渠道已送达',
  mixed_read: '跨渠道已读',
  failed: '发送失败',
  rejected: '校验未通过',
  expired: '已过期',
  interrupted: '处理中断',
  unconfirmed: '受理待确认',
}
const routes = {
  postback: '按钮事件',
  safety: '安全处置',
  reset: '重置会话',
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
  net_weather: '联网 · 中央气象台',
  net_fx: '联网 · 汇率参考',
  net_search: '联网 · 网页检索',
  net_unverified: '联网 · 未找到可靠结果',
  net_error: '联网 · 服务不可用',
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
const kinds = { none: '未下发', text: '文字', single: '单卡', carousel: '横滑卡片', unknown: '未记录' }
const success = new Set(['delivered', 'web', 'web_read', 'read', 'mixed', 'mixed_read'])
const laneLabels = { none: '无回执', failed: '未送达', pending: '待确认', delivered: '已送达', read: '已读' }
const errors = new Set(['failed', 'rejected', 'expired', 'interrupted'])
for (const [name, options] of Object.entries({
  decision: decisions,
  state: states,
  route: routes,
  kind: kinds,
})) {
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
const levels = { normal: '正常', review: '可疑', high: '高风险' }
const reasons = {
  none: '未命中风险规则',
  prompt: '提示词干预',
  access: '越权请求',
  privacy: '个人信息',
  output: '敏感输出',
  claim: '资费待核实',
}
const actions = { allow: '放行', deny: '拒绝', safe: '安全回复', reset: '重置会话' }
function safetyCells(x, section) {
  const s = x.safety
  if (!s) return [el('td', '未记录'), el('td', '—')]
  const loop = loopText(s.loop, s.calls)
  if (loop) section.append(el('p', loop))
  const risk = el('td', levels[s.level] + ' · ' + actions[s.action], 'risk-' + s.level)
  if (s.risk !== 'none') risk.append(el('small', reasons[s.risk]))
  const thread = el('td', '')
  const follow = el('button', s.sid.slice(0, 8) + ' · 第 ' + s.turn + ' 轮')
  follow.title = '仅看此会话'
  follow.onclick = () => track(x.user ? [x.user.actor] : [], s.sid)
  thread.append(follow)
  if (loop) thread.append(el('small', '循环 ' + s.loop.turns + ' 轮 · 工具 ' + s.loop.tools.length + ' 次'))
  section.append(
    el('p', '安全检查　' + reasons[s.risk] + ' · ' + actions[s.action]),
    el(
      'p',
      '会话　' +
        s.sid +
        ' · 第 ' +
        s.turn +
        ' 轮 · ' +
        memoryText(s) +
        ' · ' +
        (s.expires ? '该轮后预计到期 ' + time(s.expires) : '会话已结束'),
    ),
    el(
      'p',
      '模型请求　' +
        s.calls +
        ' 次　·　联网请求　' +
        s.web +
        ' 次　·　Token　' +
        (s.tokens ?? '用量不完整'),
    ),
    el('small', '请求次数含重试，命中缓存不增加联网次数。Token 仅汇总网关实际返回的总量。'),
  )
  return [risk, thread]
}
$('#exit-session').onclick = () => {
  form.elements.sid.value = ''
  search()
}
let chart
let zoom = 100
let layout
const viewport = $('#flow-view')
const zoomControls = $('#flow-zoom')
function sizeFlow() {
  const wrap = $('#flow-wrap')
  if (wrap.hidden || !historyGraph || !viewport.clientWidth) return
  layout = flowLayout(historyGraph.data, viewport.clientWidth, window.innerHeight, zoom)
  viewport.style.height = layout.frame + 'px'
  wrap.style.width = layout.width + 'px'
  $('#flow').style.height = layout.height + 'px'
  if (chart) chart.resize()
}
function changeZoom(value, reset = false) {
  const centerX = (viewport.scrollLeft + viewport.clientWidth / 2) / viewport.scrollWidth
  const centerY = (viewport.scrollTop + viewport.clientHeight / 2) / viewport.scrollHeight
  zoom = Math.max(60, Math.min(180, value))
  $('#zoom-value').value = zoom + '%'
  $('#zoom-out').disabled = zoom === 60
  $('#zoom-in').disabled = zoom === 180
  sizeFlow()
  paintFlow()
  viewport.scrollLeft = reset ? 0 : centerX * viewport.scrollWidth - viewport.clientWidth / 2
  viewport.scrollTop = reset ? 0 : centerY * viewport.scrollHeight - viewport.clientHeight / 2
}
$('#zoom-out').onclick = () => changeZoom(zoom - 20)
$('#zoom-in').onclick = () => changeZoom(zoom + 20)
$('#zoom-fit').onclick = () => changeZoom(100, true)
let historyGraph
let trialPath
let highlight = true
const toggleTrace = $('#toggle-trace')
const traceNote = $('#trace-note')
function paintFlow(focusBranch = false) {
  const visible = chart && historyGraph && !$('#flow-wrap').hidden
  const match = visible && matchesTrial(historyGraph.links, trialPath)
  toggleTrace.hidden = !match
  toggleTrace.setAttribute('aria-pressed', String(Boolean(match && highlight)))
  toggleTrace.textContent = highlight ? '显示全部路径' : '高亮测试路径'
  traceNote.hidden = !trialPath
  traceNote.textContent = !trialPath ? '' : !visible ? '当前没有可对照的历史图，测试结果单独展示。'
    : !match ? '当前筛选范围内没有相同路径，历史统计保持不变。'
    : highlight ? '已高亮相同的历史路径。测试止于处理分支，不产生投递回执。'
    : '正在展示全部历史路径。'
  if (!visible) return
  try {
    chart.setOption(flowOption(historyGraph, highlight ? trialPath : null, layout), true)
    if (focusBranch) {
      const scroll = $('#flow-wrap').parentElement
      if (match && highlight) {
        const title = routes[trialPath.route]
        const label = [...scroll.querySelectorAll('svg text')].find(node =>
          node.textContent.trim().replace(/\s+\d+$/, '') === title)
        if (label) scroll.scrollTop += label.getBoundingClientRect().top -
          scroll.getBoundingClientRect().top - scroll.clientHeight / 2
      } else scroll.scrollTop = 0
      // The third of four Sankey columns is the last stage reached by a trial.
      scroll.scrollLeft = match && highlight ? Math.max(0, chart.getWidth() * 2 / 3 - scroll.clientWidth / 2) : 0
    }
  } catch {
    zoomControls.hidden = viewport.hidden = $('#flow-wrap').hidden = true
    $('#flow-summary').parentElement.open = true
    toggleTrace.hidden = true
    traceNote.textContent = '图表未加载，可展开历史路径列表。'
  }
}
toggleTrace.onclick = () => {
  highlight = !highlight
  paintFlow(true)
}
function setTrialPath(result) {
  trialPath = result && { decision: result.decision, route: result.route }
  highlight = true
  paintFlow(true)
}
function renderFlow(flow, total) {
  const wrap = $('#flow-wrap')
  historyGraph = graph(flow, routes, states)
  $('#flow-summary').textContent = total
    ? '查看 ' + flow.length + ' 条路径 · 共 ' + total + ' 条消息'
    : '所选范围没有上行消息'
  $('#paths').replaceChildren(
    ...flow.map((item) => {
      const button = el(
        'button',
        [decisions[item.decision], routes[item.route], states[item.state]].join(' → ') +
          ' · ' +
          item.total +
          ' 条',
      )
      button.onclick = () => {
        for (const field of ['decision', 'route', 'state']) form.elements[field].value = item[field]
        search()
      }
      return button
    }),
  )
  zoomControls.hidden = viewport.hidden = wrap.hidden = !total || !window.echarts
  if (wrap.hidden) {
    paintFlow()
    if (total) $('#flow-summary').parentElement.open = true
    return
  }
  sizeFlow()
  if (!chart) {
    chart = window.echarts.init($('#flow'), null, { renderer: 'svg' })
    chart.on('click', { dataType: 'node' }, ({ data }) => {
      if (data.field === 'entry') return
      form.elements[data.field].value = data.key
      search()
    })
    new ResizeObserver(sizeFlow).observe(viewport)
    window.addEventListener('resize', sizeFlow)
  }
  paintFlow()
}
$('#clear-flow').onclick = () => {
  for (const field of ['decision', 'route', 'state']) form.elements[field].value = ''
  search()
}
const fields = form.elements
const beijingDate = ms => new Date(ms + 8 * 3600000).toISOString().slice(0, 10)
function syncDates() {
  const custom = fields.hours.value === 'custom'
  const today = beijingDate(Date.now())
  for (const input of [fields.from, fields.to]) {
    input.disabled = input.parentElement.hidden = !custom
    input.min = beijingDate(Date.now() - 30 * 86400000)
    input.max = today
    if (!input.value) input.value = today
  }
  fields.to.min = fields.from.value
}
function showDay(date) {
  fields.hours.value = 'custom'
  fields.from.value = fields.to.value = date
  fields.view.value = 'messages'
  syncDates()
  form.requestSubmit()
}
function renderBreakdown(view, breakdown, s) {
  const people = view === 'users'
  const details = view === 'messages'
  const labels = { messages: '上行记录', users: '用户上行统计', days: '每日上行统计' }
  for (const btn of $('#views').children)
    btn.setAttribute('aria-pressed', String(btn.dataset.view === view))
  const applied = new URLSearchParams(filter)
  const range = applied.get('hours')
  const period = range === 'custom'
    ? [applied.get('from'), applied.get('to')].filter((day,i,a)=>!i || day !== a[0]).join(' 至 ')
    : [...fields.hours.options].find(o=>o.value === range)?.textContent
  $('#scope-count').textContent = period + ' · 上行 ' + s.total + ' 条 · 已处理 ' + s.processed + ' 条 · 仅记录 ' + s.silent + ' 条 · ' + s.users + ' 位用户'
  $('#records-title').textContent = labels[view]
  $('#records-note').textContent = details ? '北京时间 · 展开查看耗时和用量，点击会话编号筛选'
    : people ? '按上行条数降序 · 点击用户查看明细，未记录身份的消息不计入人数'
      : '北京时间 · 只列有上行的日期，点击查看当日明细'
  $('#breakdown').hidden = details
  $('#detail-list').hidden = !details
  $('#axis').textContent = people ? '上行用户' : '日期'
  $('#unique').hidden = people
  $('#aggregate').replaceChildren(...breakdown.map(item => {
    const tr = el('tr','')
    const first = el('td','')
    if (people && !item.actor) first.textContent = '用户未记录'
    else {
      const button = el('button', people
        ? (item.mask ? item.mask + ' · ' : '') + '用户 ' + item.actor.slice(0,10)
        : item.date)
      button.onclick = () => people ? track([item.actor]) : showDay(item.date)
      first.append(button)
    }
    tr.append(first)
    if (!people) tr.append(el('td',item.users))
    for (const key of ['total','processed','silent','accepted','delivered','errors']) tr.append(el('td',item[key]))
    tr.append(el('td',time(item.latest)))
    return tr
  }))
}
function qualitySummary(q = {}) {
  $('#latency').textContent = [
    '最终受理 P95 ' + duration(q.p95) + '（' + (q.samples || 0) + '）',
    '平均模型调用 ' + (q.measured ? q.avgCalls.toFixed(2) + ' 次' : '—') + '（' + (q.measured || 0) + '）',
    q.loops ? '循环未完成或证据不足 ' + q.unresolved + ' / ' + q.loops : '暂无原生循环记录',
  ].join('　·　')
  const rate = (n,v) => n ? (100*v).toFixed(1) + '%（' + n + '）' : '未复核'
  $('#ratings').textContent = ['首次有效回答率 ' + rate(q.firstN,q.effective),
    '追问承接成功率 ' + rate(q.followN,q.followup), '不必要澄清率 ' + rate(q.clarifyN,q.avoidable),
    '无效循环率 ' + rate(q.wastedN,q.wasted)].join('　·　')
}
function reviewPanel(x) {
  const box=el('details','')
  box.append(el('summary','人工复核 · 团队共享'), el('p','结合真机对话判断。首问、追问分别标注，只对发生澄清或循环的消息评价相应项目。无法判断的项目留空。'))
  const fields=['首问已解决','追问承接正确','澄清多余','循环无效'].map((name,i)=>{
    const label=el('label',name+' ')
    const select=el('select','')
    select.append(new Option('未评 / 不适用',''),new Option('是','1'),new Option('否','0'))
    select.value=String(x.labels?.[i]??'')
    label.append(select)
    box.append(label)
    return select
  })
  const save=el('button','保存复核')
  save.type='button'
  save.onclick=async()=>{
    save.disabled=true
    try{
      const res=await fetch('/api/mango-review',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id:x.id,labels:fields.map(f=>f.value===''?null:Number(f.value))})})
      if(!res.ok)throw Error()
      await load()
    }catch{save.textContent='保存失败，重试';save.disabled=false}
  }
  box.append(save)
  return box
}
function render({ quality, summary: s, rows, next, groups = [], flow = [], quota, view = 'messages', breakdown = [] }) {
  renderBreakdown(view, breakdown, s)
  const alert = $('#model-quota')
  alert.hidden = !quota
  if (quota) {
    const status = quota.restored ? '模型调用已恢复 · ' + time(quota.restored) : '模型额度已耗尽 · 尚未检测到恢复，请联系开发人员'
    alert.classList.toggle('restored', Boolean(quota.restored))
    alert.textContent = status + '　｜　近 30 天全站最近一次额度事件 · 首次记录 ' +
      time(quota.first) + ' · 影响 ' + quota.affected + ' 条消息（含本地降级）'
  }
  try {
    renderFlow(flow, s.total)
  } catch {
    zoomControls.hidden = viewport.hidden = $('#flow-wrap').hidden = true
    $('#flow-summary').parentElement.open = true
  }
  qualitySummary(quality)
  $('#coverage').textContent = s.assessed
    ? '已检查 ' +
      s.assessed +
      ' / ' +
      s.total +
      ' 条　·　可疑 ' +
      s.review +
      '　·　高风险 ' +
      s.high +
      '　·　已处置 ' +
      s.protected +
      '　·　会话 ' +
      s.sessions
    : s.total
      ? '所选消息暂无 P0 采集记录'
      : '所选范围没有消息'
  $('#safety-stage').textContent = s.assessed
    ? '规则和会话隔离已通过模拟测试。所选范围已收到带 P0 字段的记录，未记录的消息不计入风险统计。'
    : '规则和会话隔离已通过模拟测试。所选范围暂无采集证据，无法确认实际处置。'
  const session = new URLSearchParams(filter).get('sid')
  $('#exit-session').hidden = !session
  $('#exit-session').textContent = session ? '会话 ' + session.slice(0, 8) + ' × 取消会话筛选' : ''
  const stats = [
    ['上行消息', s.total],
    ['平台受理', s.accepted],
    ['完整送达（含已读）', s.delivered],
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
  const applied = new URLSearchParams(filter)
  const active = $('#active-path')
  active.replaceChildren()
  for (const [field, labels] of Object.entries({ decision: decisions, route: routes, state: states })) {
    const value = applied.get(field)
    if (!value) continue
    const remove = el('button', labels[value] + ' ×')
    remove.type = 'button'
    remove.setAttribute('aria-label', '取消筛选 ' + labels[value])
    remove.onclick = () => {
      const query = new URLSearchParams(filter)
      query.delete(field)
      form.elements[field].value = ''
      load([''], query.toString())
    }
    active.append(remove)
  }
  active.hidden = !active.childElementCount
  $('#clear-flow').hidden = active.hidden
  $('#branch-count').textContent = groups.length + ' 个分支 · ' + s.total + ' 条上行'
  const items = groups.map((g) => {
    const tr = el('tr', '')
    tr.append(
      el('th', routes[g.route]),
      el('td', g.total),
      el('td', g.delivered),
      el('td', g.errors, g.errors ? 'bad' : ''),
      el('td', duration(g.classify)),
    )
    return tr
  })
  $('#groups').replaceChildren(...items)
  $('#branch-breakdown').hidden = !items.length
  const body = $('#messages')
  body.replaceChildren()
  for (const x of rows) {
    const row = el('tr', ''),
      more = el('tr', ''),
      cell = el('td', '', 'detail'),
      button = el('button', '展开')
    more.hidden = true
    cell.colSpan = 11
    const section = el(
      'section',
      '编号 ' +
        x.id +
        '　·　意图判断 ' +
        decisions[x.decision || 'unknown'] +
        '　·　回执渠道 ' +
        (x.channel === 'none' ? '—' : x.channel === 'mixed' ? '跨渠道' : x.channel) +
        '　·　投递错误 ' +
        (x.error === 'none' ? '—' : x.error),
    )
    if(x.accepted!=null && x.state!=='silent')section.append(reviewPanel(x))
    x.channels?.forEach(({ mobile, web }, i) => {
      const name = x.parts ? (i ? '卡片' : '引导文字') : '回复'
      section.append(el('p', name + ' · 5G 终端' + laneLabels[mobile] + ' · 网页端' + laneLabels[web]))
    })
    if (x.progress) {
      const p = x.progress
      section.append(el('p', '等待提示 · ' + (p.state === 'sending' ? '请求中' : states[p.state]) +
        ' · 发起 ' + duration(p.started) + ' · 受理 ' + duration(p.accepted) + ' · 送达 ' + duration(p.delivered)))
      section.append(el('p', '最终答复 · 受理 ' + duration(x.accepted) + ' · 送达 ' + duration(x.delivered)))
    }
    const diagnostics = diagnosticText(x.diagnostics)
    if (diagnostics) section.append(el('p', '回答处理 · ' + diagnostics))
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
    if (x.parts) {
      for (const [index, part] of x.parts.entries()) {
        const status = part.state === 'skipped' ? '未发送' : states[part.state]
        section.append(
          el(
            'p',
            (index ? '② 卡片' : '① 引导文字') +
              ' · ' +
              status +
              '　受理 ' +
              duration(part.accepted) +
              '　回执 ' +
              duration(part.receipt) +
              '　送达 ' +
              duration(part.delivered),
            errors.has(part.state) ? 'bad' : '',
          ),
        )
      }
    }
    const user = x.user
    const sender = el('td', user ? '' : '未记录')
    if (user) {
      const follow = el('button', '用户 ' + user.actor.slice(0, 10))
      follow.onclick = () => track([user.actor])
      sender.append(follow, el('small', user.mask || '号码未记录'))
    }
    for (const [label, value] of [
      ['上行主题', user?.incoming],
      ['回复主题', user?.outgoing],
    ]) {
      section.append(el('p', label + '　' + (value || '未记录')))
    }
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
    const arrived = el('td', time(x.created))
    if (actors.length && user) {
      arrived.append(
        el('small', '上行 · ' + (user.incoming || '未记录')),
        el('small', '回复 · ' + (user.outgoing || '未记录')),
      )
    }
    const routeCell = el('td', routes[x.route])
    if (x.postback) {
      const { source, detail } = postbackText(x.postback)
      routeCell.append(el('small', source))
      section.append(el('p', source + ' · ' + detail))
    }
    if (diagnostics) routeCell.append(el('small', diagnostics))
    row.append(
      arrived,
      sender,
      ...safetyCells(x, section),
      el('td', x.id.slice(0, 10)),
      routeCell,
      el(
        'td',
        x.parts
          ? x.parts[1].state === 'skipped'
            ? '引导未确认 · 卡片未发'
            : x.parts[1].state === 'processing'
              ? '文字 · 等待卡片'
              : '文字 + ' + (x.kind === 'carousel' ? '横滑卡片 × ' + x.count : '单卡')
          : kinds[x.kind] + (x.count ? ' × ' + x.count : ''),
      ),
      el('td', states[x.state], errors.has(x.state) ? 'bad' : success.has(x.state) ? 'good' : ''),
      el('td', duration(x.accepted)),
      el('td', duration(x.delivered)),
      action,
    )
    body.append(row, more)
  }
  const size = view === 'messages' ? rows.length : breakdown.length
  $('#empty').hidden = size > 0
  $('#page').textContent = '第 ' + cursors.length + ' 页 · 本页 ' + size + (view === 'messages' ? ' 条' : ' 组')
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
      location.reload()
      return
    }
    if (!res.ok) throw Error()
    const data = await res.json()
    if (seq !== request) return
    const active = params.getAll('actor')
    $('#scope').textContent = active.length
      ? '当前用户 ' + active.map((id) => id.slice(0, 10)).join('、')
      : '全部用户'
    $('#all-users').hidden = !active.length
    filter = query
    cursors = target
    render(data)
    notice.textContent = '查询时间 ' + time(Date.now()) + ' · 北京时间 · 汇总包含所选范围内全部分页'
  } catch {
    if (seq !== request) return
    actors = new URLSearchParams(filter).getAll('actor')
    const applied = new URLSearchParams(filter)
    for (const select of form.querySelectorAll('select'))
      select.value = applied.get(select.name) || select.options[0].value
    for (const key of ['sid','from','to','id','view'])
      fields[key].value = applied.get(key) || (key === 'view' ? 'messages' : '')
    syncDates()
    notice.className = 'error'
    notice.textContent = '审计数据读取失败，结果未更新。请稍后刷新。'
  }
}
let actors = []
let lookupSeq = 0
function track(ids, sid = '') {
  lookupSeq++
  actors = ids
  fields.view.value = 'messages'
  form.elements.sid.value = sid
  $('#phone').value = ''
  form.requestSubmit()
}
$('#all-users').onclick = () => track([])
$('#lookup').onsubmit = async (e) => {
  e.preventDefault()
  const seq = ++lookupSeq
  const field = $('#phone')
  const body = field.value
  field.value = ''
  const status = $('#lookup-result')
  status.textContent = '正在查找…'
  try {
    const res = await fetch('/api/mango-user', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    })
    if (seq !== lookupSeq) return
    if (res.status === 401) return location.reload()
    if (res.status === 429) {
      status.textContent = '查询频繁，请稍后再试。'
      return
    }
    if (!res.ok) throw Error()
    const { actors: ids } = await res.json()
    if (seq !== lookupSeq) return
    if (!ids.length) {
      status.textContent = '近 30 天无可匹配的上行号码，早期记录可能仅有用户编号。下方筛选未变。'
      return
    }
    track(ids)
  } catch {
    if (seq === lookupSeq) status.textContent = '查号暂不可用，下方筛选未变。'
  }
}
function search() {
  syncDates()
  if (!form.reportValidity()) return
  lookupSeq++
  $('#lookup-result').textContent = ''

  const params = new URLSearchParams(new FormData(form))
  for (const id of actors) params.append('actor', id)
  if (/^1[3-9]\d{9}$/.test(params.get('id').trim())) {
    $('#notice').textContent = '请在用户会话中输入手机号。'
    form.elements.id.value = ''
    return
  }
  params.set('id', params.get('id').trim().toLowerCase())
  load([''], params.toString())
}
form.onchange = (event) => {
  syncDates()
  if (event.target.matches('select,input[type=date]') && form.checkValidity()) form.requestSubmit()
}
form.onsubmit = (e) => {
  e.preventDefault()
  search()
}
for (const button of $('#views').children) button.onclick = () => {
  if (!form.reportValidity()) return
  fields.view.value = button.dataset.view
  search()
}
form.onreset = () => {
  fields.view.value = 'messages'
  $('#phone').value = ''
  lookupSeq++
  form.elements.sid.value = ''
  actors = []
  setTimeout(search, 0)
}
$('#refresh').onclick = () => load()
$('#next').onclick = () => load([...cursors, nextCursor])
$('#previous').onclick = () => load(cursors.slice(0, -1))
setInterval(() => {
  if (
    !document.hidden && !form.contains(document.activeElement) && form.checkValidity() &&
    actors.join() === new URLSearchParams(filter).getAll('actor').join() &&
    $('#auto').checked &&
    cursors.length === 1 &&
    !$('#messages button[aria-expanded=true]')
  )
    load()
}, 30000)
search()

const trialForm = $('#trial')
const trialInput = $('#trial-input')
const trialResult = $('#trial-result')
const trialSubmit = trialForm.querySelector('[type="submit"]')
function clearTrial() {
  if (trialPath) setTrialPath(null)
  trialSubmit.textContent = '测试分流'
  trialResult.className = ''
  trialResult.replaceChildren()
  trialResult.hidden = true
}
trialInput.oninput = clearTrial
function trialError(message) {
  trialResult.className = 'trial-error'
  trialResult.replaceChildren(el('b', '测试未完成'), el('span', message))
  trialSubmit.textContent = '重新测试'
}
trialForm.onreset = () => {
  clearTrial()
  trialInput.focus()
}
trialForm.onsubmit = async (event) => {
  event.preventDefault()
  if (trialSubmit.disabled) return
  const text = trialInput.value.trim()
  clearTrial()
  trialResult.hidden = false
  if (!text || /(?:\d[ -]?){11}/.test(text)) {
    trialError('请输入有效的测试消息，请勿包含电话号码。')
    return
  }
  const reset = trialForm.querySelector('[type="reset"]')
  trialInput.readOnly = trialSubmit.disabled = reset.disabled = true
  const start = performance.now()
  const clock = el('span', '0.0 s')
  clock.setAttribute('aria-hidden', 'true')
  trialSubmit.textContent = '测试中…'
  trialResult.replaceChildren(el('b', '等待 OAS 返回分流结果'), clock)
  const timer = setInterval(() => {
    clock.textContent = ((performance.now() - start) / 1000).toFixed(1) + ' s'
  }, 100)
  try {
    const res = await fetch('/api/mango-trial', {
      method: 'POST',
      body: text,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(32000),
    })
    if (!res.ok) {
      const messages = {
        400: '请检查消息内容，最多 300 字，请勿包含个人信息。',
        401: '登录已过期，请刷新并重新登录。',
        429: '测试请求过多，请稍后再试。',
        403: '测试请求未通过校验，请刷新页面后再试。',
        502: 'OAS 预览接口未返回有效结果，请稍后重试。',
        503: '测试服务暂未就绪，请稍后再试。',
        504: '等待 OAS 响应超时，请稍后重试。',
        422: 'OAS 返回的数据格式不符合预期，请检查预览接口。',
      }
      trialError(messages[res.status] || '请求失败（HTTP ' + res.status + '），请重试。')
      return
    }
    const result = await res.json()
    const count = result.cards.length
    const steps = [
      levels[result.level] || '未记录',
      decisions[result.decision] || '判断方式未记录',
      routes[result.route]?.replace(/^联网 · /, '') || '处理分支未记录',
      count ? (count === 1 ? '文字 + 单卡' : '文字 + 横滑卡片 × ' + count) : '文字回复',
    ]
    const path = el('ol', '')
    const labels = ['安全检查', '意图判断', '处理分支', '回复形式']
    steps.forEach((step, index) => {
      const item = el('li', '')
      item.append(el('small', labels[index]), el('strong', step))
      path.append(item)
    })
    const summary = el(
      'small',
      'OAS 处理 ' +
        duration(result.ms) +
        ' · 模型 ' +
        result.calls +
        ' 次 · 外部请求 ' +
        result.web +
        ' 次',
    )
    const preview = el('div', '')
    const diagnostics = diagnosticText(result.diagnostics)
    if (diagnostics) preview.append(el('p', '回答处理 · ' + diagnostics))
    preview.append(el('b', '回复预览'), el('p', result.text))
    if (count) preview.append(el('p', '卡片名称 · ' + result.cards.join('、')))
    renderCards(preview, result)
    trialResult.replaceChildren(path, summary, preview)
    setTrialPath(result)
  } catch (error) {
    trialError(error.name === 'TimeoutError' ? '等待看板响应超时，请重试。' : '连接中断或响应无法读取，请重新测试。')
  } finally {
    clearInterval(timer)
    if (trialSubmit.textContent === '测试中…') trialSubmit.textContent = '测试分流'
    trialInput.readOnly = trialSubmit.disabled = reset.disabled = false
  }
}
