'use client'

import { useMemo, useState } from 'react'
import { IconSearch } from '@tabler/icons-react'

import {
  FilterChip,
  Meter,
  NEUTRAL_TAG_CLS,
  Pagination,
  PanelHeading,
  PASS_TAG_CLS,
  Pill,
  SourceLink,
} from './TransitShared'
import { formatNumber } from '../../../lib/transit/transitFormat'

export default function DirectoryPanel({ payload }) {
  const items = useMemo(
    () => [...(payload?.items || [])].sort((left, right) => (Number(left.rank) || 9999) - (Number(right.rank) || 9999)),
    [payload],
  )
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(0)

  const measuredCount = useMemo(() => items.filter((item) => item.availability != null).length, [items])

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return items.filter((item) => {
      if (status === 'measured' && item.availability == null) return false
      if (status === 'pending' && item.availability != null) return false
      if (!needle) return true
      return [item.slug, item.name, item.domain]
        .filter(Boolean)
        .some((part) => String(part).toLowerCase().includes(needle))
    })
  }, [items, query, status])

  const pageSize = 40
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const safePage = Math.min(page, pageCount - 1)
  const pageRows = rows.slice(safePage * pageSize, safePage * pageSize + pageSize)
  const measuredPct = items.length ? (measuredCount / items.length) * 100 : 0

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-[#d8ddd5] bg-white/60 p-5 dark:border-white/10 dark:bg-white/[0.03]">
        <PanelHeading
          eyebrow="Directory"
          title={`${formatNumber(payload?.total ?? items.length)} 家收录目录`}
          description="目录条目只有公开基础资料；其中带可用率的是有实测样本的条目，其余为未纳入监测或暂无样本，不按零分或故障处理。"
        />
        <div className="grid gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] md:items-end">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#e0e5df] bg-white/50 px-4 py-3 dark:border-white/10 dark:bg-white/[0.03]">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#74807a] dark:text-[#8b978f]">目录总量</p>
              <p className="mt-1 text-xl font-black tabular-nums">{formatNumber(payload?.total ?? items.length)}</p>
            </div>
            <div className="rounded-2xl border border-[#e0e5df] bg-white/50 px-4 py-3 dark:border-white/10 dark:bg-white/[0.03]">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#74807a] dark:text-[#8b978f]">有实测样本</p>
              <p className="mt-1 text-xl font-black tabular-nums text-[#216e61] dark:text-[#6bcbbb]">{formatNumber(measuredCount)}</p>
            </div>
            <div className="rounded-2xl border border-[#e0e5df] bg-white/50 px-4 py-3 dark:border-white/10 dark:bg-white/[0.03]">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#74807a] dark:text-[#8b978f]">仅基础目录</p>
              <p className="mt-1 text-xl font-black tabular-nums">{formatNumber(items.length - measuredCount)}</p>
            </div>
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] text-[#74807a] dark:text-[#8b978f]">
              <span>实测覆盖</span>
              <span>{formatNumber(measuredCount)} / {formatNumber(items.length)}（{measuredPct.toFixed(1)}%）</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/10" aria-hidden="true">
              <div className="h-full rounded-full bg-[#216e61] dark:bg-[#6bcbbb]" style={{ width: `${measuredPct}%` }} />
            </div>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-3xl border border-[#d8ddd5] bg-white/60 dark:border-white/10 dark:bg-white/[0.03]">
        <div className="border-b border-[#d8ddd5] px-5 py-4 dark:border-white/10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5" aria-label="目录状态筛选">
              <FilterChip active={status === 'all'} onClick={() => { setStatus('all'); setPage(0) }}>全部 {items.length}</FilterChip>
              <FilterChip active={status === 'measured'} onClick={() => { setStatus('measured'); setPage(0) }}>有实测 {measuredCount}</FilterChip>
              <FilterChip active={status === 'pending'} onClick={() => { setStatus('pending'); setPage(0) }}>待测 {items.length - measuredCount}</FilterChip>
            </div>
            <label className="flex min-h-10 w-full min-w-[220px] items-center gap-2 rounded-full border border-[#d8ddd5] bg-white px-3 text-sm dark:border-white/10 dark:bg-[#111923] sm:w-64">
              <IconSearch size={15} aria-hidden="true" className="text-[#74807a]" />
              <input
                value={query}
                onChange={(event) => { setQuery(event.target.value); setPage(0) }}
                placeholder="搜索名称、slug 或域名"
                className="min-w-0 flex-1 border-0 bg-transparent text-[12px] text-[#15201c] outline-none placeholder:text-[#8a948e] dark:text-white"
              />
            </label>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#d8ddd5] bg-[#f6f8f5]/80 text-[#74807a] dark:border-white/10 dark:bg-white/[0.03] dark:text-[#8b978f]">
                {['排名', '站点', '域名', '72h 可用率', '状态'].map((label) => (
                  <th key={label} className="whitespace-nowrap px-4 py-3 font-mono text-[10px] uppercase tracking-[0.14em]">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((site) => (
                <tr key={site.slug} className="border-b border-[#e8ece7] align-top last:border-0 hover:bg-black/[0.02] dark:border-white/[0.06] dark:hover:bg-white/[0.02]">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[#74807a] dark:text-[#8b978f]">#{site.rank ?? '—'}</td>
                  <td className="px-4 py-3">
                    <SourceLink slug={site.slug} className="font-bold text-[#15201c] dark:text-white">{site.name}</SourceLink>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[#4f5b56] dark:text-[#aab5b1]">{site.domain || site.slug}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {site.availability != null ? <Meter value={site.availability} /> : <span className="text-[11px] text-[#74807a] dark:text-[#8b978f]">暂无实测</span>}
                  </td>
                  <td className="px-4 py-3">
                    <Pill className={site.probeStatus === 'normal' ? PASS_TAG_CLS : NEUTRAL_TAG_CLS}>
                      {site.probeStatus === 'normal' ? '正常' : (site.probeStatus || '未监测')}
                    </Pill>
                  </td>
                </tr>
              ))}
              {!pageRows.length ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-[12px] text-[#74807a]">没有匹配的站点。</td></tr>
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
