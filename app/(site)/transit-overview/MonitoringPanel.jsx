'use client'

import { useMemo, useState } from 'react'
import { IconSearch } from '@tabler/icons-react'

import TransitChart from './TransitChart'
import {
  FilterChip,
  KpiTile,
  Meter,
  Pagination,
  PanelHeading,
  Sparkbars,
} from './TransitShared'
import {
  availabilityScatterOption,
  familyOfModel,
  siteAvailabilityOption,
} from '../../../lib/transit/transitCharts'
import {
  formatDateTime,
  formatLatencyMs,
  formatNumber,
  formatPercent,
} from '../../../lib/transit/transitFormat'

const EMPTY_ITEMS = []

export default function MonitoringPanel({ payload, dark = false }) {
  const items = payload?.items || EMPTY_ITEMS
  const [query, setQuery] = useState('')
  const [family, setFamily] = useState('all')
  const [page, setPage] = useState(0)

  const totals = useMemo(() => {
    let total = 0
    let passed = 0
    const sites = new Set()
    for (const item of items) {
      total += Number(item.total) || 0
      passed += Number(item.passed) || 0
      if (item.siteSlug) sites.add(item.siteSlug)
    }
    return { total, passed, channels: items.length, sites: sites.size, availability: total > 0 ? passed / total : null }
  }, [items])

  const families = useMemo(() => {
    const counts = new Map()
    for (const item of items) {
      const key = familyOfModel(item.model)
      counts.set(key, (counts.get(key) || 0) + 1)
    }
    return [...counts.entries()].sort((left, right) => right[1] - left[1])
  }, [items])

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return items
      .filter((item) => {
        if (family !== 'all' && familyOfModel(item.model) !== family) return false
        if (!needle) return true
        return [item.siteName, item.siteSlug, item.group, item.model]
          .filter(Boolean)
          .some((part) => String(part).toLowerCase().includes(needle))
      })
      .sort((left, right) => Number(right.availability ?? -1) - Number(left.availability ?? -1) || Number(right.total) - Number(left.total))
  }, [items, query, family])

  const scatterOption = useMemo(() => availabilityScatterOption(items, dark), [items, dark])
  const siteCount = useMemo(() => new Set(items.map((item) => item.siteSlug)).size, [items])
  const siteOption = useMemo(() => siteAvailabilityOption(items, dark), [items, dark])

  const pageSize = 40
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const safePage = Math.min(page, pageCount - 1)
  const pageRows = rows.slice(safePage * pageSize, safePage * pageSize + pageSize)

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="监测通道" value={formatNumber(totals.channels)} hint={`覆盖 ${formatNumber(totals.sites)} 家站点`} />
        <KpiTile label="72h 实测样本" value={formatNumber(totals.total)} hint={`已通过 ${formatNumber(totals.passed)} 次`} />
        <KpiTile label="整体通过率" value={formatPercent(totals.availability)} hint="通过次数 / 全部样本" accent />
        <KpiTile label="快照生成" value={formatDateTime(payload?.generatedAt).slice(5, 16) || '—'} hint={`统计窗口近 ${payload?.hours ?? 72} 小时`} />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-3xl border border-[#d8ddd5] bg-white/60 p-5 dark:border-white/10 dark:bg-white/[0.03]">
          <PanelHeading
            eyebrow="Availability map"
            title="可用性 × 首字延迟"
            description="每个气泡是一条监测通道；横轴为首字延迟（对数），纵轴为窗口内可用率，气泡大小代表样本量，颜色区分模型家族。"
          />
          <TransitChart option={scatterOption} height={390} label="监测通道可用率与首字延迟气泡散点图" />
        </section>
        <section className="rounded-3xl border border-[#d8ddd5] bg-white/60 p-5 dark:border-white/10 dark:bg-white/[0.03]">
          <PanelHeading
            eyebrow="By site"
            title="站点可用率排行"
            description="按站点合并全部监测通道的通过次数；颜色按可用率分档，缺样本不按零分处理。"
          />
          <TransitChart option={siteOption} height={Math.max(320, siteCount * 20 + 40)} label="各站点七十二小时实测可用率横向条形图" />
        </section>
      </div>

      <section className="overflow-hidden rounded-3xl border border-[#d8ddd5] bg-white/60 dark:border-white/10 dark:bg-white/[0.03]">
        <div className="border-b border-[#d8ddd5] px-5 py-4 dark:border-white/10">
          <PanelHeading
            eyebrow="Channel detail"
            title={`${rows.length} 条监测通道`}
            description="样本不足时不推断长期稳定性；无样本的时段留空，不按失败处理。右侧走势每根柱代表一个时间桶。"
            right={
              <label className="flex min-h-10 w-full min-w-[220px] items-center gap-2 rounded-full border border-[#d8ddd5] bg-white px-3 text-sm dark:border-white/10 dark:bg-[#111923] sm:w-64">
                <IconSearch size={15} aria-hidden="true" className="text-[#74807a]" />
                <input
                  value={query}
                  onChange={(event) => { setQuery(event.target.value); setPage(0) }}
                  placeholder="搜索站点、分组或模型"
                  className="min-w-0 flex-1 border-0 bg-transparent text-[12px] text-[#15201c] outline-none placeholder:text-[#8a948e] dark:text-white"
                />
              </label>
            }
          />
          <div className="flex gap-1.5 overflow-x-auto pb-1" aria-label="模型家族筛选">
            <FilterChip active={family === 'all'} onClick={() => { setFamily('all'); setPage(0) }}>全部 {items.length}</FilterChip>
            {families.map(([key, count]) => (
              <FilterChip key={key} active={family === key} onClick={() => { setFamily(key); setPage(0) }}>{key} {count}</FilterChip>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#d8ddd5] bg-[#f6f8f5]/80 text-[#74807a] dark:border-white/10 dark:bg-white/[0.03] dark:text-[#8b978f]">
                {['站点 / 分组', '模型', '样本', '可用率', '延迟', '首字', 'TPS', '72h 走势'].map((label) => (
                  <th key={label} className="whitespace-nowrap px-4 py-3 font-mono text-[10px] uppercase tracking-[0.14em]">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((row, index) => (
                <tr key={`${row.siteSlug}-${row.group}-${row.model}-${index}`} className="border-b border-[#e8ece7] align-top last:border-0 hover:bg-black/[0.02] dark:border-white/[0.06] dark:hover:bg-white/[0.02]">
                  <td className="max-w-[270px] px-4 py-3">
                    <p className="font-bold text-[#15201c] dark:text-white">{row.siteName || row.siteSlug}</p>
                    <p className="mt-1 text-[11px] leading-5 text-[#69756f] dark:text-[#9ca9a3]">
                      {row.group}
                      {row.multiplier != null ? <span className="ml-1 font-mono text-[10px]">×{row.multiplier}</span> : null}
                    </p>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#26332e] dark:text-[#dbe5e1]">{row.model}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] tabular-nums">{formatNumber(row.total)}</td>
                  <td className="whitespace-nowrap px-4 py-3"><Meter value={row.availability} /></td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] tabular-nums">{formatLatencyMs(row.latency)}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] tabular-nums">{formatLatencyMs(row.firstToken)}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] tabular-nums">{row.tps != null ? formatNumber(row.tps, 1) : '—'}</td>
                  <td className="whitespace-nowrap px-4 py-3"><Sparkbars series={row.series || []} /></td>
                </tr>
              ))}
              {!pageRows.length ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-[12px] text-[#74807a]">没有匹配的监测通道，换一个关键词试试。</td></tr>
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
