'use client'

import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { FunnelChart } from 'echarts/charts'
import { TooltipComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import { orderFunnelOption } from '../../../../../lib/business/funnelChart.mjs'

echarts.use([FunnelChart, TooltipComponent, SVGRenderer])

export default function OrderFunnelChart({ total, paid }) {
  const ref = useRef(null)
  useEffect(() => {
    const element = ref.current
    const ink = getComputedStyle(element).getPropertyValue('--admin-ink').trim() || '#15140f'
    const chart = echarts.init(element, null, { renderer: 'svg' })
    chart.setOption(orderFunnelOption(total, paid, { ink }))
    const observer = new ResizeObserver(() => chart.resize())
    observer.observe(element)
    return () => {
      observer.disconnect()
      chart.dispose()
    }
  }, [total, paid])

  return <div ref={ref} className="h-80 w-full" role="img" aria-label={`七日订单付款漏斗：创建订单 ${total} 笔，7 天内付款 ${paid} 笔。`} />
}
