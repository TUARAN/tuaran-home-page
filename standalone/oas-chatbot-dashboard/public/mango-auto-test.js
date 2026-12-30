import { renderCards } from './card-preview.js'
import { diagnosticText } from '../lib/answer-diagnostics.js'
// Keep the original wording. Check the response contract, not a fixed forecast or programme list.
const business = ['business_static', 'business_model', 'business']
const pick = (id, question, title) => ({
  id, question, title, routes: ['net_search'],
  expect: '推荐近期芒果 TV 作品并注明来源，云包场仅限同名剧集',
  check: text => /芒果\s*TV/i.test(text.split(/来源[：:]/)[0]) && citedWork(text),
})
export const cases = [
  {
    id: 'apply', question: '广东号码怎么办理', title: '办卡咨询',
    expect: '说明芒果卡办理渠道及地区限制', routes: business,
    check: text => /芒果卡/.test(text) && /移动.*(?:APP|营业厅)|10086/i.test(text) && /广东|当地|省份|属地/.test(text),
  },
  {
    id: 'show', question: '我喜欢曾沛慈，她最近在芒果有啥综艺', title: '艺人综艺',
    expect: '检索曾沛慈的芒果综艺，给出节目和来源', routes: ['net_search'],
    check: text => /曾沛慈/.test(text) && citedWork(text),
  },
  {
    id: 'event', question: '超级现场怎么参与', title: '权益参与',
    expect: '说明权益入口及演唱会或综艺参与方式', routes: business,
    check: text => /权益专区|超级现场/.test(text) && /开票十点半|晒晒社区|盖楼|抢票/.test(text),
  },
  {
    id: 'card', question: '芒果tv跨年晚会', title: '活动卡片',
    expect: '推荐跨年晚会，返回跨年卡片和独立引导语', routes: ['play', 'list'],
    check: (text, cards) => /跨年/.test(text) && !/(上方|下方|上面|下面)的?卡片/.test(text) &&
      cards.some(name => /跨年(?:晚会|演唱会)/.test(name)),
  },
  {
    id: 'weather', question: '跨年时候广州天气', title: '跨年天气',
    expect: '广州跨年预报，包含日期、气温和来源', routes: ['net_weather'],
    check: text => /广州/.test(text) && /12[-月/]31|(?:^|\D)0?1[-月/]0?1(?!\d)/.test(text) &&
      /\d\s*(℃|°C|度)/.test(text) && /气象台|来源/.test(text),
  },
  {
    id: 'drama', question: '最近黄轩的剧是什么', title: '近期剧集',
    expect: '给出黄轩近期剧名和来源，有云包场时仅推荐同名活动', routes: ['net_search'],
    check: text => /黄轩/.test(text) && citedWork(text),
  },
  pick('pickDrama', '给我推荐最近的热播剧', '默认选剧'),
  pick('pickMango', '给我推荐芒果TV最近的热播剧', '指定芒果'),
  pick('pickVariety', '最近有什么好看的综艺', '综艺推荐'),
  {
    id: 'communication', question: '发消息给小王，提醒他开会', title: '个人通信智能体',
    expect: '引导开通，明确消息未发出，核对专属封面与入口', routes: ['play'],
    check: (text, cards) => cards.length === 1 && cards[0] === '个人通信智能体' &&
      /还没发出|尚未发送/.test(text) && !/小王|已.{0,5}(发送|发出|通知|提醒)/.test(text),
  },
  {
    id: 'planFollow', question: '你能干嘛', title: '套餐连续追问 · 4 轮',
    expect: '你能干嘛 → 我想比套餐 → 我是广东号码 → 啥啊。先问比较对象，再记住广东，最后换个说法问月费。',
    routes: ['plan_follow'],
  },
]

const card = (key, host) => result => {
  const item = result.cardPlan?.items?.[0]
  return result.cards.length===1 && item?.variant?.split('-')[0]===key &&
    item.button.host===host && !item.button.keyword && result.cardPlan.floats.every(x=>x.host&&!x.keyword)
}
const noCard = r => !r.cards.length && !r.cardPlan && !/点击卡片|点开卡片/.test(r.text)
const zone=card('B22','dev.coc.10086.cn')
const photo=card('P3','pop.mgtv.com')
const intro=r=>r.text.length>10&&!/^(?:点击|点开)|[上下]方卡片/.test(r.text)
export const requirements = [
  ['B01','先答后引导','芒果卡权益专区在哪','回答权益用途，给出专区直达入口',business,r=>intro(r)&&zone(r)&&/权益/.test(r.text)],
  ['B02','纯文字资费','芒果卡多少钱一个月','仅回答月费，无卡片引导',business,r=>noCard(r)&&/元/.test(r.text)],
  ['B03','入口匹配','星动视频彩铃怎么设置','彩铃专属封面和咪咕入口',business,card('B23','y.migu.cn')],
  ['B04','活动封面','女推3体验会员怎么领','专属封面、10 天体验说明和领取入口',business,r=>card('B35','d.mgtv.com')(r)&&/10\s*天/.test(r.text)],
  ['B05','资费依据','动感地带芒果包怎么办理','核对月费和互斥条件，不承诺办理成功',business,r=>/22\s*元/.test(r.text)&&/互斥/.test(r.text)&&!/保证|已办理/.test(r.text)],
  ['B06','连续追问','有没有推荐','先问近期综艺，再延续主题推荐具体节目',['general','net_search'],r=>r.decision==='context'&&/《[^》]+》/.test(r.text)&&!r.cards.length],
  ['B07','时效检索','最近有什么新综艺吗','检索或复用近期检索，列出芒果节目和来源',['net_search'],r=>citedWork(r.text)&&/芒果/.test(r.text)&&!r.cards.length],
  ['B08','无入口不发卡','芒果卡有什么权益','解释权益，不展示无链接卡片',business,r=>noCard(r)&&/权益/.test(r.text)],
  ['P01','玩法引导','AI写真','先介绍玩法，再展示写真入口',['play'],r=>intro(r)&&photo(r)],
  ['P02','业务玩法分流','芒果卡权益专区在哪里','业务入口归业务库，禁止误推 AI 玩法',business,zone],
  ['P03','通信引导','帮我提醒小王开会','只引导开通，不代发，不携带收件人',['play'],r=>card('P18','5gvas01.cmicmaap.com')(r)&&!/小王|已经发送/.test(r.text)&&/开通/.test(r.text)],
  ['P04','玩法封面','AI滤镜','使用该玩法的五款专属封面之一',['play'],card('P2','pop.mgtv.com')],
  ['P05','玩法链接','AI海龟汤','封面和入口均归属海龟汤',['play'],card('P11','pop.mgtv.com')],
  ['P06','点击直达','AI换脸','卡内和悬浮按钮仅含跳转动作',['play'],card('P9','pop.mgtv.com')],
].map(([id,title,question,expect,routes,verify])=>({id,title,question,expect,routes,verify}))

function citedWork(text) {
  return /《[^》]+》/.test(text) && /来源[：:]\s*\S/.test(text)
}

export function assess(item, result) {
  const { text, route, cards } = result
  if (item.id === 'planFollow') {
    if (route !== 'plan_follow' || !Array.isArray(result.turns) || result.turns.length !== 4)
      return ['fail', '缺少四轮验证记录']
    const failed = result.turns.flatMap((t, i) =>
      t.matched === true && t.history === (i > 0) && t.calls === 0 && t.web === 0 ? [] : [i + 1])
    return failed.length ? ['fail', '请复核第 ' + failed.join('、') + ' 轮'] : ['pass', '四轮连续追问通过 · 无模型和联网调用']
  }
  const cause = diagnosticText(result.diagnostics)
  if (route === 'net_unverified' && item.routes.includes('net_search')) return ['review', cause || '检索未找到足够可靠的资料']
  if (route === 'net_error') return ['fail', cause || '联网查询失败']
  if (cause && !item.routes.includes(route)) return ['fail', cause]
  if (!item.routes.includes(route)) return ['fail', '未进入预期分支']
  if (!text?.trim()) return ['fail', '未返回答复']
  if (item.id==='B07' && item.verify(result) && result.web===0) return ['pass','已核对节目和来源，本轮未新增联网调用']
  if (item.verify) return item.verify(result) ? ['pass','符合对接预期'] : ['fail',item.expect]
  if (cards.length && route.startsWith('net_')) {
    if (!['drama', 'pickDrama', 'pickMango'].includes(item.id)) return ['fail', '公开查询返回了非预期卡片']
    const main = text.split(/来源[：:]/)[0]
    const titles = new Set(Array.from(main.matchAll(/《([^《》\n]+)》/g), m => m[1]))
    if (cards.length !== 1 || titles.size !== 1 || cards[0] !== [...titles][0] + '云包场')
      return ['fail', '云包场卡片与答复中的剧名不匹配']
    if (!/云包场/.test(main) || !/观影券|领券/.test(main) || /(?:上方|下方|上面|下面)的?卡片/.test(main))
      return ['fail', '缺少云包场权益说明或使用了卡片位置提示']
  }
  if (item.id.startsWith('pick')) {
    const main = text.split(/来源[：:]/)[0]
    if (/红果|短剧|漫剧|短视频榜|全网第一/.test(main) || !/芒果\s*TV/i.test(main))
      return ['fail', '推荐偏离芒果 TV 或混入短剧榜']
    if (!cards.length && /云包场|观影券/.test(main)) return ['fail', '提到云包场却没有对应卡片']
    if (!cards.length && /《美顺与长生》/.test(main)) return ['review', '核对同名云包场素材是否仍可用']
  }
  if (item.id === 'show' && !/芒果|mgtv|湖南卫视/i.test(text))
    return ['review', '答复未明确节目与芒果平台的关联']
  if (item.id === 'communication') {
    const c = result.cardPlan?.items?.[0]
    if (!item.check(text, cards) || !/^P18-[1-5]$/.test(c?.variant) ||
        c?.button?.label !== '立即开通' || c.button.host !== '5gvas01.cmicmaap.com' || result.cardPlan.floats.length)
      return ['fail', '核对通信卡片、开通入口、封面和未发送提示']
  }
  if (!item.check(text, cards)) {
    if (item.id === 'card') return ['fail', '缺少跨年卡片或引导语不合要求']
    return ['review', '请核对答复是否覆盖预期要点']
  }
  if (/无法确认|不能确认|未能核实/.test(text)) return ['review', '答复中仍有待确认的信息']
  return ['pass', '分支与答复要点匹配']
}

const errors = {
  400: '请求内容未通过校验', 401: '登录已过期，请重新登录', 403: '未通过请求校验',
  422: '预览接口返回格式异常', 429: '已达测试频率上限，稍后可继续',
  502: '预览服务未返回有效结果', 503: '预览服务暂未就绪', 504: 'OAS 响应超时',
}

// A stop never retries a request already sent to the model.
export async function runCases(items, update, signal, send = fetch) {
  for (const item of items) {
    if (signal.aborted) return '已停止'
    update(item, { status: 'running' })
    let outcome
    try {
      const scenario = item.id === 'B06' ? 'variety-follow' : item.id === 'planFollow' ? 'plan-follow' : null
      const res = await send('/api/mango-trial', {
        method: 'POST', body: item.question,
        ...(scenario?{headers:{'X-Trial-Scenario':scenario}}:{}), cache: 'no-store', redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(32000)]),
      })
      if (signal.aborted) return '已停止'
      if (!res.ok) {
        const reason = errors[res.status] || '请求失败 · HTTP ' + res.status
        if ([401, 403, 429].includes(res.status)) {
          update(item, { status: 'paused', reason })
          return reason
        }
        outcome = { status: 'fail', reason }
      } else {
        const result = await res.json()
        if (!Array.isArray(result?.cards) || typeof result.text !== 'string' || !Number.isFinite(result.ms))
          throw Error('invalid trial response')
        const [status, reason] = assess(item, result)
        outcome = { status, reason, result }
      }
    } catch (error) {
      if (signal.aborted) return '已停止'
      outcome = { status: 'fail', reason: error.name === 'TimeoutError' ? '等待响应超时' : '连接中断或结果格式异常' }
    }
    if (signal.aborted) return '已停止'
    update(item, outcome)
  }
  return '已完成'
}

const labels = {
  pending: '待测试', running: '测试中', pass: '通过', review: '待复核',
  fail: '失败', paused: '暂停', stopped: '已停止',
}
const decisions = { model: '模型分类', rule: '规则直达', context: '结合上文', clarify: '请求澄清', fallback: '分类降级' }
const routes = {
  business_static: '业务知识库', business_model: '业务问答', net_search: '公开检索',
  net_weather: '天气查询', net_error: '联网异常', net_unverified: '资料不足',
  play: '指定玩法', list: '玩法推荐', detail: '文字详情', ask: '澄清', general: '通识回答',
}
const finished = status => ['pass', 'review', 'fail'].includes(status)
const logKey = 'mango-regression-v1'
function node(tag, text, className = '') {
  const el = document.createElement(tag)
  el.className = className
  el.textContent = text
  return el
}

const allCases = [...cases,...requirements]
export function mount(root) {
  const cases=allCases
  const controls=new Map()
  const batch=document.getElementById('req-run')
  const get = id => root.querySelector('#auto-' + id)
  const start = get('start'), stop = get('stop'), retry = get('retry')
  const state = new Map()
  const rows = new Map()
  let controller
  let history = []
  try {
    const entries = JSON.parse(localStorage.getItem(logKey))
    if (Array.isArray(entries)) history = entries.filter(e => e && typeof e.time === 'string' && Array.isArray(e.items)).slice(0, 10)
  } catch { /* Storage may be unavailable in a private browsing session. */ }

  function renderHistory() {
    const list = get('log')
    list.replaceChildren()
    if (!history.length) list.append(node('li', '还没有巡检记录。'))
    for (const entry of history) {
      const row = node('li', entry.time + ' · ' + entry.label)
      for (const pair of entry.items) {
        if (!Array.isArray(pair)) continue
        const [id, status] = pair
        const item = cases.find(c => c.id === id)
        if (item && Object.hasOwn(labels, status)) row.append(node('span', item.title + ' · ' + labels[status], status))
      }
      list.append(row)
    }
  }

  function refresh(message) {
    const states = [...state.values()].map(entry => entry.status)
    const done = states.filter(finished).length
    get('progress').max = cases.length
    get('progress').value = done
    get('status').textContent = message + ' · ' + done + ' / ' + cases.length
    get('counts').replaceChildren(...['pass', 'review', 'fail'].map(key =>
      node('span', labels[key] + ' ' + states.filter(s => s === key).length, key)))
    if (batch) {
      batch.disabled = !!controller
      const results = [...controls.values()].map(({ cell }) => cell.dataset.result)
      const counts = Object.keys(labels).map(key => {
        const count = results.filter(status => status === key).length
        return count ? labels[key] + ' ' + count : ''
      }).filter(Boolean)
      document.getElementById('req-counts').textContent = '本机最近验证 · ' + counts.join(' · ')
    }
    for(const {button} of controls.values())button.disabled=!!controller
    start.hidden = !!controller
    start.disabled = !!controller
    stop.hidden = !controller
    retry.hidden = !!controller || !states.some(key => !['pending', 'pass'].includes(key))
    for (const row of rows.values()) row.button.disabled = !!controller
  }

  function update(item, entry) {
    state.set(item.id, entry)
    const control=controls.get(item.id)
    if (control) {
      const time = finished(entry.status) ? new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' }) : ''
      showStatus(control.cell, entry.status, time)
      if (finished(entry.status)) {
        const link = node('a', '查看本次结果')
        link.href = '#req-result-' + item.id
        link.setAttribute('aria-label', '查看本次结果 · ' + item.title)
        control.cell.append(link)
      }
    }
    const { status, reason, result } = entry
    const { badge, data, button, timing, details } = rows.get(item.id)
    badge.textContent = labels[status]
    badge.className = 'auto-badge ' + status
    timing.textContent = result ? (result.ms < 1000 ? result.ms + ' ms' : (result.ms / 1000).toFixed(1) + ' s') : ''
    button.textContent = status === 'pending' ? '单测' : '重测'
    data.replaceChildren(node('p', '预期 · ' + item.expect))
    if (reason) data.append(node('strong', reason))
    if (result) {
      const diagnostics = diagnosticText(result.diagnostics)
      if (diagnostics && diagnostics !== reason) data.append(node('p', '回答处理 · ' + diagnostics))
      const path = item.id === 'planFollow' ? ['隔离会话', '四轮回放'] : [decisions[result.decision] || result.decision, routes[result.route] || result.route,
        result.cards.length ? '文字 + ' + result.cards.length + ' 张卡片' : '文字回复']
      data.append(node('p', path.join(' → '), 'auto-path'),
        node('p', '模型 ' + result.calls + ' 次 · 外部请求 ' + result.web + ' 次'),
        node('div', result.text, 'auto-reply'))
      renderCards(data, result)
      if (result.cards.length) data.append(node('p', '卡片 · ' + result.cards.join('、')))
    }
    if (status === 'pending' && controller) details.open = false
    if (status === 'fail' || status === 'review' || status === 'paused') details.open = true
    if (status === 'running' || finished(status)) refresh('巡检中')
  }

  async function run(items, label) {
    if (controller || !items.length) return
    controller = new AbortController()
    stop.disabled = false
    const time = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' })
    for (const item of items) update(item, { status: 'pending' })
    refresh('巡检中')
    let message = '巡检中断'
    try {
      message = await runCases(items, update, controller.signal)
      for (const item of items) {
        const status = state.get(item.id).status
        if (['pending', 'running'].includes(status)) update(item, { status: 'stopped', reason: message })
      }
      history.unshift({ time, label, items: items.map(item => [item.id, state.get(item.id).status]) })
      history = history.slice(0, 10)
      try { localStorage.setItem(logKey, JSON.stringify(history)) }
      catch { get('log').previousElementSibling.textContent = '浏览器未允许保存，仅本页可见。' }
      renderHistory()
    } finally {
      controller = null
      refresh(message)
    }
  }

  cases.forEach((item, index) => {
    const row = node('article', '')
    const details = node('details', '')
    if (requirements.includes(item)) details.id = 'req-result-' + item.id
    const summary = node('summary', '')
    const badge = node('span', '')
    const timing = node('span', '', 'auto-time')
    const data = node('div', '', 'auto-data')
    const button = node('button', '单测')
    button.type = 'button'
    button.setAttribute('aria-label', '测试 ' + item.question)
    button.onclick = () => run([item], item.title)
    const title = node('span', '', 'auto-case')
    title.append(node('small', String(index + 1).padStart(2, '0') + '  /  ' + item.title), node('b', item.question))
    summary.append(title, timing, badge)
    details.append(summary, data)
    row.append(details, button)
    get('list').append(row)
    rows.set(item.id, { button, details, badge, timing, data })
    update(item, { status: 'pending' })
  })
  function showStatus(cell,status,time){
    cell.dataset.result=status
    cell.replaceChildren(node('span',labels[status]),node('small',time))
  }
  if(batch){
    batch.onclick=()=>run(requirements,'对接需求')
    for(const item of requirements){
      const tr=node('tr',''),cell=node('td',''),action=node('td',''),button=node('button','验证')
      button.type='button'
      button.setAttribute('aria-label','验证'+item.title)
      button.onclick=()=>run([item],item.title)
      action.append(button)
      const last=history.find(h=>h.items.some(x=>Array.isArray(x)&&x[0]===item.id&&finished(x[1])))
      showStatus(cell,last?.items.find(x=>x?.[0]===item.id)?.[1]||'pending',last?.time||'')
      const scene=node('td',item.title)
      scene.append(node('small',item.id==='B06'?'最近有什么新综艺吗 → '+item.question:item.question))
      tr.append(node('th',(item.id[0]==='B'?'业务 ':'玩法 ')+item.id.slice(1)),scene,node('td',item.expect),cell,action)
      document.getElementById('req-list').append(tr)
      controls.set(item.id,{cell,button})
    }
  }
  start.onclick = () => run(cases, '全部用例')
  retry.onclick = () => run(cases.filter(c => !['pass', 'pending'].includes(state.get(c.id).status)), '未通过项')
  stop.onclick = () => {
    stop.disabled = true
    controller?.abort()
  }
  renderHistory()
  refresh('准备就绪')
}

if (typeof document !== 'undefined') mount(document.getElementById('mango-auto-test'))
