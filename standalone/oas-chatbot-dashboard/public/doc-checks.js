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
function summary(row, key) {
  const td = el('td', '')
  const state = el('span', labels[row.state] || '未知')
  state.className = 'doc-state'
  if (row.version && ['review', 'assess', 'working', 'testing', 'pending'].includes(row.state)) {
    state.dataset.approvalId = [key, row.base || 'initial', row.version].join('/')
  }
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

// Decisions are made by OAS. The browser only displays the server deadline.
const approvalBox = byId('doc-decisions'),
  approvalStatus = byId('doc-decision-status')
const approvalLabels = {
  waiting: '待确认',
  paused: '读取异常，已暂停',
  approved: '已同意，等待 Mac 领取',
  rejected: '已驳回',
  working: '开发中',
  testing: '回归测试中',
  deploying: '上线核验中',
  verified: '已验收',
  published: '已上线',
  failed: '执行失败',
  rolled_back: '已回滚',
  rollback_failed: '回滚异常',
  superseded: '快照已更新',
}
const riskLabels = { low: '低风险', medium: '中风险', high: '高风险' }
const modeLabel = (row) =>
  row.mode === 'timeout'
    ? '超时同意'
    : row.mode === 'manual'
      ? row.state === 'rejected'
        ? '人工驳回'
        : '人工同意'
      : '—'
const sourceName = (key) => sources.find(([id]) => id === key)?.[1] || key
let approvalOffset = 0,
  approvalBusy = false,
  approvalTimer,
  retryAfter = 0
function approvalTick() {
  let due = false
  for (const clock of approvalBox.querySelectorAll('[data-deadline]')) {
    const seconds = Math.max(
      0,
      Math.ceil((Number(clock.dataset.deadline) - Date.now() - approvalOffset) / 1000),
    )
    clock.textContent = seconds
      ? '距默认同意 ' +
        [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
          .map((n) => String(n).padStart(2, '0'))
          .join(':')
      : '正在核对审批状态…'
    if (!seconds) due = true
  }
  if (
    due &&
    Date.now() > retryAfter &&
    !approvalBusy &&
    !document.hidden &&
    !approvalBox.querySelector('textarea')
  )
    loadApprovals()
}
function decisionButton(label, onClick) {
  const button = el('button', label)
  button.type = 'button'
  button.className = 'filter'
  button.onclick = onClick
  return button
}
function renderApprovals({ items, archive, now }) {
  approvalOffset = now - Date.now()
  approvalBox.replaceChildren()
  const lookup = new Map([...archive, ...items].map((row) => [row.id, row]))
  for (const badge of root.querySelectorAll('[data-approval-id]')) {
    const row = lookup.get(badge.dataset.approvalId)
    if (!row) continue
    badge.textContent = approvalLabels[row.state]
    badge.dataset.state = row.state
    if (items.includes(row) && row.state === 'waiting') {
      const link = el('a', '处理审批')
      link.href = '#doc-approval'
      badge.append(el('br', ''), link)
    }
  }
  for (const row of items) {
    const tr = el('tr', '')
    const source = sourceCell({ name: sourceName(row.key), snapshot: row.snapshot })
    source.append(el('small', time.format(row.created)))
    const status = el('td', '')
    const risk = el('strong', riskLabels[row.risk])
    risk.dataset.risk = row.risk
    status.append(risk, el('div', approvalLabels[row.state]))
    const impact = el('td', '')
    for (const change of row.impact) impact.append(el('div', change))
    const proposal = el('td', '')
    const suggestion = el('div', row.suggestion)
    proposal.append(suggestion, el('small', '验收 · ' + row.check))
    const result = el('td', '')
    const actions = el('div', '')
    actions.className = 'doc-actions'
    if (row.state === 'waiting') {
      const clock = el('small', row.edited ? '修改后需明确同意' : '高风险需人工同意')
      if (row.deadline) clock.dataset.deadline = row.deadline
      status.append(clock)
      const submit = (action, suggestion) =>
        loadApprovals({ id: row.id, revision: row.revision, action, suggestion })
      const edit = () => {
        const field = el('textarea', '')
        field.value = row.suggestion
        field.maxLength = 300
        field.setAttribute('aria-label', sourceName(row.key) + '修改建议')
        suggestion.replaceChildren(field)
        actions.replaceChildren(
          el('small', '保存后停止默认同意，需重新确认。请勿填写链接、账号或个人信息。'),
          decisionButton('保存建议', () => submit('edit', field.value)),
          decisionButton('取消', () => {
            suggestion.textContent = row.suggestion
            showActions()
            loadApprovals()
          }),
        )
        field.focus()
      }
      const showActions = () =>
        actions.replaceChildren(
          decisionButton('同意', () => submit('approve')),
          decisionButton('驳回', () => submit('reject')),
          decisionButton('修改建议', edit),
        )
      showActions()
      result.append(actions)
    } else {
      result.textContent = modeLabel(row)
      if (row.decided) result.append(el('small', time.format(row.decided)))
    }
    tr.append(source, status, impact, proposal, result)
    approvalBox.append(tr)
  }
  if (!items.length) emptyTable(approvalBox, 5, '当前没有可审批的差异。读取异常的来源保留原基线。')
  const body = byId('doc-approval-log')
  body.replaceChildren()
  if (!archive.length) emptyTable(body, 6, '暂无审批记录')
  for (const item of archive) {
    const tr = el('tr', '')
    const detail = el('details', '')
    detail.append(el('summary', '变更与过程'), el('p', item.impact.join('；')))
    for (const e of item.events)
      detail.append(
        el(
          'p',
          time.format(e.at) +
            ' · ' +
            approvalLabels[e.state] +
            (e.suggestion ? ' · ' + e.suggestion : ''),
        ),
      )
    if (item.evidence) detail.append(el('small', '证据指纹 ' + item.evidence.slice(0, 12)))
    const td = el('td', '')
    td.append(detail, runButton(item.run || item.started, '关联需求', item.key))
    tr.append(
      sourceCell({ name: sourceName(item.key), snapshot: item.snapshot }),
      el('td', riskLabels[item.risk]),
      el('td', modeLabel(item)),
      el('td', approvalLabels[item.state]),
      el('td', item.version || '—'),
      td,
    )
    body.append(tr)
  }
  approvalTick()
}
async function loadApprovals(input) {
  if (approvalBusy || root.closest('[hidden]')) return
  approvalBusy = true
  clearTimeout(approvalTimer)
  try {
    const options = { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12000) }
    if (input) {
      const response = await fetch('/api/doc-approval', {
        ...options,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
      if (!response.ok) throw Error('审批未生效，请核对建议内容或刷新后检查最新状态。')
    }
    const response = await fetch('/api/doc-approval', options)
    if (!response.ok) throw Error()
    const data = await response.json()
    if (!input && approvalBox.querySelector('textarea')) return
    renderApprovals(data)
    approvalStatus.textContent = input
      ? '已保存，审批状态已更新。'
      : '低风险 30 分钟、中风险 2 小时未操作默认同意。高风险和修改后的建议须明确同意。'
  } catch (e) {
    retryAfter = Date.now() + 15000
    if (!approvalBox.children.length) emptyTable(approvalBox, 5, '审批数据暂不可用')
    approvalStatus.textContent = e.message.startsWith('审批')
      ? e.message
      : '暂时无法核对审批状态，请刷新后重试。'
  } finally {
    approvalBusy = false
    approvalTimer = setTimeout(() => {
      if (!document.hidden && !approvalBox.querySelector('textarea')) loadApprovals()
    }, 30000)
  }
}
if (approvalBox) setInterval(approvalTick, 1000)

let selectedRun = null,
  selectedSource = null
const latestButton = byId('doc-latest')
function selectRun(started, source) {
  selectedSource = source
  selectedRun = started
  latestButton.hidden = started === null
  byId('doc-selected').textContent = '正在读取检查轮次…'
  byId('doc-requirement-rows').replaceChildren()
  refresh().then(() => {
    if (started !== selectedRun || root.closest('[hidden]')) return
    const heading = byId('doc-requirements')
    heading.focus({ preventScroll: true })
    heading.scrollIntoView({ block: 'start' })
  })
}
latestButton.onclick = () => selectRun(null)

function runButton(started, text, source) {
  const button = el('button', text)
  button.type = 'button'
  button.setAttribute('aria-label', text + ' · ' + time.format(started))
  button.onclick = () => selectRun(started, source)
  return button
}
function emptyTable(body, columns, message) {
  const row = el('tr', '')
  const cell = el('td', message)
  cell.colSpan = columns
  row.append(cell)
  body.replaceChildren(row)
}
function sourceCell(item) {
  const cell = el('th', item.name)
  cell.scope = 'row'
  cell.append(el('small', item.snapshot || '快照未记录'))
  return cell
}
function renderRequirements(trace, plan) {
  const body = byId('doc-requirement-rows')
  const caption = byId('doc-selected')
  body.replaceChildren()
  if (!trace) {
    caption.textContent = '暂无检查轮次'
    return emptyTable(body, 5, '尚未收到同步报告')
  }
  const mode = { manual: '手动', timer: '定时' }[trace.trigger] || '历史'
  const fresh = trace.items.filter((item) => item.firstSeen === trace.started).length
  const missing = plan
    .filter((item) => ['absent', 'failed'].includes(item.state))
    .map((item) => item.name)
  caption.textContent =
    time.format(trace.started) +
    ' · ' +
    mode +
    '检查 · 新增 ' +
    fresh +
    ' 组 · 延续 ' +
    (trace.items.length - fresh) +
    ' 组' +
    (missing.length ? ' · 未核对：' + missing.join('、') : '')
  if (!trace.items.length)
    return emptyTable(
      body,
      5,
      missing.length
        ? '已检查的来源暂无可关联需求，未核对的来源保留原基线。'
        : '本轮暂无可关联的需求差异。',
    )
  const ordered = [...trace.items].sort(
    (a, b) => Number(b.key === selectedSource) - Number(a.key === selectedSource),
  )
  for (const item of ordered) {
    const planItem = plan.find((entry) => entry.key === item.key)
    const row = el('tr', '')
    if (item.key === selectedSource) row.className = 'doc-selected-run'
    const changes = el('td', '')
    for (const change of planItem.changes) changes.append(el('div', change))
    const work = el('td', planItem.work)
    work.append(el('small', '验收 · ' + planItem.check))
    const state = el('td', '')
    const badge = el('strong', labels[planItem.state] || '未记录')
    badge.className = 'doc-state'
    badge.dataset.state = planItem.state
    state.append(badge)
    if (planItem.note !== badge.textContent) state.append(el('small', planItem.note))
    if (
      planItem.risk !== 'clear' &&
      planItem.action !== planItem.check &&
      planItem.action !== planItem.work
    )
      state.append(el('small', planItem.action))
    for (const step of item.progress) state.append(el('small', time.format(step.at) + ' · ' + step.note))
    if (item.release) state.append(el('small', item.release.version || '缺少发布凭证'))
    const origin = el('td', '')
    if (item.firstSeen === trace.started) origin.textContent = '本轮首次记录'
    else origin.append(runButton(item.firstSeen, time.format(item.firstSeen), item.key))
    row.append(
      sourceCell({ name: planItem.name, snapshot: planItem.version }),
      changes,
      work,
      state,
      origin,
    )
    body.append(row)
  }
}
function renderReleases(releases) {
  const body = byId('doc-release-rows')
  body.replaceChildren()
  if (!releases.length) return emptyTable(body, 6, '尚无文档上线记录')
  for (const item of releases) {
    const row = el('tr', '')
    const action = el('td', '')
    const link = runButton(item.started, '查看本轮', item.key)
    link.setAttribute('aria-label', '查看' + time.format(item.started) + '的' + item.name + '需求')
    action.append(link)
    const proof = el('td', item.evidence ? '已核验' : '缺少发布凭证')
    if (item.evidence) proof.append(el('small', item.evidence))
    else proof.className = 'doc-warning'
    row.append(
      el('td', time.format(item.started)),
      sourceCell(item),
      el('td', item.version || '未记录'),
      el('td', item.at ? time.format(item.at) : '未记录'),
      proof,
      action,
    )
    body.append(row)
  }
}

function renderCycle({ latest, trace, plan = [], releases = [] }) {
  const list = byId('doc-plan-list')
  byId('doc-plan-time').textContent = trace
    ? (trace.started === latest ? '最近一次检查 · ' : '历史检查 · ') + time.format(trace.started)
    : ''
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
  renderRequirements(trace, plan)
  renderReleases(releases)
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
      return summary(row, key)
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
    action.append(button, runButton(run.started, '需求'))
    if (run.started === selectedRun) line.className = 'doc-selected-run'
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
  if (selectedRun !== null) query.set('run', selectedRun)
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
    if (!approvalBox.querySelector('textarea')) loadApprovals()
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
      byId('doc-selected').textContent = '本轮需求暂不可用'
      emptyTable(byId('doc-requirement-rows'), 5, '请重新选择检查轮次')
      emptyTable(byId('doc-release-rows'), 6, '文档发布记录暂不可用')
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
