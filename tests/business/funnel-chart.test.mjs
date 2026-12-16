import test from 'node:test'
import assert from 'node:assert/strict'
import * as echarts from 'echarts/core'
import { FunnelChart } from 'echarts/charts'
import { SVGRenderer } from 'echarts/renderers'
import { orderFunnelOption } from '../../lib/business/funnelChart.mjs'

echarts.use([FunnelChart, SVGRenderer])
for (const [total, paid] of [[17, 2], [17, 0], [17, 17], [0, 0]]) {
  for (const width of [300, 720]) {
    test(`native funnel renders ${total} → ${paid} at ${width}px without inflating stage widths`, () => {
      const chart = echarts.init(null, null, { renderer: 'svg', ssr: true, width, height: 320 })
      try {
        const option = orderFunnelOption(total, paid)
        // Tooltip is exercised in the browser; this test verifies SVG layout and scale.
        delete option.tooltip
        chart.setOption(option)
        const data = chart.getModel().getSeriesByIndex(0).getData()
        const entryWidth = i => {
          const points = data.getItemLayout(i).points
          return points[1][0] - points[0][0]
        }
        assert.equal(data.get('value', 0), total)
        assert.equal(data.get('value', 1), paid)
        if (total) assert.ok(Math.abs(entryWidth(1) / entryWidth(0) - paid / total) < 1e-9)
        else assert.equal(entryWidth(0), 0)
        const svg = chart.renderToSVGString()
        assert.match(svg, /创建订单/)
        assert.match(svg, /7 天内付款/)
        assert.doesNotMatch(svg, /NaN|Infinity/)
      } finally { chart.dispose() }
    })
  }
}
