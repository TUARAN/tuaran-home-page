'use client'

import * as echarts from 'echarts/core'
import { BarChart, LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

echarts.use([BarChart, LineChart, GridComponent, LegendComponent, TooltipComponent, SVGRenderer])

const moneyFormat = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function money(value) {
  return moneyFormat.format(value || 0)
}

function cssColor(name, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}

function Chart({ option, label }) {
  const ref = useRef(null)
  useEffect(() => {
    if (!ref.current || !option) return undefined
    const chart = echarts.init(ref.current, null, { renderer: 'svg' })
    chart.setOption(option)
    const onResize = () => chart.resize()
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      chart.dispose()
    }
  }, [option])
  return <div ref={ref} role="img" aria-label={label} className="h-72 w-full" />
}

function yearBarOption(summary) {
  const ink = cssColor('--admin-ink', '#15140f')
  const muted = cssColor('--admin-muted', '#8b8d82')
  const line = cssColor('--admin-line', '#e6e7df')
  return {
    animation: false,
    color: ['#376552', '#b56a2b'],
    tooltip: { trigger: 'axis', valueFormatter: (value) => money(value) },
    legend: { textStyle: { color: muted, fontSize: 12 }, bottom: 0 },
    grid: { left: 64, right: 16, top: 16, bottom: 48 },
    xAxis: {
      type: 'category',
      data: summary.years.map((row) => row.year),
      axisLabel: { color: muted },
      axisLine: { lineStyle: { color: line } },
    },
    yAxis: {
      type: 'value',
      axisLabel: { color: muted, formatter: (value) => `${Math.round(value / 10000)}万` },
      splitLine: { lineStyle: { color: line } },
    },
    series: [
      { name: '月薪应发', type: 'bar', stack: 'gross', data: summary.years.map((row) => row.monthly.gross) },
      { name: '额外应发', type: 'bar', stack: 'gross', data: summary.years.map((row) => row.extra.gross) },
    ],
    textStyle: { color: ink },
  }
}

function trendOption(summary) {
  const muted = cssColor('--admin-muted', '#8b8d82')
  const line = cssColor('--admin-line', '#e6e7df')
  return {
    animation: false,
    color: ['#376552'],
    tooltip: {
      trigger: 'axis',
      formatter(params) {
        const item = params[0]
        const point = summary.monthly[item.dataIndex]
        return `${point.period} ${point.type}<br/>实发 ${money(point.net)}<br/>应发 ${money(point.gross)}`
      },
    },
    grid: { left: 64, right: 16, top: 16, bottom: 48 },
    xAxis: {
      type: 'category',
      data: summary.monthly.map((point) => point.period),
      axisLabel: { color: muted, interval: 5, rotate: 40 },
      axisLine: { lineStyle: { color: line } },
    },
    yAxis: {
      type: 'value',
      axisLabel: { color: muted },
      splitLine: { lineStyle: { color: line } },
    },
    series: [{ name: '月薪实发', type: 'line', showSymbol: false, data: summary.monthly.map((point) => point.net) }],
  }
}

function Metric({ label, value, hint }) {
  return (
    <div className="rounded-xl border border-[#e6e7df] px-3 py-3 dark:border-[#1b2430]">
      <p className="mb-1 text-[12px] text-[#8b8d82]">{label}</p>
      <p className="mb-0 font-serif text-[1.25rem] text-[#15140f] dark:text-gray-100">{value}</p>
      {hint ? <p className="mb-0 mt-1 text-[12px] leading-5 text-[#5f6158] dark:text-gray-400">{hint}</p> : null}
    </div>
  )
}

export default function PayrollTrend() {
  const [state, setState] = useState({ status: 'loading' })

  useEffect(() => {
    let cancel = false
    fetch('/api/admin/payroll-ledger', { cache: 'no-store' })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}))
        if (cancel) return
        if (response.status === 503) setState({ status: 'unavailable' })
        else if (!response.ok) setState({ status: 'error' })
        else if (body.empty) setState({ status: 'empty' })
        else setState({ status: 'ready', summary: body.summary })
      })
      .catch(() => {
        if (!cancel) setState({ status: 'error' })
      })
    return () => {
      cancel = true
    }
  }, [])

  const summary = state.summary
  const latest = summary?.monthly.at(-1)

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <p className="mb-1 font-mono text-[11px] tracking-wide text-[#8b8d82]">个人密文 · 工作汇报</p>
      <h1 className="font-serif text-[1.7rem] font-semibold tracking-[-0.02em] text-[#15140f] dark:text-gray-100">薪资走势</h1>
      <p className="mt-2 max-w-2xl text-[13px] leading-6 text-[#5f6158] dark:text-gray-400">
        数字来自整理后的工资单 JSON，只从私有存储读取。月薪走势不含多次发薪。柱状图把年度应发拆成月薪和额外发放。
      </p>
      <div className="mt-3 flex gap-4 text-[13px]">
        <Link href="/admin/contract-renewal" className="text-[#376552] underline-offset-4 hover:underline dark:text-[#9dceb8]">工作汇报</Link>
        <Link href="/admin/tony-scrape" className="text-[#376552] underline-offset-4 hover:underline dark:text-[#9dceb8]">抓取任务</Link>
      </div>

      {state.status === 'loading' ? <p className="mt-8 text-[13px] text-[#8b8d82]">正在读取私有台账。</p> : null}
      {state.status === 'unavailable' ? <p className="mt-8 text-[13px] text-[#5f6158]">这台环境没有私有文档存储，看板读不到台账。</p> : null}
      {state.status === 'empty' ? <p className="mt-8 text-[13px] leading-6 text-[#5f6158]">私有台账还没有放进存储。对象放到私有文档桶之后，这里才会有图。</p> : null}
      {state.status === 'error' ? <p className="mt-8 text-[13px] leading-6 text-[#5f6158]">台账读失败。私有对象还在，但内容对不上约定的格式。</p> : null}

      {state.status === 'ready' && summary ? (
        <div className="mt-6 space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric label="覆盖" value={`${summary.span.from} – ${summary.span.to}`} hint={`${summary.org}${summary.division ? ` / ${summary.division}` : ''}`} />
            <Metric label="笔数" value={String(summary.counts.slips)} hint={`月薪 ${summary.counts.monthly} · 额外 ${summary.counts.extra}`} />
            <Metric label="最近一月实发" value={latest ? money(latest.net) : '—'} hint={latest ? `${latest.period} ${latest.type}` : ''} />
            <Metric
              label="台账应发"
              value={money(summary.totals.gross)}
              hint={summary.unsplit?.periods?.length
                ? `${summary.unsplit.periods.join('、')} 合计 ${money(summary.screenDelta?.gross)}`
                : summary.screenDelta ? `画面汇总还多 ${money(summary.screenDelta.gross)}` : '画面上没有汇总行'}
            />
          </div>

          <section className="rounded-xl border border-[#e6e7df] px-3 py-4 dark:border-[#1b2430]">
            <h2 className="mb-2 px-1 font-serif text-[1.05rem] text-[#15140f] dark:text-gray-100">年度应发</h2>
            <Chart option={yearBarOption(summary)} label="年度应发柱状图，月薪与额外发放分色" />
          </section>

          <section className="rounded-xl border border-[#e6e7df] px-3 py-4 dark:border-[#1b2430]">
            <h2 className="mb-2 px-1 font-serif text-[1.05rem] text-[#15140f] dark:text-gray-100">月薪实发</h2>
            <Chart option={trendOption(summary)} label="月薪实发走势" />
          </section>

          <section className="overflow-x-auto">
            <table className="w-full min-w-[36rem] border-collapse text-left text-[13px]">
              <caption className="mb-2 text-left font-serif text-[1.05rem] text-[#15140f] dark:text-gray-100">分年对照</caption>
              <thead className="text-[#8b8d82]">
                <tr>
                  <th className="py-2 pr-3 font-normal">年</th>
                  <th className="py-2 pr-3 text-right font-normal">笔数</th>
                  <th className="py-2 pr-3 text-right font-normal">月薪应发</th>
                  <th className="py-2 pr-3 text-right font-normal">额外应发</th>
                  <th className="py-2 pr-3 text-right font-normal">实发</th>
                  <th className="py-2 text-right font-normal">差额</th>
                </tr>
              </thead>
              <tbody>
                {summary.years.map((row) => (
                  <tr key={row.year} className="border-t border-[#e6e7df] dark:border-[#1b2430]">
                    <td className="py-2 pr-3 text-[#15140f] dark:text-gray-100">{row.year}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{row.all.count}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{money(row.monthly.gross)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{money(row.extra.gross)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{money(row.all.net)}</td>
                    <td className="py-2 text-right tabular-nums">{money(row.all.gap)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="space-y-2 text-[13px] leading-6 text-[#5f6158] dark:text-gray-400">
            {summary.units.length ? (
              <p className="mb-0">科室：{summary.units.map((span) => `${span.from} 至 ${span.to} ${span.unit}`).join('；')}。</p>
            ) : null}
            {summary.alternates.map((row) => (
              <p key={`${row.period}-alt`} className="mb-0">
                {row.period} {row.type} 有两组成立的读数。另一组扣款差 {money(row.deductionDelta)}，实发差 {money(row.netDelta)}。图和合计用第一组。
              </p>
            ))}
            {summary.filled.map((row) => (
              <p key={`${row.period}-filled`} className="mb-0">{row.period} {row.type} 的实发格是空的，按当月差额补上，不是从画面读到的。</p>
            ))}
            {summary.gaps.filter((row) => Math.round(row.gap * 100) !== 300).map((row) => (
              <p key={`${row.period}-${row.type}-gap`} className="mb-0">{row.period} {row.type} 的差额是 {money(row.gap)}。</p>
            ))}
            {summary.extra.filter((row) => row.note).map((row) => (
              <p key={`${row.period}-note`} className="mb-0">{row.period} {row.type}：{row.note}</p>
            ))}
            {summary.screenDelta ? (
              <p className="mb-0">
                画面汇总比这份台账多出应发 {money(summary.screenDelta.gross)}、扣款 {money(summary.screenDelta.deduction)}、第3列 {money(summary.screenDelta.third)}、实发 {money(summary.screenDelta.net)}。
                {Math.round((summary.screenDelta.gross - summary.screenDelta.deduction - summary.screenDelta.net) * 100) === 0 ? '这段本身差额为 0。' : ''}
                {summary.unsplit?.periods?.length
                  ? `这是 ${summary.unsplit.periods.join(' 和 ')} 的${summary.unsplit.type || '月薪'}合计，画面没有把两个月拆开。${summary.unsplit.note ? ` ${summary.unsplit.note}` : ''}`
                  : '月份在台账起点之前，没有逐笔补上。'}
              </p>
            ) : null}
          </section>
        </div>
      ) : null}
    </div>
  )
}
