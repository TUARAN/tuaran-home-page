;(() => {
  const $ = (id) => document.getElementById(id)
  const uat = {
    应用与模型: {
      image: ['镜像运行', '健康检查通过'],
      login: ['应用登录', '会话已建立'],
      directModel: ['GLM-5.3 直连', '独立凭证验证通过'],
      model: ['Chatbot 模型调试', '应用返回有效内容'],
      chat: ['对话查记忆', '命中项目代号'],
      knowledge: ['知识库', '命中发布前测试要求'],
    },
    沙箱与存储: {
      sandbox: ['沙箱运行', '执行及文件往返一致'],
      release: ['沙箱释放', '已确认销毁'],
      disk: ['网络磁盘', '可列出空间'],
      volume: ['本地持久卷', '未接入挂载探针'],
    },
    记忆质量: {
      project: ['项目代号召回', '命中项目代号'],
      drink: ['语义召回', '命中饮品偏好'],
      negative: ['无关问题过滤', '未召回无关记录'],
      custom: ['自定义记忆覆盖', '原 ID 更新并清理'],
      fact: ['事实记忆覆盖', '原 ID 更新并清理'],
    },
  }
  const production = {
    正式站公开入口: {
      portal: ['平台首页', '返回智能体平台 HTML'],
      script: ['主脚本', '同源 JavaScript 文件可读取'],
      style: ['样式表', '同源 CSS 文件可读取'],
    },
  }
  let groups, items
  const reasons = {
    redirect: '已拒绝服务重定向',
    auth: '上游鉴权失败 · 401',
    dns: '握手失败 · 域名解析',
    network: '网络或响应异常',
    tls: 'TLS 连接失败',
    timeout: '请求超时',
    unexpected: '返回值不符合预期',
    rpc: 'MCP 协议异常',
    tool: '工具调用失败',
    pending: '未在等待期内验证更新',
    cleanup: '释放或清理未确认',
    stale: '发现残留或记录过多，已暂停写入',
    missing: '缺少配置',
    nohit: '未命中基准',
    irrelevant: '返回了无关记忆',
    duplicate: '已命中，存在重复',
    empty: '没有有效内容',
  }
  const labels = { ok: '通过', partial: '异常', fail: '失败', skip: '未测' }
  const interval = 7200000
  const stamp = (t) => new Date(t + 8 * 3600000).toISOString().slice(5, 16).replace('T', ' ')
  const origin = (r) => r.source === 'local' ? '本地首测' : 'Mac 本地'
  const duration = (ms) => (ms == null ? '—' : ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(1) + ' s')
  const state = (r) => (r?.code === 'duplicate' ? 'partial' : labels[r?.status] ? r.status : 'skip')
  const chart = window.echarts?.init($('latency'))
  let runs = [],
    slots = [],
    controller
  function switchEnvironment() {
    const prod = $('environment').value === 'production'
    groups = prod ? production : uat
    items = Object.assign({}, ...Object.values(groups))
    $('scope').textContent = prod
      ? '正式环境 · oas.139.com · 每两小时第 5 分钟检查入口资源。登录及业务能力未测。'
      : '测试环境 UAT · 每两小时整点检查 Chatbot 和配套服务。'
    $('metric').replaceChildren(...Object.entries(items).map(([key, [name]]) => new Option(name, key)))
    $('metric').value = prod ? 'portal' : 'model'
    runs = []
    slots = []
    $('round').replaceChildren()
    $('freshness').textContent = '正在读取最近一轮…'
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
      tooltip: { trigger: 'axis', valueFormatter: duration },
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
  function draw() {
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
            const msg =
              reasons[code] ||
              (/^http[45]\d\d$/.test(code)
                ? 'HTTP ' + code.slice(4)
                : status === 'ok' || key === 'volume'
                  ? pass
                  : status === 'skip'
                    ? '无结果或前置步骤未通过'
                    : '未通过')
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
      const response = await fetch('/api/history?hours=' + hours + '&environment=' + environment, {
        cache: 'no-store', signal,
      })
      if (response.status === 401) {
        location.replace('/login')
        return
      }
      if (!response.ok) throw Error()
      const rows = await response.json()
      if (signal.aborted) return
      runs = rows
      const now = Date.now(),
        latest = runs[0],
        last = runs.find((x) => x.finished)
      $('freshness').className = !last || now - last.finished > 135 * 60000 ? 'warn' : ''
      $('freshness').textContent = latest
        ? '最近启动 ' +
          stamp(latest.started) +
          ' · ' +
          origin(latest) +
          (latest.finished
            ? ' · 全程 ' + duration(latest.finished - latest.started)
            : now - latest.started > 300000
              ? ' · 本轮未完成'
              : ' · 正在执行') +
          ($('freshness').className ? ' · 尚无近期完整记录' : '')
        : '所选范围暂无巡检记录'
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
      $('freshness').className = 'warn'
      $('freshness').textContent = '巡检记录读取失败，已显示的结果可能过期。请刷新重试。'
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
})()
