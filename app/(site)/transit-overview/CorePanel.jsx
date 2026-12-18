'use client'

import { useMemo } from 'react'

import TransitChart from './TransitChart'
import {
  Meter,
  MUTED_TAG_CLS,
  PanelHeading,
  PASS_TAG_CLS,
  Pill,
  SourceLink,
  familyTagClass,
} from './TransitShared'
import { coreRankingOption, familyOfModel } from '../../../lib/transit/transitCharts'
import { formatLatencyMs, formatNumber, formatPercent } from '../../../lib/transit/transitFormat'

export default function CorePanel({ sites = [], dark = false }) {
  const rows = useMemo(
    () => [...sites].sort((left, right) => (Number(left.rank) || 999) - (Number(right.rank) || 999)),
    [sites],
  )
  const chartOption = useMemo(() => coreRankingOption(sites, dark), [sites, dark])

  const leaders = useMemo(() => {
    const scored = rows.filter((site) => Number.isFinite(Number(site.score)))
    const topScore = [...scored].sort((a, b) => Number(b.score) - Number(a.score))[0]
    const lowestLatency = [...rows]
      .filter((site) => Number.isFinite(Number(site.latency)) && Number(site.availability ?? 0) > 0)
      .sort((a, b) => Number(a.latency) - Number(b.latency))[0]
    const topAvailability = [...rows]
      .filter((site) => Number.isFinite(Number(site.availability)) && Number(site.completionSamples || 0) > 0)
      .sort((a, b) => Number(b.availability) - Number(a.availability) || Number(b.completionSamples) - Number(a.completionSamples))[0]
    const mostSamples = [...rows].sort((a, b) => Number(b.completionSamples || 0) - Number(a.completionSamples || 0))[0]
    return [
      topScore ? { label: '最高评分', site: topScore.name, value: formatNumber(topScore.score, 2) } : null,
      topAvailability ? { label: '最高 72h 可用率', site: topAvailability.name, value: formatPercent(topAvailability.availability) } : null,
      lowestLatency ? { label: '最低延迟', site: lowestLatency.name, value: formatLatencyMs(lowestLatency.latency) } : null,
      mostSamples ? { label: '最多实测样本', site: mostSamples.name, value: `${formatNumber(mostSamples.completionSamples)} 次` } : null,
    ].filter(Boolean)
  }, [rows])

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.7fr)]">
        <section className="rounded-3xl border border-[#d8ddd5] bg-white/60 p-5 dark:border-white/10 dark:bg-white/[0.03]">
          <PanelHeading
            eyebrow="Platform ranking"
            title="核心档案评分榜"
            description="综合评分与排序来自公开资料完整度和近 72 小时实测样本；这里只列评分最高的 12 家，完整核心档案在下方表格。"
          />
          <TransitChart option={chartOption} height={390} label="核心站点综合评分前十二名横向条形图" />
        </section>
        <section className="rounded-3xl border border-[#d8ddd5] bg-white/60 p-5 dark:border-white/10 dark:bg-white/[0.03]">
          <PanelHeading eyebrow="Leaders" title="榜单速读" description="只按当前快照数值取极值，不代表长期表现或交易建议。" />
          <ul className="mt-4 space-y-3">
            {leaders.map((item) => (
              <li key={item.label} className="flex items-start justify-between gap-3 border-b border-[#e4e8e1] pb-3 text-[12px] last:border-0 last:pb-0 dark:border-white/[0.06]">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#74807a] dark:text-[#8b978f]">{item.label}</p>
                  <p className="mt-1 font-bold text-[#15201c] dark:text-white">{item.site}</p>
                </div>
                <span className="whitespace-nowrap font-mono text-[13px] font-black tabular-nums text-[#216e61] dark:text-[#6bcbbb]">{item.value}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="overflow-hidden rounded-3xl border border-[#d8ddd5] bg-white/60 dark:border-white/10 dark:bg-white/[0.03]">
        <div className="border-b border-[#d8ddd5] px-5 py-4 dark:border-white/10">
          <PanelHeading
            eyebrow="Core profiles"
            title={`${rows.length} 家核心档案`}
            description="点击站点名前往来源资料页；支持模型、可用率、延迟与退款开票均来自快照，未标注的字段保持空缺。"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#d8ddd5] bg-[#f6f8f5]/80 text-[#74807a] dark:border-white/10 dark:bg-white/[0.03] dark:text-[#8b978f]">
                {['排名', '站点与定位', '支持模型', '72h 可用率', '延迟', '评分', '实测样本', '退款 / 开票'].map((label) => (
                  <th key={label} className="whitespace-nowrap px-4 py-3 font-mono text-[10px] uppercase tracking-[0.14em]">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((site) => (
                <tr key={site.slug} className="border-b border-[#e8ece7] align-top last:border-0 hover:bg-black/[0.02] dark:border-white/[0.06] dark:hover:bg-white/[0.02]">
                  <td className="px-4 py-3.5">
                    <span
                      className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-2 font-mono text-[11px] font-black tabular-nums ${
                        Number(site.rank) <= 3
                          ? 'bg-[#143f37] text-white dark:bg-[#6bcbbb] dark:text-[#07130f]'
                          : 'bg-black/[0.05] text-[#4f5b56] dark:bg-white/10 dark:text-[#b7c4bf]'
                      }`}
                    >
                      {site.rank ?? '—'}
                    </span>
                  </td>
                  <td className="max-w-[350px] px-4 py-3.5">
                    <SourceLink slug={site.slug} className="font-bold text-[#15201c] dark:text-white">
                      {site.name}
                    </SourceLink>
                    <p className="mt-1 font-mono text-[10px] text-[#74807a] dark:text-[#8b978f]">{site.domain}</p>
                    <p className="mt-1.5 line-clamp-2 text-[11px] leading-5 text-[#4f5b56] dark:text-[#aab5b1]">{site.description}</p>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex max-w-[190px] flex-wrap gap-1">
                      {(site.models || []).slice(0, 4).map((model) => (
                        <Pill key={model} className={familyTagClass(familyOfModel(model))}>{model}</Pill>
                      ))}
                      {(site.models || []).length > 4 ? <Pill className={MUTED_TAG_CLS}>+{site.models.length - 4}</Pill> : null}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5">
                    <Meter value={site.availability} />
                    {site.completionSamples ? (
                      <p className="mt-1.5 text-[10px] text-[#74807a] dark:text-[#8b978f]">
                        {formatNumber(site.completionPassed)} / {formatNumber(site.completionSamples)} 通过
                      </p>
                    ) : (
                      <p className="mt-1.5 text-[10px] text-[#74807a] dark:text-[#8b978f]">暂无实测样本</p>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 font-mono text-[11px] tabular-nums text-[#26332e] dark:text-[#dbe5e1]">{formatLatencyMs(site.latency)}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 font-mono text-[12px] font-black tabular-nums text-[#15201c] dark:text-white">{site.score != null ? formatNumber(site.score, 2) : '—'}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 font-mono text-[11px] tabular-nums text-[#4f5b56] dark:text-[#aab5b1]">
                    {site.completionSamples ? `${formatNumber(site.completionPassed)} / ${formatNumber(site.completionSamples)}` : '—'}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap gap-1">
                      <Pill className={site.supportsRefund ? PASS_TAG_CLS : MUTED_TAG_CLS}>{site.supportsRefund ? '可退款' : '退款未标注'}</Pill>
                      <Pill className={site.supportsInvoice ? PASS_TAG_CLS : MUTED_TAG_CLS}>{site.supportsInvoice ? '可开票' : '发票未标注'}</Pill>
                    </div>
                    {site.priceText ? <p className="mt-1.5 max-w-[180px] text-[10px] leading-4 text-[#74807a] dark:text-[#8b978f]">{site.priceText}</p> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
