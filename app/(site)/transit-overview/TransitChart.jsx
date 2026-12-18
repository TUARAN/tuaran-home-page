'use client'

import { useEffect, useRef, useState } from 'react'

let echartsLoader = null

function loadEcharts() {
  if (!echartsLoader) {
    echartsLoader = Promise.all([
      import('echarts/core'),
      import('echarts/charts'),
      import('echarts/components'),
      import('echarts/renderers'),
    ]).then(([core, charts, components, renderers]) => {
      core.use([
        charts.BarChart,
        charts.LineChart,
        charts.ScatterChart,
        components.GridComponent,
        components.TooltipComponent,
        components.LegendComponent,
        renderers.CanvasRenderer,
      ])
      return core
    })
  }
  return echartsLoader
}

export default function TransitChart({ option, height = 320, label, className = '' }) {
  const containerRef = useRef(null)
  const chartRef = useRef(null)
  const optionRef = useRef(option)
  const [failed, setFailed] = useState(false)
  optionRef.current = option

  useEffect(() => {
    let cancelled = false
    let observer = null
    loadEcharts()
      .then((echarts) => {
        if (cancelled || !containerRef.current) return
        const chart = echarts.init(containerRef.current, null, { renderer: 'canvas' })
        chartRef.current = chart
        if (optionRef.current) chart.setOption(optionRef.current, true)
        observer = new ResizeObserver(() => chart.resize())
        observer.observe(containerRef.current)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
      observer?.disconnect()
      chartRef.current?.dispose()
      chartRef.current = null
    }
  }, [])

  useEffect(() => {
    if (chartRef.current && option) chartRef.current.setOption(option, true)
  }, [option])

  if (failed) {
    return (
      <p
        className={`flex items-center justify-center rounded-2xl border border-dashed border-[#d8ddd5] bg-white/40 px-4 text-center text-[12px] leading-6 text-[#69756f] dark:border-white/10 dark:bg-white/[0.02] dark:text-[#9ca9a3] ${className}`}
        style={{ height }}
      >
        图表资源加载失败，数据表仍可读取。
      </p>
    )
  }

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={label}
      className={`w-full ${className}`}
      style={{ height }}
    />
  )
}
