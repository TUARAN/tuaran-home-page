'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useTheme } from 'next-themes'
import { clock, compare, duration, summarize, timeline } from '../../../lib/home/iteration.mjs'
import TransitChart from '../transit-overview/TransitChart'
import Records from './Records'
import s from './dashboard.module.css'

const metrics = [
  ['合并速度', '每日合并', '近 7 日均线', 'merged', 'average'],
  ['合并耗时', '中位数（分钟）', null, 'minutes'],
  ['Issue 进度', '新增 Issue', '关闭 Issue', 'opened', 'closed'],
  ['AI 协作', '非合并提交', '含 AI 署名', 'commits', 'ai'],
]

function chartOption(days, index, dark) {
  const [, first, second, key, line] = metrics[index]
  const ink = dark ? '#b9c6d1' : '#596775'
  const color = dark ? '#79b9ff' : '#2864bb'
  const accent = dark ? '#ffc275' : '#bd581e'
  return {
    animation: false, color: [color, accent],
    grid: { top: 18, bottom: 32, left: 8, right: 16, containLabel: true },
    tooltip: { trigger: 'axis', confine: true, renderMode: 'richText' },
    xAxis: { type: 'category', data: days.map(d => d.date), axisTick: { show: false },
      axisLine: { show: false }, axisLabel: { color: ink, hideOverlap: true, formatter: date => days.length > 100 ? date.slice(0, 7) : date.slice(5) } },
    yAxis: { type: 'value', minInterval: 1, axisLabel: { color: ink }, splitLine: { lineStyle: { color: ink, opacity: 0.16 } } },
    series: [
      { type: 'bar', name: first, barMaxWidth: 38, itemStyle: { borderRadius: [3, 3, 0, 0], opacity: 0.77 },
        data: days.map(d => key === 'minutes' && d.minutes != null ? +d.minutes.toFixed(2) : d[key]) },
      ...(line ? [{ type: 'line', name: second, showSymbol: days.length < 12, symbolSize: 6, lineStyle: { width: 2.5 },
        data: days.map(d => d[line]) }] : []),
    ],
  }
}

function change(now, before, reverse = false) {
  if (now == null || before == null) return '暂无同期样本'
  if (now === before) return '与上期持平'
  if (!before) return '上期为 0'
  const delta = (now / before - 1) * 100
  const word = reverse ? (delta < 0 ? '缩短' : '延长') : (delta < 0 ? '减少' : '增加')
  return word + ' ' + Math.abs(delta).toFixed(1) + '%'
}

export default function Dashboard({ data, snapshot }) {
  const [span, setSpan] = useState(30)
  const [metric, setMetric] = useState(0)
  const { resolvedTheme } = useTheme()
  const days = useMemo(() => timeline(data), [data])
  const { dates, current, prior } = useMemo(() => compare(days, span), [days, span])
  const complete = dates.slice(0, -1)
  const today = dates.at(-1)
  const total = summarize(days)
  const cards = [
    ['日均合并 PR', current.rate?.toFixed(1) ?? '—', '个 / 天', change(current.rate, prior?.rate), prior ? '上期日均 ' + prior.rate.toFixed(1) + ' 个' : '合并 ' + current.merged + ' 个 PR'],
    ['合并耗时中位数', ...duration(current.minutes).split(' '), change(current.minutes, prior?.minutes, true), prior ? '上期 ' + duration(prior.minutes) : '从创建到合并'],
    ['关闭 Issue', current.closed, '个', '同期新增 ' + current.opened + ' 个', '当前待处理 ' + (total.opened - total.closed) + ' 个'],
    ['AI 署名提交', current.ai, '次', '共 ' + current.commits + ' 次非合并提交', current.commits ? '占比 ' + (current.ai / current.commits * 100).toFixed(1) + '%' : '无提交'],
  ]
  return (
    <main className={s.page}>
      <header className={s.heading}>
        <div>
          <Link href="/" className={s.back}>← 首页</Link>
          <h1>分支演进</h1>
          <p>从一次提交到合入主线，追踪 AI 协作下的站点迭代速度。</p>
        </div>
        <div className={s.stamp}>数据截至 {clock(data.cutoff)} · 北京时间<br />
          今日已合并 <strong>{today.merged}</strong> 个 PR，关闭 <strong>{today.closed}</strong> 个 Issue
        </div>
      </header>
      <section className={s.panel} aria-label="迭代速度">
        <div className={s.toolbar}>
          <h2>迭代速度</h2>
          <div className={s.filters}>{[7, 30, 90, 0].map(n => (
            <button key={n} aria-pressed={span === n} onClick={() => setSpan(n)}>{n ? n + ' 天' : '全部'}</button>
          ))}</div>
        </div>
        <p className={s.caption}>{complete[0]?.date} 至 {complete.at(-1)?.date} · 合并 {current.merged} 个 PR · 完整自然日{prior && '，与前 ' + span + ' 天比较'}</p>
        <div className={s.cards} role="group" aria-label="选择指标切换走势图">
          {cards.map(([label, value, unit, note, sub], i) => (
            <button key={label} aria-pressed={i === metric} onClick={() => setMetric(i)}>
              <span>{label}</span>
              <b>{value} <small>{unit}</small></b>
              <span>{!span && i < 2 ? sub : note}</span>
              <small>{!span && i < 2 ? '全部完整记录' : sub}</small>
            </button>
          ))}
        </div>
        <div className={s.toolbar}>
          <h3>{metrics[metric][0]}走势</h3>
          <div className={s.legend}>{metrics[metric].slice(1, 3).filter(Boolean).map(name => <span key={name}>{name}</span>)}</div>
        </div>
        <TransitChart height={285} option={chartOption(complete, metric, resolvedTheme === 'dark')} label={metrics[metric][0] + '按日变化，数值见每日明细'} />
        <details className={s.daily}>
          <summary>每日明细 · {complete.length} 天</summary>
          <div className={s.scroll}><table>
            <thead><tr>{['日期', '新建 PR', '合并 PR', '耗时中位数', '新增 Issue', '关闭 Issue', 'AI 署名 / 提交'].map(h => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{[...complete].reverse().map(d => <tr key={d.date}>
              <td>{d.date}</td><td>{d.created}</td><td>{d.merged}</td><td>{duration(d.minutes)}</td><td>{d.opened}</td><td>{d.closed}</td>
              <td>{d.ai == null ? '—' : d.ai + ' / ' + d.commits}</td>
            </tr>)}</tbody>
          </table></div>
        </details>
      </section>
      <Records data={data} snapshot={snapshot} />
      <footer className={s.notes}>
        <h3>统计口径</h3>
        <p>按 GitHub 的实际合并时间计数，包含内容更新与代码改动。日均值包含零合并日，耗时中位数只统计已合并 PR。Issue 单独计数，重开后以最新状态为准。</p>
        <p>AI 署名取自 <a href={'https://github.com/TUARAN/tuaran-home-page/commit/' + data.git.sha}>Git 历史</a>中带 Codex、Cursor、Claude、Grok、Copilot 或 Gemini 联合署名的非合并提交，每次提交只计一次。署名只能说明参与，无法单独证明提速原因。</p>
        <p>公开站构建时更新。Git 统计截至 {clock(data.git.cutoff)}，缺失数据记为「—」。<a href="/data/iteration-history.json">查看原始快照 ↗</a></p>
      </footer>
    </main>
  )
}
