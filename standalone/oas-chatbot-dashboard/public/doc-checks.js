import { syncClock } from './doc-clock.js'

const labels = {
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

function detail(name, row) {
  const box = el('div', '')
  box.append(el('b', name))
  if (row.version) {
    const snapshot =
      row.base && row.base !== row.version
        ? row.base.slice(0, 8) + ' → ' + row.version.slice(0, 8)
        : row.version.slice(0, 8)
    box.append(el('p', row.count + ' 条语料 · ' + row.covers + ' 张通用封面 · 快照 ' + snapshot))
  }
  if (reasons[row.reason]) box.append(el('p', reasons[row.reason]))
  if (row.changes?.length) box.append(el('p', row.changes.join('；')))
  return box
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
    stamp.append(el('small', clock))
    const action = el('td', ''),
      button = el('button', '')
    button.type = 'button'
    const extra = el('tr', ''),
      content = el('td', '')
    extra.id = 'doc-run-' + run.started
    extra.className = 'doc-extra'
    content.colSpan = 4
    content.append(detail('业务问答', run.biz), detail('玩法', run.play))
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
    line.append(stamp, summary(run.biz), summary(run.play), action)
    root.append(line, extra)
  }
}

let latest
function tick() {
  if (document.hidden || !root || root.closest('[hidden]')) return
  const { next, countdown, waiting, delayed } = syncClock(Date.now(), latest)
  byId('doc-due').textContent = time.format(next)
  byId('doc-countdown').textContent = countdown
  const hint = byId('doc-wait')
  const stale = latest && Date.now() - latest > 150 * 60000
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
    render(data.runs)
    latest = data.latest
    byId('doc-last').textContent = latest ? time.format(latest) : '暂无记录'
    tick()
    statusLine.textContent = data.runs.length ? '' : latest ? '没有符合条件的记录' : '尚无检查记录'
    byId('doc-check-page').textContent = '第 ' + pages.length + ' 页 · 本页 ' + data.runs.length + ' 次'
  } catch {
    if (!active.signal.aborted) {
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
