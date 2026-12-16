// Apache ECharts native funnel; stage entry widths share the same order-count scale.
export function orderFunnelOption(total, paid, { ink = '#15140f' } = {}) {
  return {
    animation: false,
    tooltip: { trigger: 'item', renderMode: 'richText', formatter: '{b}：{c} 笔', confine: true },
    series: [{
      type: 'funnel', name: '七日订单付款', sort: 'none', orient: 'vertical',
      left: 12, right: 140, top: 24, bottom: 24,
      min: 0, max: Math.max(total, 1), minSize: '0%', maxSize: '100%', gap: 8,
      funnelAlign: 'center',
      label: { show: true, position: 'right', color: ink, fontSize: 13, lineHeight: 24, formatter: '{b}\n{c} 笔' },
      labelLine: { length: 16, lineStyle: { color: '#8b8d82' } },
      itemStyle: { borderWidth: 0 },
      data: [
        { name: '创建订单', value: total, itemStyle: { color: '#668575' } },
        { name: '7 天内付款', value: paid, itemStyle: { color: '#245941' } },
      ],
    }],
  }
}
