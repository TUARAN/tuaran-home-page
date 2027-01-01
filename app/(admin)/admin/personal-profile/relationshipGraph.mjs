export function graphOption(circles, selected, ink, compact) {
  const data = []
  const links = []
  function node(name, x, y, color, size, parent) {
    const active = selected === name
    data.push({
      name, x, y, symbol: 'roundRect', symbolSize: size,
      itemStyle: { color, borderWidth: active ? 2 : 0, borderColor: ink },
      label: { show: true, color: '#fff', fontSize: compact ? 11 : 13, fontWeight: 600 },
    })
    if (parent) links.push({ source: parent, target: name, lineStyle: {
      color, opacity: active ? 1 : 0.46, width: active ? 3 : 1.5,
    } })
  }
  node('我', 0, 0, '#48513a', [46, 42])
  circles.forEach(({ name, color, members }, i) => {
    const side = i % 2 ? 1 : -1
    const row = i < 2 ? -1 : 1
    node(name, side * 0.46, row * 0.48, color, compact ? [42, 32] : [58, 36], '我')
    members.forEach(([label], index) => {
      const [x, y] = [[0.43, 1], [1, 0.72], [1, 0.16]][index]
      node(label, side * x, row * y, color, compact ? [62, 32] : [82, 36], name)
    })
  })
  const inset = compact ? 34 : 46
  return {
    animation: false,
    series: [{ type: 'graph', layout: 'none', left: inset, right: inset, top: 28, bottom: 28,
      data, links, emphasis: { focus: 'adjacency', scale: false } }],
  }
}
