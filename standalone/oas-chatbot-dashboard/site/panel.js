window.mountMonitor = ({ uat, production, scope, origin, reasons, endpoint }) => {
  // Both environments use the same capability keys. Never fill gaps with the other line's samples.
  production = {
    ...uat,
    'OpenClaw 与芒果卡': {
      clawLive: ['基础版运行', '网关存活'],
      clawReady: ['基础版就绪', '网关报告就绪'],
      customLive: ['自定义版运行', '网关存活'],
      customReady: ['自定义版就绪', '网关报告就绪'],
      mangoVerify: ['芒果卡回调验签', '签名挑战应答一致'],
    },
    ...production,
  }
  function pendingReason(key) {
    if (['image', 'login', 'model', 'chat', 'knowledge'].includes(key)) return '该轮未接入正式 Chatbot'
    if (key === 'directModel') return '未接入正式模型直连'
    if (['sandbox', 'release', 'disk', 'volume'].includes(key)) return '未接入正式资源探针'
    if (['project', 'drink', 'negative', 'custom', 'fact'].includes(key)) return '未接入独立测试记忆库'
    return '该轮无记录'
  }
  const $ = (id) => document.getElementById(id)
  let groups, items
  const labels = { ok: '通过', partial: '异常', fail: '失败', skip: '未测' }
  const interval = 7200000
  const stamp = (t) => new Date(t + 8 * 3600000).toISOString().slice(5, 16).replace('T', ' ')
  const duration = (ms) => (ms == null ? '—' : ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(1) + ' s')
  const state = (r) =>
    reasons && r?.code === 'duplicate' ? 'partial' : labels[r?.status] ? r.status : 'skip'
  const chart = window.echarts?.init($('latency'))
  let runs = [],
    slots = [],
    controller
  let lastNotice
  function notice(message, tone = '') {
    if (message === lastNotice) return
    const box = $('freshness')
    box.className = tone
    box.textContent = message
    lastNotice = message
  }

  function showLatest(now) {
    const latest = runs[0]
    if (!latest) return notice('所选范围暂无巡检记录')
    const last = runs.find((row) => row.finished)
    const stale = !last || now - last.finished > 135 * 60000
    const stalled = !latest.finished && now - latest.started > 300000
    const timing = latest.finished
      ? '全程 ' + duration(latest.finished - latest.started)
      : stalled
        ? '本轮未完成'
        : '正在执行'
    const warning = stale ? '尚无近期完整记录' : ''
    // Keep the live region and its animation untouched on identical refreshes.
    const key = [latest.started, latest.finished, timing, warning, origin(latest)].join('|')
    if (key === lastNotice) return
    const box = $('freshness')
    box.className = stale || stalled ? 'warn' : ''
    const part = (name, text) => {
      const el = document.createElement('span')
      el.className = name
      el.textContent = text
      return el
    }
    const parts = [
      part('run-label', '最近启动'),
      part('run-time', stamp(latest.started)),
      part('run-source', origin(latest)),
      part('run-duration', timing),
    ]
    if (warning) parts.push(part('run-warning', warning))
    box.replaceChildren(...parts)
    lastNotice = key
  }

  function switchEnvironment() {
    const prod = $('environment').value === 'production'
    groups = prod ? production : uat
    items = Object.assign({}, ...Object.values(groups))
    $('scope').textContent = scope(prod)
    $('production-review').hidden = !prod
    $('metric').replaceChildren(...Object.entries(items).map(([key, [name]]) => new Option(name, key)))
    $('metric').value = prod ? 'clawReady' : 'model'
    runs = []
    slots = []
    $('round').replaceChildren()
    notice('正在读取最近一轮…')
    draw()
    plot()
    return load()
  }
  function plot() {
    const key = $('metric').value
    const data = slots.map((r) => r?.report[key]?.ms ?? null)
    const nums = data.filter((x) => x !== null)
    const ink = getComputedStyle(document.body).getPropertyValue('--muted').trim()
    $('timing').textContent = nums.length
      ? '含失败请求 · ' +
        nums.length +
        ' 次有计时 · 最短 ' +
        duration(Math.min(...nums)) +
        ' · 最长 ' +
        duration(Math.max(...nums))
      : '所选时间内暂无计时'
    chart?.setOption({
      aria: { enabled: true },
      color: ['#2799a1'],
      grid: { top: 24, bottom: 32, left: 65, right: 26 },
      tooltip: { renderMode: 'richText', trigger: 'axis', valueFormatter: duration },
      xAxis: {
        type: 'category',
        data: slots.map((r) => stamp(r.started)),
        axisLabel: { color: ink, hideOverlap: true },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: ink, formatter: duration },
        splitLine: { lineStyle: { color: ink, opacity: 0.15 } },
      },
      series: [
        { type: 'line', data, symbolSize: 7, showSymbol: nums.length < 60, areaStyle: { opacity: 0.08 } },
      ],
    })
  }
  function showSamples() {
    const box = $('eval-samples')
    if (!box) return
    const prod = groups === production
    const keys = ['chat', 'project', 'negative', 'knowledge', 'sandbox', 'disk']
    const period = { 24: '24 小时', 168: '7 天', 720: '30 天' }[$('hours').value]
    if (!runs.length) {
      box.textContent = '所选范围暂无可统计的巡检记录'
      return
    }
    const samples = keys.map((key) => {
      const results = runs.map((row) => state(row.report[key]))
      const passed = results.filter((s) => s === 'ok').length
      const tested = results.filter((s) => s !== 'skip').length
      const ratio = tested ? passed + ' / ' + tested : '未测'
      return (
        '<div><span>' +
        items[key][0] +
        '</span><strong>' +
        ratio +
        '</strong><span>未测 ' +
        (runs.length - tested) +
        ' 轮</span></div>'
      )
    })
    box.innerHTML =
      '<h3>' +
      (prod ? '正式环境' : '测试环境') +
      ' · 近 ' +
      period +
      ' · 通过轮次 / 已测轮次</h3><div class="eval-counts">' +
      samples.join('') +
      '</div><p>随上方环境和历史范围更新。异常不计通过，未测不计入分母。以下专项进度为人工核对记录。</p>'
  }
  function draw() {
    showSamples()
    const run = runs.find((x) => x.started === Number($('round').value)) || runs[0]
    const counts = { ok: 0, fail: 0, partial: 0, skip: 0 }
    const groupsHtml = Object.entries(groups)
      .map(([group, keys]) => {
        const rows = Object.keys(keys)
          .map((key) => {
            const [name, pass] = items[key],
              r = run?.report[key],
              status = state(r)
            counts[status]++
            const code = r?.code
            let msg = !reasons
              ? status === 'ok'
                ? pass
                : status === 'skip'
                  ? '未执行或无记录'
                  : '请登录查看详情'
              : reasons[code] ||
                (/^http[45]\d\d$/.test(code)
                  ? 'HTTP ' + code.slice(4)
                  : status === 'ok' || key === 'volume'
                    ? pass
                    : status === 'skip'
                      ? '无结果或前置步骤未通过'
                      : '未通过')
            if (groups === production && run && !r) msg = pendingReason(key)
            const bars = slots
              .slice(-60)
              .map((s) => {
                const st = state(s.report[key])
                return (
                  '<i class="' +
                  st +
                  (s === run ? ' selected' : '') +
                  '" title="' +
                  stamp(s.started) +
                  ' ' +
                  (s.gap ? '无记录' : labels[st]) +
                  '"></i>'
                )
              })
              .join('')
            return (
              '<div class="probe"><strong>' +
              name +
              '</strong><b class="' +
              status +
              '">' +
              labels[status] +
              '</b><div class="strip" aria-hidden="true">' +
              bars +
              '</div><time>' +
              duration(r?.ms) +
              '</time><small>' +
              msg +
              '</small></div>'
            )
          })
          .join('')
        return '<h3>' + group + '</h3>' + rows
      })
      .join('')
    $('stats').innerHTML = Object.entries(labels)
      .map(
        ([k, v]) =>
          '<section><small>所选轮次 · ' +
          v +
          '</small><strong class="' +
          k +
          '">' +
          (run ? counts[k] : '—') +
          '</strong></section>',
      )
      .join('')
    $('matrix').innerHTML = groupsHtml
    $('coverage').textContent =
      '最近 ' +
      slots.slice(-60).length +
      ' 个时段，从左到右 · 范围内共 ' +
      runs.length +
      ' 次记录，' +
      slots.filter((r) => r.gap).length +
      ' 个时段无记录（含启用前） · 灰色表示未测或无记录'
  }
  async function load() {
    controller?.abort()
    controller = new AbortController()
    const { signal } = controller
    const selected = $('round').selectedIndex > 0 ? $('round').value : null
    try {
      const hours = Number($('hours').value)
      const environment = $('environment').value || 'uat'
      const response = await fetch(endpoint + '?hours=' + hours + '&environment=' + environment, {
        cache: 'no-store',
        signal,
      })
      if (response.status === 401 && reasons) {
        location.replace('/login')
        return
      }
      if (!response.ok) throw Error()
      const rows = await response.json()
      if (signal.aborted) return
      runs = rows
      const now = Date.now()
      showLatest(now)
      slots = []
      const bySlot = new Map()
      for (const row of runs.slice().reverse()) {
        const h = Math.floor(row.started / interval)
        if (!bySlot.has(h)) bySlot.set(h, [])
        bySlot.get(h).push(row)
      }
      for (let i = hours / 2 - 1; i >= 0; i--) {
        const h = Math.floor(now / interval) - i
        slots.push(...(bySlot.get(h) || [{ gap: true, started: h * interval, report: {} }]))
      }
      $('round').replaceChildren(
        ...runs.map(
          (r) =>
            new Option(stamp(r.started) + ' · ' + origin(r) + (r.finished ? '' : ' · 未完成'), r.started),
        ),
      )
      if (selected && runs.some((r) => String(r.started) === selected)) $('round').value = selected
      draw()
      plot()
    } catch {
      if (signal.aborted) return
      notice('巡检记录读取失败，已显示的结果可能过期。请刷新重试。', 'warn')
    }
  }
  $('legend').innerHTML +=
    '　' +
    Object.entries(labels)
      .map(([k, v]) => '<span><i class="dot ' + k + '"></i>' + v + '</span>')
      .join('')
  $('round').onchange = draw
  $('metric').onchange = plot
  $('hours').onchange = $('reload').onclick = load
  window.addEventListener('resize', () => chart?.resize())
  $('environment').onchange = switchEnvironment
  switchEnvironment()
  setInterval(load, 60000)
}
