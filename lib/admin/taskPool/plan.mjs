export const stages = ['收集箱', '已准备', '执行中', '待验收', '已完成', '暂停']
export const groups = ['产品开发', '工程质量', '出版创作', '知识研究', '个人档案', '创新实验']
export const effort = { 小: 2, 中: 6, 大: 14 }
export const models = ['Codex', 'Claude', 'DeepSeek', '千问', '本地模型', '脚本']
export function blank() {
  return {
    id: '',
    title: '',
    group: groups[0],
    goal: '',
    size: '小',
    priority: 2,
    model: 'Codex',
    stage: stages[0],
    auto: false,
    result: '',
    created: Date.now(),
  }
}
function validDay(day) {
  if (day === undefined || day === '') return true
  return (
    typeof day === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().startsWith(day)
  )
}
export function valid(data) {
  const str = (x, n) => typeof x === 'string' && x.length <= n
  const pct = (x) => Number.isInteger(x) && x >= 0 && x <= 100
  const tasks = data?.tasks
  return (
    Array.isArray(tasks) &&
    tasks.length <= 500 &&
    new Set(tasks.map((t) => t?.id)).size === tasks.length &&
    pct(data.reserve) &&
    data.reserve >= 10 &&
    data.reserve <= 90 &&
    models.includes(data.model) &&
    data.manual &&
    typeof data.manual === 'object' &&
    !Array.isArray(data.manual) &&
    Object.entries(data.manual).every(
      ([k, v]) =>
        models.includes(k) &&
        pct(v?.left) &&
        Number.isSafeInteger(v.reset) &&
        Number.isSafeInteger(v.at) &&
        v.reset > v.at &&
        v.reset < 8640000000000000,
    ) &&
    tasks.every(
      (t) =>
        t &&
        str(t.id, 80) &&
        /^[\w-]+$/.test(t.id) &&
        validDay(t.day) &&
        str(t.title, 160) &&
        t.title.trim() &&
        str(t.goal, 3000) &&
        str(t.result, 16000) &&
        Number.isSafeInteger(t.created) &&
        groups.includes(t.group) &&
        stages.includes(t.stage) &&
        models.includes(t.model) &&
        Object.hasOwn(effort, t.size) &&
        [1, 2, 3].includes(t.priority) &&
        typeof t.auto === 'boolean' &&
        (!t.auto || (t.model === 'Codex' && t.stage === '已准备' && t.goal.trim())) &&
        (!['已准备', '执行中'].includes(t.stage) || t.goal.trim()),
    ) &&
    JSON.stringify(data).length < 350000
  )
}
// Workload estimates in percentage points, never an actual metering guarantee.
export function schedule(data, live, now = Date.now(), unattended = false) {
  const model = unattended ? 'Codex' : data.model
  const measured = model === 'Codex' && live?.length
  const windows = measured ? live : [data.manual[model]].filter(Boolean)
  const source = measured ? 'Codex 设备快照' : '手动记录'
  const out = { source, windows, queue: [], budget: 0, reason: '' }
  if (!windows.length || (unattended && !measured)) return { ...out, reason: '缺少额度记录' }
  if (
    windows.some((w) => w.reset <= now || w.at > now + 60000 || now - w.at > (unattended ? 15 : 120) * 60000)
  )
    return { ...out, reason: '记录已过期，请更新' }
  const left = Math.min(...windows.map((w) => w.left))
  const soon = windows.some((w) => w.reset - now <= 4 * 3600000 && w.left === left)
  const budget = Math.max(0, left - data.reserve)
  const cap = Math.min(budget, soon ? 14 : left >= 80 ? 14 : left >= 50 ? 6 : 2)
  const today = new Date(now + 8 * 3600000).toISOString().slice(0, 10)
  const smallFirst = soon && left < 80
  const ready = data.tasks
    .filter(
      (t) =>
        (!t.day || t.day <= today) && t.stage === '已准备' && t.model === model && (!unattended || t.auto),
    )
    .sort(
      (a, b) =>
        b.priority - a.priority ||
        (smallFirst ? 1 : -1) * (effort[a.size] - effort[b.size]) ||
        a.created - b.created,
    )
  let rest = budget
  for (const t of ready) {
    const cost = effort[t.size]
    if (cost > cap || cost > rest) continue
    out.queue.push(t)
    rest -= cost
  }
  return {
    ...out,
    budget,
    reason: !budget
      ? '已到保留线'
      : !out.queue.length
        ? '暂无符合预算的任务'
        : smallFirst
          ? '临近重置，同优先级先做小任务'
          : left >= 80 ? '额度充足，同优先级先做大任务' : '按优先级和余量排期',
  }
}
export function prompt(t) {
  return [
    t.title,
    '项目分类 · ' + t.group,
    '交付与验收',
    t.goal,
    '完成后说明交付物、验证结果与未解决的问题。未经授权不发布、不删除、不发送消息。',
  ].join('\n')
}
