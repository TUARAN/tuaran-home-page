import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { GraphChart } from 'echarts/charts'
import { SVGRenderer } from 'echarts/renderers'
import { graphOption } from './relationshipGraph.mjs'

echarts.use([GraphChart, SVGRenderer])

export default function RelationshipChart({ circles, selected, select }) {
  const ref = useRef(null)
  useEffect(() => {
    const element = ref.current
    const chart = echarts.init(element, null, { renderer: 'svg' })
    const draw = () => {
      chart.resize()
      chart.setOption(graphOption(circles, selected, getComputedStyle(element).color, element.clientWidth < 440))
    }
    chart.on('click', ({ dataType, name }) => {
      if (dataType === 'node') select(name)
    })
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(element)
    return () => {
      observer.disconnect()
      chart.dispose()
    }
  }, [circles, selected, select])
  return <div ref={ref} role="img" aria-label="以我为中心的关系图，可通过查看关系菜单阅读各节点" className="h-96 w-full sm:h-[440px]" />
}
