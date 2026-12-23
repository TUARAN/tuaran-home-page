const element = (id) => document.getElementById(id)
const time = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  dateStyle: 'medium',
  timeStyle: 'short',
})
async function read(path, method = 'GET') {
  const response = await fetch(path, { method, redirect: 'error', signal: AbortSignal.timeout(12000) })
  if (!response.ok) throw Error()
  return response.json()
}
function show(id, row) {
  const box = element(id)
  if (!row) {
    box.textContent = '暂无巡检数据'
    return
  }
  const { started, passed, failed, total } = row
  const missing = total - passed - failed
  const stale = Date.now() - started > 135 * 60000
  const count = document.createElement('strong')
  count.textContent = passed + ' / ' + total + ' 项通过'
  count.className = stale || failed || missing ? 'warn' : 'ok'
  const stamp = document.createElement('small')
  stamp.textContent = (stale ? '数据待更新 · ' : '巡检时间 · ') + time.format(started)
  box.replaceChildren(count, failed + ' 项未通过 · ' + missing + ' 项未测', stamp)
}
async function refresh() {
  try {
    const result = await read('/api/summary')
    for (const id of ['uat', 'production']) show(id, result[id])
  } catch {
    for (const id of ['uat', 'production']) element(id).textContent = '巡检结果暂时不可用'
  }
}
refresh()
setInterval(() => {
  if (!document.hidden) refresh()
}, 300000)
read('/api/visit', 'POST')
  .then(({ pv, uv }) => {
    element('visits').textContent =
      '累计浏览量（PV）' + pv.toLocaleString() + '　累计访客（UV）' + uv.toLocaleString()
  })
  .catch(() => {
    element('visits').textContent = '累计访问量暂时不可用'
  })
