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
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
function el(tag, text) {
  const n = document.createElement(tag)
  n.textContent = text
  return n
}
function render(root, runs) {
  root.replaceChildren()
  if (!runs.length) {
    root.textContent = '尚无检查记录'
    return
  }
  const age = Date.now() - runs[0].started
  if (age > 150 * 60000) root.append(el('strong', '超过 2 小时 30 分钟未收到新记录，请检查任务运行状态。'))
  for (const [i, run] of runs.entries()) {
    const d = document.createElement('details')
    d.open = i === 0
    const pair = [
      ['业务问答', run.biz],
      ['玩法', run.play],
    ]
    d.append(
      el(
        'summary',
        time.format(run.started) +
          '　' +
          pair.map(([title, row]) => title + ' · ' + labels[row.state]).join('　'),
      ),
    )
    for (const [title, row] of pair) {
      const info = row.version
        ? [
            row.count + ' 条',
            row.covers + ' 张通用封面',
            '新增 ' + row.added,
            '修改 ' + row.edited,
            '删除 ' + row.removed,
            '快照 ' + row.version.slice(0, 8),
          ]
        : []
      if (row.reason) info.push(reasons[row.reason])
      d.append(el('p', title + ' · ' + info.join('　')))
      if (row.changes?.length) d.append(el('p', row.changes.join('；')))
    }
    root.append(d)
  }
}
async function refresh() {
  const root = document.getElementById('doc-check-log')
  if (!root || root.closest('[hidden]')) return
  try {
    const res = await fetch('/api/doc-checks', { cache: 'no-store', redirect: 'error' })
    if (!res.ok) throw Error()
    render(root, await res.json())
  } catch {
    root.textContent = '同步记录暂不可用，请刷新或重新登录。'
  }
}
refresh()
window.addEventListener('hashchange', refresh)
setInterval(() => {
  if (!document.hidden) refresh()
}, 300000)
