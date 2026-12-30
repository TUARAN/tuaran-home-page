import { syncClock } from './doc-clock.js'

const labels = {
  absent: '当时未检查',
  working: '改造中',
  testing: '待回归',
  verified: '已验收',
  same: '无变化',
  review: '待确认',
  assess: '待评估',
  failed: '读取失败',
  rejected: '验证未通过',
  published: '已验证上线',
  pending: '待发布',
  ignored: '评估无需变更',
}
const reasons = {
  migration: '测评章节已迁出，保留原回归用例',
  baseline: '首次读取，待确认基线',
  rules: '需核对回复策略',
  cases: '需核对测评覆盖',
  access: '文档访问受限',
  schema: '表头或结构变化',
  incomplete: '数据不完整',
  unstable: '两次读取不一致',
  read: '未能完整读取',
  terms: '涉及业务规则或承诺',
  assets: '涉及链接、素材或目录',
  check: '回归或上线验证失败',
  offline: '发布通道不可用',
  copy: '仅措辞或关键词变化',
  layout: '仅排版变化',
}
const time = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})
function el(tag, text) {
  const n = document.createElement(tag)
  n.textContent = text
  return n
}
const byId = (id) => document.getElementById(id)
const root = byId('doc-check-log')
const statusLine = byId('doc-check-status')
const prev = byId('doc-prev'),
  next = byId('doc-next')
const filters = document.querySelectorAll('#doc-check-filters button')
let filter = 'all',
  pages = [null],
  after = null,
  request
const measures = [
  ['added', '新增'],
  ['edited', '修改'],
  ['removed', '删除'],
]

const sources = [
  ['biz', '业务问答', '核对语料、权益和办理入口'],
  ['play', '玩法知识', '核对活动、封面及跳转'],
  ['requirements', '对接需求', '评估意图、回复与卡片策略，登记改造范围'],
  ['tests', '测评用例', '核对原用例覆盖，补充回归并记录结果'],
]
const acceptance = {
  biz: '业务运营 · 核对标准答案与办理条件，验证原问法、同义问法和不推卡场景',
  play: '玩法运营 · 核对活动有效期、封面和直达链接，验证相关与无关问法',
  requirements: '智能体开发 · 说明改造范围，逐条关联正例与反例，隔离验证后记录版本',
  tests: '测试维护 · 按前置上下文、输入和预期检查覆盖率，记录通过项和失败项',
}
function follow(row, action) {
  switch (row.state) {
    case 'absent':
    case 'same':
      return ''
    case 'failed':
      return row.reason === 'access' ? '恢复读取权限后复查' : '复查采集结果，保留原数据'
    case 'rejected':
      return '修复失败项后重新验证'
    case 'pending':
      return '等待发布并核对线上版本'
    case 'testing':
      return '执行隔离回归，记录结果'
    case 'working':
      return '完成改造后提交回归'
    case 'verified':
      return '验收完成'
    case 'published':
      return '已核验线上版本'
    case 'ignored':
      return '无需改造'
    default:
      return row.reason === 'migration' ? '对照独立测评库核查迁移' : action
  }
}
function summary(row) {
  const td = el('td', '')
  const state = el('span', labels[row.state] || '未知')
  state.className = 'doc-state'
  state.dataset.state = row.state
  td.append(state)
  const counts = measures.filter(([key]) => row[key] > 0).map(([key, title]) => title + ' ' + row[key])
  const note = counts.join(' · ') || reasons[row.reason] || (row.version ? row.count + ' 条' : '')
  if (note) td.append(el('small', note))
  return td
}

function detail(key, name, row, action) {
  const box = el('div', '')
  box.append(el('b', name + ' · ' + (labels[row.state] || '未知')))
  if (row.version) {
    const snapshot =
      row.base && row.base !== row.version
        ? row.base.slice(0, 8) + ' → ' + row.version.slice(0, 8)
        : row.version.slice(0, 8)
    box.append(
      el(
        'p',
        row.count +
          (row.covers == null ? ' 个内容块' : ' 条语料 · ' + row.covers + ' 张通用封面') +
          ' · 快照 ' +
          snapshot,
      ),
    )
  }
  if (reasons[row.reason]) box.append(el('p', reasons[row.reason]))
  if (row.changes?.length) box.append(el('p', row.changes.join('；')))
  if (row.state === 'published' && row.release?.version)
    box.append(el('p', '发布版本 · ' + row.release.version))
  if (action) box.append(el('p', '建议分工与验收 · ' + acceptance[key]))
  if (action) box.append(el('p', '后续跟踪 · ' + action))
  for (const item of row.progress || [])
    box.append(el('p', time.format(item.at) + ' · ' + labels[item.state] + ' · ' + item.note))
  return box
}

function renderCycle({ latest, plan = [], releases = [] }) {
  const list = byId('doc-plan-list')
  byId('doc-plan-time').textContent = latest ? '最近一次检查 · ' + time.format(latest) : ''
  list.replaceChildren()
  if (!plan.length) list.textContent = '暂无开发计划'
  for (const item of plan) {
    const card = el('article', '')
    const head = el('header', '')
    const tag = el('span', item.note)
    tag.dataset.risk = item.risk
    head.append(el('strong', item.name), tag)
    card.append(head)
    if (item.version)
      card.append(el('small', '快照 ' + item.version.slice(0, 8) + ' · ' + labels[item.state]))
    if (item.changes.length)
      card.append(
        el(
          'p',
          item.changes.slice(0, 3).join('；') + (item.changes.length > 3 ? '。其余见同步明细。' : ''),
        ),
      )
    card.append(el('p', item.action))
    if (item.risk === 'review' && item.state !== 'testing') card.append(el('p', '验收 · ' + item.check))
    list.append(card)
  }
  const log = byId('doc-releases')
  log.replaceChildren(el('h4', '文档发布 · 最近 12 轮上线记录'))
  if (!releases.length) log.append(el('p', '尚无文档上线记录。待确认和验收中的变更见同步记录。'))
  for (const item of releases) {
    const row = el('details', '')
    row.append(
      el(
        'summary',
        time.format(item.at || item.started) +
          ' · ' +
          item.name +
          ' · ' +
          (item.version || '历史记录，缺少发布凭证'),
      ),
    )
    row.append(el('p', '采集于 ' + time.format(item.started) + ' · 快照 ' + (item.snapshot || '未记录')))
    if (item.evidence) row.append(el('p', '线上已核验 · 本机证据指纹 ' + item.evidence))
    if (item.changes.length) row.append(el('p', item.changes.join('；')))
    log.append(row)
  }
}

function render(runs) {
  const expanded = new Set(
    [...root.querySelectorAll('[aria-expanded="true"]')].map((b) => b.getAttribute('aria-controls')),
  )
  root.replaceChildren()
  for (const run of runs) {
    const line = el('tr', '')
    const [day, clock] = time.format(run.started).split(' ')
    const stamp = el('th', day)
    stamp.scope = 'row'
    stamp.append(
      el(
        'small',
        clock + (run.trigger === 'manual' ? ' · 手动' : run.trigger === 'timer' ? ' · 自动' : ''),
      ),
    )
    const action = el('td', ''),
      button = el('button', '')
    button.type = 'button'
    const extra = el('tr', ''),
      content = el('td', '')
    extra.id = 'doc-run-' + run.started
    extra.className = 'doc-extra'
    content.colSpan = 7
    const track = el('td', '')
    const groups = new Map()
    const cells = sources.map(([key, name, action]) => {
      const row = run[key] ?? { state: 'absent' }
      const hint = follow(row, action)
      if (hint) groups.set(hint, [...(groups.get(hint) || []), name])
      content.append(detail(key, name, row, hint))
      return summary(row)
    })
    for (const [hint, names] of groups) track.append(el('small', names.join('、') + ' · ' + hint))
    if (!groups.size) track.textContent = '—'
    extra.append(content)
    button.setAttribute('aria-controls', extra.id)
    function toggle(open) {
      extra.hidden = !open
      button.textContent = open ? '收起' : '查看'
      button.setAttribute('aria-expanded', String(open))
      button.setAttribute('aria-label', button.textContent + ' ' + day + ' ' + clock + ' 同步明细')
    }
    toggle(expanded.has(extra.id))
    button.onclick = () => toggle(extra.hidden)
    action.append(button)
    line.append(stamp, ...cells, track, action)
    root.append(line, extra)
  }
}

let latest,
  schedule,
  offset = 0,
  syncTimer,
  checking = false
const syncButton = byId('doc-sync-now')
const progress = byId('doc-sync-progress')
async function updateSync(manual = false) {
  if (!syncButton || (!manual && (document.hidden || root.closest('[hidden]')))) return
  if (checking && !manual) return
  const token = (checking = {})
  clearTimeout(syncTimer)
  if (manual) {
    syncButton.disabled = true
    progress.textContent = '正在提交同步请求…'
  }
  try {
    const res = await fetch('/api/doc-sync', {
      method: manual ? 'POST' : 'GET',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    })
    const data = await res.json()
    if (token !== checking) return
    if (!res.ok || !Number.isSafeInteger(data.due)) throw Error(data.error)
    const finished = schedule?.started !== data.started || schedule?.phase !== data.phase
    schedule = data
    offset = data.now - Date.now()
    const { phase, started, online, trigger } = data
    const busy = phase === 'running' || phase === 'queued'
    const label = trigger === 'manual' ? '手动' : '自动'
    syncButton.disabled = busy || !online
    syncButton.textContent =
      phase === 'queued' ? '等待启动' : phase === 'running' ? '同步中…' : '立即同步'
    progress.classList.toggle('busy', busy)
    progress.textContent =
      phase === 'queued'
        ? '已提交，等待本机接收。启动后更新下次计划。'
        : phase === 'running'
          ? label + '同步中 · 正在检查四份文档'
          : !online
            ? '本机同步服务离线，恢复连接后可手动同步。'
            : phase === 'failed'
              ? '本轮未收到完整报告，请检查本机任务或重试。'
              : phase === 'expired'
                ? '本次请求超时，原计划保持不变。'
                : phase === 'done'
                  ? label + '检查已结束，各文档结果见记录。'
                  : '同步服务在线'
    if (started) byId('doc-last').textContent = time.format(Math.max(latest || 0, started))
    if (finished && phase === 'done') refresh(filter, [null])
    tick()
  } catch (e) {
    if (token !== checking) return
    syncButton.disabled = true
    progress.textContent =
      e.message === 'offline' ? '本机同步服务离线，未启动。' : '暂时无法确认同步状态，正在重新连接。'
  } finally {
    if (token === checking) {
      checking = false
      syncTimer = setTimeout(
        () => updateSync(),
        ['queued', 'running'].includes(schedule?.phase) ? 2500 : 15000,
      )
    }
  }
}
if (syncButton) {
  syncButton.onclick = () => updateSync(true)
  window.addEventListener('hashchange', () => updateSync())
  document.addEventListener('visibilitychange', () => updateSync())
  updateSync()
}
function tick() {
  if (document.hidden || !root || root.closest('[hidden]')) return
  const { next, countdown, waiting, delayed } = syncClock(Date.now() + offset, latest, schedule?.due)
  byId('doc-due').textContent = time.format(next)
  byId('doc-countdown').textContent = countdown
  const hint = byId('doc-wait')
  const stale = !schedule && latest && Date.now() - latest > 150 * 60000
  const message =
    latest === undefined
      ? ''
      : delayed
        ? '本轮计划时间已过 30 分钟，仍未收到记录，请检查任务运行状态。'
        : stale
          ? '超过 2 小时 30 分钟未收到新记录，请检查任务运行状态。'
          : waiting
            ? '本轮已到计划时间，正在等待同步记录。'
            : ''
  if (hint.textContent !== message) hint.textContent = message
  hint.classList.toggle('overdue', latest !== undefined && (delayed || !!stale))
}

async function refresh(newFilter = filter, newPages = pages) {
  if (!root || root.closest('[hidden]')) return
  request?.abort()
  const active = (request = new AbortController())
  const query = new URLSearchParams({ filter: newFilter })
  if (newPages.at(-1)) query.set('before', newPages.at(-1))
  prev.disabled = next.disabled = true
  statusLine.textContent = '正在读取同步记录…'
  try {
    const res = await fetch('/api/doc-checks?' + query, {
      cache: 'no-store',
      redirect: 'error',
      signal: active.signal,
    })
    if (!res.ok) throw Error()
    const data = await res.json()
    if (active.signal.aborted) return
    filter = newFilter
    pages = newPages
    after = data.next
    for (const btn of filters) {
      const selected = btn.dataset.filter === filter
      btn.classList.toggle('active', selected)
      btn.setAttribute('aria-pressed', String(selected))
    }
    renderCycle(data)
    render(data.runs)
    latest = data.latest
    const last = Math.max(latest || 0, schedule?.started || 0)
    byId('doc-last').textContent = last ? time.format(last) : '暂无记录'
    tick()
    statusLine.textContent = data.runs.length ? '' : latest ? '没有符合条件的记录' : '尚无检查记录'
    byId('doc-check-page').textContent = '第 ' + pages.length + ' 页 · 本页 ' + data.runs.length + ' 次'
  } catch {
    if (!active.signal.aborted) {
      byId('doc-plan-time').textContent = ''
      byId('doc-plan-list').textContent = '开发计划暂不可用'
      byId('doc-releases').textContent = '文档发布记录暂不可用'
      latest = undefined
      byId('doc-last').textContent = '暂不可用'
      tick()
      statusLine.textContent = '同步记录暂不可用，请刷新或重新登录。'
    }
  } finally {
    if (!active.signal.aborted) {
      prev.disabled = pages.length < 2
      next.disabled = !after
    }
  }
}
for (const btn of filters) btn.onclick = () => refresh(btn.dataset.filter, [null])
prev.onclick = () => refresh(filter, pages.slice(0, -1))
next.onclick = () => refresh(filter, [...pages, after])
tick()
setInterval(tick, 1000)
refresh()
window.addEventListener('hashchange', () => {
  tick()
  refresh()
})
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    tick()
    refresh()
  }
})
setInterval(() => {
  if (!document.hidden && !root.contains(document.activeElement)) refresh()
}, 300000)
