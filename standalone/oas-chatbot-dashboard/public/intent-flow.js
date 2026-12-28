export const decisions = {
  rule: '规则直达',
  model: '模型分类',
  context: '结合上文',
  clarify: '请求澄清',
  fallback: '分类降级',
  unknown: '未记录',
}

// Aggregate adjacent stages separately. Never infer a decision from a historical route.
export function graph(rows, routes, states) {
  const nodes = new Map()
  const edges = new Map()
  const labels = { entry: { all: '进入队列' }, decision: decisions, route: routes, state: states }
  const colors = ['#60dfcb', '#91aaff', '#c4a7ff', '#60dfcb']
  for (const row of rows) {
    let previous
    for (const [depth, field] of Object.keys(labels).entries()) {
      const key = field === 'entry' ? 'all' : row[field]
      const name = field + ':' + key
      const color = key === 'unknown' ? '#8491a9'
        : ['failed', 'expired', 'interrupted', 'rejected'].includes(key) ? '#ff9488'
        : ['fallback', 'clarify', 'ask', 'waiting', 'model_retry'].includes(key) ? '#f2c375'
        : colors[depth]
      if (!nodes.has(name)) nodes.set(name, {
        name, depth, field, key, title: labels[field][key], value: 0, itemStyle: { color },
        label: { position: depth === 3 ? 'left' : 'right' },
      })
      nodes.get(name).value += row.total
      if (previous) {
        const id = previous + '/' + name
        if (!edges.has(id)) edges.set(id, { source: previous, target: name, value: 0 })
        edges.get(id).value += row.total
      }
      previous = name
    }
  }
  return { data: [...nodes.values()], links: [...edges.values()] }
}

// Match the decision → route edge, never a pair of unrelated nodes or a delivery receipt.
export function matchesTrial(links, trial) {
  return Boolean(trial && trial.decision !== 'unknown' && trial.route !== 'unknown' &&
    links.some(edge => edge.source === 'decision:' + trial.decision && edge.target === 'route:' + trial.route))
}

// Keep the page footprint independent of zoom. Dense columns scroll inside the viewport.
export function flowLayout(data, width, viewportHeight, percent = 100) {
  const counts = [0, 0, 0, 0]
  for (const item of data) counts[item.depth]++
  const rows = Math.max(...counts, 1)
  const scale = Math.max(60, Math.min(180, percent)) / 100
  const frame = Math.min(540, Math.floor(viewportHeight * 0.6), Math.max(292, rows * 25 + 72))
  const fontSize = Math.max(10, Math.round(12 * scale))
  const nodeGap = Math.max(fontSize + 4, Math.round(17 * scale))
  return {
    frame,
    width: Math.max(720, Math.round(Math.max(900, width) * scale)),
    height: Math.max(Math.round((frame - 32) * scale), rows * (nodeGap + 2) + 30),
    fontSize, nodeGap, nodeWidth: Math.round(12 * scale),
  }
}

export function flowOption({ data, links }, trial, layout = {}) {
  if (matchesTrial(links, trial)) {
    const path = ['entry:all', 'decision:' + trial.decision, 'route:' + trial.route]
    const mint = '#67e4c7'
    data = data.map(item => {
      const active = path.includes(item.name)
      return {
        ...item,
        itemStyle: active ? { color: mint, borderColor: '#baf7ed', borderWidth: 1 }
          : { ...item.itemStyle, opacity: 0.4 },
        label: { ...item.label, color: active ? mint : '#a5b1cb', fontWeight: active ? 700 : 400 },
      }
    })
    links = links.map(edge => {
      const i = path.indexOf(edge.source)
      return { ...edge, lineStyle: i >= 0 && path[i + 1] === edge.target
        ? { color: mint, opacity: 0.78 } : { opacity: 0.075 } }
    })
  }
  const node = (name) => data.find((x) => x.name === name).title
  return {
    animation: false,
    tooltip: {
      trigger: 'item', renderMode: 'richText', confine: true,
      formatter: ({ data: d }) =>
        (d.source ? node(d.source) + ' → ' + node(d.target) : d.title) + '  ' + d.value + ' 条',
    },
    series: [{
      type: 'sankey', data, links, draggable: false, nodeWidth: layout.nodeWidth ?? 12, nodeGap: layout.nodeGap ?? 17,
      top: 14, bottom: 14, left: 12, right: 12,
      lineStyle: { color: 'gradient', opacity: 0.25, curveness: 0.5 },
      emphasis: { focus: 'adjacency', lineStyle: { opacity: 0.68 } },
      label: {
        color: '#eff3ff', backgroundColor: 'rgba(20,27,44,0.9)', padding: [1,4],
        borderRadius: 4, fontSize: layout.fontSize ?? 12, formatter: ({ data: d }) => d.title + '  ' + d.value,
      },
    }],
  }
}
