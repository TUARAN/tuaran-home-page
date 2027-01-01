import test from 'node:test'
import assert from 'node:assert/strict'
import * as echarts from 'echarts/core'
import { GraphChart } from 'echarts/charts'
import { SVGRenderer } from 'echarts/renderers'
import { circles } from '../../app/(admin)/admin/personal-profile/relationshipData.mjs'
import { graphOption } from '../../app/(admin)/admin/personal-profile/relationshipGraph.mjs'

echarts.use([GraphChart, SVGRenderer])

for (const [width, height] of [[240, 384], [360, 384], [720, 440]]) {
  test(`关系图在 ${width}px 下可读且每个关系都有说明`, () => {
    const chart = echarts.init(null, null, { renderer: 'svg', ssr: true, width, height })
    try {
      const option = graphOption(circles, '父母', '#222', width < 440)
      const { data, links } = option.series[0]
      assert.equal(new Set(data.map(node => node.name)).size, 17)
      assert.equal(links.length, 16)
      assert.equal(data.find(node => node.name === '父母').itemStyle.borderWidth, 2)
      for (const { name, members } of circles) {
        for (const [label, role, theme, detail] of members) {
          assert.ok(role && theme && detail)
          assert.ok(links.some(edge => edge.source === name && edge.target === label))
        }
      }
      chart.setOption(option)
      const svg = chart.renderToSVGString()
      const boxes = []
      for (const [i, node] of data.entries()) {
        assert.ok(svg.includes('>' + node.name + '</text>'))
        const [x, y] = chart.getModel().getSeriesByIndex(0).getData().getItemGraphicEl(i).transformCoordToGlobal(0, 0)
        const [w, h] = node.symbolSize
        assert.ok(x >= w/2 && x <= width-w/2 && y >= h/2 && y <= height-h/2, node.name)
        for (const b of boxes) {
          assert.ok(Math.abs(x-b.x) >= (w+b.w)/2 || Math.abs(y-b.y) >= (h+b.h)/2, node.name)
        }
        boxes.push({ x, y, w, h })
      }
    } finally {
      chart.dispose()
    }
  })
}
