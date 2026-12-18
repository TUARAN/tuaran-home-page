'use client'

import { useMemo, useState } from 'react'
import { IconSearch } from '@tabler/icons-react'

import TransitChart from './TransitChart'
import {
  FilterChip,
  KpiTile,
  Pagination,
  PanelHeading,
  Pill,
  verdictMeta,
} from './TransitShared'
import {
  benchScatterOption,
  benchSiteOption,
} from '../../../lib/transit/transitCharts'
import {
  formatDateTime,
  formatNumber,
  formatPercent,
} from '../../../lib/transit/transitFormat'

const EMPTY_ATTEMPTS = []

export default function BenchPanel({ payload, dark = false }) {
  const attempts = payload?.attempts || EMPTY_ATTEMPTS
  const [verdict, setVerdict] = useState('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)

  const totals = useMemo(() => {
    let passed = 0
    let failed = 0
    let error = 0
    let cost = 0
    const sites = new Set()
    const models = new Set()
    for (const attempt of attempts) {
      if (attempt.verdict === 'passed') passed += 1
      else if (attempt.verdict === 'error') error += 1
      else failed += 1
      cost += Number(attempt.cost) || 0
      if (attempt.siteSlug) sites.add(attempt.siteSlug)
      if (attempt.model) models.add(attempt.model)
    }
    return { total: attempts.length, passed, failed, error, cost, sites: sites.size, models: models.size }
  }, [attempts])

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return attempts
      .filter((attempt) => {
        if (verdict !== 'all' && attempt.verdict !== verdict) return false
        if (!needle) return true
        return [attempt.siteSlug, attempt.model, attempt.task, attempt.agent]
          .filter(Boolean)
          .some((part) => String(part).toLowerCase().includes(needle))
      })
      .sort((left, right) => String(right.startedAt || '').localeCompare(String(left.startedAt || '')))
  }, [attempts, verdict, query])

  const siteOption = useMemo(() => benchSiteOption(attempts, dark), [attempts, dark])
  const scatterOption = useMemo(() => benchScatterOption(attempts, dark), [attempts, dark])

  const pageSize = 25
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const safePage = Math.min(page, pageCount - 1)
  const pageRows = rows.slice(safePage * pageSize, safePage * pageSize + pageSize)

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="评测尝试" value={formatNumber(totals.total)} hint={`${formatNumber(totals.sites)} 家站点 · ${formatNumber(totals.models)} 个模型`} />
        <KpiTile
          label="通过率"
          value={formatPercent(totals.total ? totals.passed / totals.total : null)}
          hint={`通过 ${formatNumber(totals.passed)} · 未通过 ${formatNumber(totals.failed)} · 错误 ${formatNumber(totals.error)}`}
          accent
        />
        <KpiTile label="累计成本" value={`$${totals.cost.toFixed(2)}`} hint="按快照记录币种原值相加，未做汇率换算" />
        <KpiTile label="快照生成" value={formatDateTime(payload?.generatedAt).slice(5, 16) || '—'} hint="隔离容器 CLI 编程评测" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <section className="rounded-3xl border border-[#d8ddd5] bg-white/60 p-5 dark:border-white/10 dark:bg-white/[0.03]">
          <PanelHeading
            eyebrow="By site"
            title="各站点通过 / 未通过"
            description="同一站点按全部尝试记录汇总；错误单列，不混入未通过。"
          />
          <TransitChart option={siteOption} height={280} label="编程 Bench 各站点通过、未通过与错误次数堆叠条形图" />
        </section>
        <section className="rounded-3xl border border-[#d8ddd5] bg-white/60 p-5 dark:border-white/10 dark:bg-white/[0.03]">
          <PanelHeading
            eyebrow="Cost × speed"
            title="成本与输出速度"
            description="每点一次尝试；横轴输出 TPS、纵轴单次成本均为对数刻度，颜色区分判定结果。"
          />
          <TransitChart option={scatterOption} height={300} label="编程 Bench 单次成本与输出速度散点图" />
        </section>
      </div>

      <section className="overflow-hidden rounded-3xl border border-[#d8ddd5] bg-white/60 dark:border-white/10 dark:bg-white/[0.03]">
        <div className="border-b border-[#d8ddd5] px-5 py-4 dark:border-white/10">
          <PanelHeading
            eyebrow="Attempt detail"
            title={`${rows.length} 条尝试记录`}
            description="Bench 结果只对应固定题库版本与执行环境，不代表日常对话质量；缺少非空成本或速度的样本保持「—」。"
            right={
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex gap-1.5" aria-label="判定筛选">
                  <FilterChip active={verdict === 'all'} onClick={() => { setVerdict('all'); setPage(0) }}>全部</FilterChip>
                  <FilterChip active={verdict === 'passed'} onClick={() => { setVerdict('passed'); setPage(0) }}>通过</FilterChip>
                  <FilterChip active={verdict === 'failed'} onClick={() => { setVerdict('failed'); setPage(0) }}>未通过</FilterChip>
                  <FilterChip active={verdict === 'error'} onClick={() => { setVerdict('error'); setPage(0) }}>错误</FilterChip>
                </div>
                <label className="flex min-h-10 w-full min-w-[200px] items-center gap-2 rounded-full border border-[#d8ddd5] bg-white px-3 text-sm dark:border-white/10 dark:bg-[#111923] sm:w-56">
                  <IconSearch size={15} aria-hidden="true" className="text-[#74807a]" />
                  <input
                    value={query}
                    onChange={(event) => { setQuery(event.target.value); setPage(0) }}
                    placeholder="搜索站点、模型或任务"
                    className="min-w-0 flex-1 border-0 bg-transparent text-[12px] text-[#15201c] outline-none placeholder:text-[#8a948e] dark:text-white"
                  />
                </label>
              </div>
            }
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#d8ddd5] bg-[#f6f8f5]/80 text-[#74807a] dark:border-white/10 dark:bg-white/[0.03] dark:text-[#8b978f]">
                {['站点', '模型', '任务', 'Agent', '判定', '成本', '输出 TPS', '用时', '开始时间'].map((label) => (
                  <th key={label} className="whitespace-nowrap px-4 py-3 font-mono text-[10px] uppercase tracking-[0.14em]">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((attempt, index) => {
                const meta = verdictMeta(attempt.verdict)
                const start = Date.parse(attempt.startedAt)
                const finish = Date.parse(attempt.finishedAt)
                const duration = Number.isFinite(start) && Number.isFinite(finish) && finish >= start ? (finish - start) / 1000 : null
                return (
                  <tr key={`${attempt.siteSlug}-${attempt.task}-${attempt.startedAt}-${index}`} className="border-b border-[#e8ece7] align-top last:border-0 hover:bg-black/[0.02] dark:border-white/[0.06] dark:hover:bg-white/[0.02]">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] font-bold text-[#15201c] dark:text-white">{attempt.siteSlug || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px]">{attempt.model}</td>
                    <td className="px-4 py-3 text-[11px] text-[#4f5b56] dark:text-[#aab5b1]">{attempt.task}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-[#69756f] dark:text-[#9ca9a3]">{attempt.agent}</td>
                    <td className="px-4 py-3"><Pill className={meta.cls}>{meta.label}</Pill></td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] tabular-nums">{attempt.cost != null ? `$${Number(attempt.cost).toFixed(4)}` : '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] tabular-nums">{attempt.outputTps != null ? formatNumber(attempt.outputTps, 1) : '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] tabular-nums">{duration != null ? `${formatNumber(duration, 1)}s` : '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-[#69756f] dark:text-[#9ca9a3]">{formatDateTime(attempt.startedAt)}</td>
                  </tr>
                )
              })}
              {!pageRows.length ? (
                <tr><td colSpan={9} className="px-4 py-10 text-center text-[12px] text-[#74807a]">没有匹配的尝试记录。</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <div className="px-5 pb-4">
          <Pagination page={safePage} pageCount={pageCount} total={rows.length} onChange={setPage} />
        </div>
      </section>
    </div>
  )
}
