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

export function flowOption({ data, links }) {
  const node = (name) => data.find((x) => x.name === name).title
  return {
    animation: false,
    tooltip: {
      trigger: 'item', renderMode: 'richText', confine: true,
      formatter: ({ data: d }) =>
        (d.source ? node(d.source) + ' → ' + node(d.target) : d.title) + '  ' + d.value + ' 条',
    },
    series: [{
      type: 'sankey', data, links, draggable: false, nodeWidth: 12, nodeGap: 24,
      top: 14, bottom: 14, left: 12, right: 12,
      lineStyle: { color: 'gradient', opacity: 0.25, curveness: 0.5 },
      emphasis: { focus: 'adjacency', lineStyle: { opacity: 0.68 } },
      label: {
        color: '#eff3ff', backgroundColor: 'rgba(20,27,44,0.9)', padding: [3,5],
        borderRadius: 4, fontSize: 12, formatter: ({ data: d }) => d.title + '  ' + d.value,
      },
    }],
  }
}
