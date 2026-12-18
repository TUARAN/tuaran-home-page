'use client'

import { useMemo, useState } from 'react'
import { IconSearch } from '@tabler/icons-react'

import TransitChart from './TransitChart'
import {
  FilterChip,
  KpiTile,
  MUTED_TAG_CLS,
  Pagination,
  PanelHeading,
  Pill,
  SourceLink,
  channelTagClass,
  vendorLabel,
} from './TransitShared'
import { unpackOffers } from '../../../lib/transit/offerCompact'
import {
  offerScatterOption,
  popularModelOption,
} from '../../../lib/transit/transitCharts'
import {
  formatDateTime,
  formatNumber,
  formatPrice,
} from '../../../lib/transit/transitFormat'

function median(values) {
  const sorted = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b)
  if (!sorted.length) return null
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

export default function PricingPanel({ dictionary, dark = false }) {
  const offers = useMemo(() => unpackOffers(dictionary), [dictionary])
  const [vendor, setVendor] = useState('all')
  const [model, setModel] = useState('claude-sonnet-5-5')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)

  const vendors = useMemo(() => {
    const counts = new Map()
    for (const offer of offers) counts.set(offer.vendor, (counts.get(offer.vendor) || 0) + 1)
    return [...counts.entries()].sort((left, right) => right[1] - left[1])
  }, [offers])

  const vendorOffers = useMemo(
    () => (vendor === 'all' ? offers : offers.filter((offer) => offer.vendor === vendor)),
    [offers, vendor],
  )

  const modelOptions = useMemo(() => {
    const counts = new Map()
    for (const offer of vendorOffers) counts.set(offer.model, (counts.get(offer.model) || 0) + 1)
    return [...counts.entries()]
      .map(([value, count]) => ({ model: value, count }))
      .sort((left, right) => right.count - left.count || left.model.localeCompare(right.model))
  }, [vendorOffers])

  const selectedModel = modelOptions.some((option) => option.model === model) ? model : (modelOptions[0]?.model || '')

  const modelOffers = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return vendorOffers
      .filter((offer) => offer.model === selectedModel)
      .filter((offer) => {
        if (!needle) return true
        return [offer.siteSlug, offer.group, offer.channelNatureLabel, offer.source]
          .filter(Boolean)
          .some((part) => String(part).toLowerCase().includes(needle))
      })
      .sort((left, right) => (Number(left.input) || 0) - (Number(right.input) || 0))
  }, [vendorOffers, selectedModel, query])

  const currency = modelOffers[0]?.currency || 'USD'

  const summary = useMemo(() => {
    const inputs = modelOffers.map((offer) => Number(offer.input)).filter((value) => Number.isFinite(value) && value > 0)
    const outputs = modelOffers.map((offer) => Number(offer.output)).filter((value) => Number.isFinite(value) && value > 0)
    return {
      inputMin: inputs.length ? Math.min(...inputs) : null,
      inputMedian: median(inputs),
      inputMax: inputs.length ? Math.max(...inputs) : null,
      outputMin: outputs.length ? Math.min(...outputs) : null,
      outputMedian: median(outputs),
      outputMax: outputs.length ? Math.max(...outputs) : null,
      sites: new Set(modelOffers.map((offer) => offer.siteSlug)).size,
    }
  }, [modelOffers])

  const popularOption = useMemo(() => popularModelOption(offers, vendor, dark), [offers, vendor, dark])
  const scatterOption = useMemo(() => offerScatterOption(modelOffers, dark), [modelOffers, dark])

  const uniqueSites = useMemo(() => new Set(offers.map((offer) => offer.siteSlug)).size, [offers])
  const uniqueModels = useMemo(() => new Set(offers.map((offer) => offer.model)).size, [offers])

  const pageSize = 30
  const pageCount = Math.max(1, Math.ceil(modelOffers.length / pageSize))
  const safePage = Math.min(page, pageCount - 1)
  const pageRows = modelOffers.slice(safePage * pageSize, safePage * pageSize + pageSize)

  const summaryChips = [
    ['覆盖站点', formatNumber(summary.sites)],
    ['输入最低', formatPrice(summary.inputMin, currency)],
    ['输入中位', formatPrice(summary.inputMedian, currency)],
    ['输入最高', formatPrice(summary.inputMax, currency)],
    ['输出最低', formatPrice(summary.outputMin, currency)],
    ['输出中位', formatPrice(summary.outputMedian, currency)],
    ['输出最高', formatPrice(summary.outputMax, currency)],
  ]

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="模型报价" value={formatNumber(offers.length)} hint="快照内公开报价条目" />
        <KpiTile label="覆盖模型" value={formatNumber(uniqueModels)} hint={`${formatNumber(uniqueSites)} 家站点`} />
        <KpiTile label="报价来源" value={formatNumber(dictionary?.sources?.length || 0)} hint="按原始来源 URL 去重" />
        <KpiTile label="当前模型报价" value={formatNumber(modelOffers.length)} hint={selectedModel || '—'} accent />
      </div>

      <section className="rounded-3xl border border-[#d8ddd5] bg-white/60 p-5 dark:border-white/10 dark:bg-white/[0.03]">
        <PanelHeading
          eyebrow="Price ladder"
          title="热门模型身价带"
          description="取 USD 报价数最多的 12 个模型，用各模型报价中位数对照输入与输出价格（$/1M tokens）；从上到下按输入中位从低到高。"
          right={
            <div className="flex max-w-full gap-1.5 overflow-x-auto pb-1" aria-label="厂商筛选">
              <FilterChip active={vendor === 'all'} onClick={() => { setVendor('all'); setPage(0) }}>全部</FilterChip>
              {vendors.map(([key, count]) => (
                <FilterChip key={key} active={vendor === key} onClick={() => { setVendor(key); setPage(0) }}>{vendorLabel(key)} {count}</FilterChip>
              ))}
            </div>
          }
        />
        <TransitChart option={popularOption} height={400} label="热门模型输入与输出价格中位数横向条形图" />
      </section>

      <section className="rounded-3xl border border-[#d8ddd5] bg-white/60 p-5 dark:border-white/10 dark:bg-white/[0.03]">
        <PanelHeading
          eyebrow="Single model"
          title="单模型报价分布"
          description={`选择一个模型查看各站点、分组与渠道类型的报价；当前共 ${formatNumber(modelOffers.length)} 条，坐标轴为对数刻度。`}
          right={
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#74807a] dark:text-[#8b978f]">选择模型</span>
              <select
                value={selectedModel}
                onChange={(event) => { setModel(event.target.value); setPage(0); setQuery('') }}
                className="min-h-10 w-full min-w-[260px] max-w-[360px] rounded-full border border-[#d8ddd5] bg-white px-4 text-[12px] font-bold text-[#15201c] outline-none dark:border-white/10 dark:bg-[#111923] dark:text-white"
              >
                {modelOptions.map((option) => (
                  <option key={option.model} value={option.model}>{option.model}（{option.count} 条）</option>
                ))}
              </select>
            </label>
          }
        />
        <div className="mb-4 flex flex-wrap gap-1.5">
          {summaryChips.map(([label, value]) => (
            <Pill key={label} className={MUTED_TAG_CLS}>{label} {value}</Pill>
          ))}
        </div>
        <TransitChart option={scatterOption} height={360} label={`${selectedModel} 各站点报价输入输出散点图`} />
      </section>

      <section className="overflow-hidden rounded-3xl border border-[#d8ddd5] bg-white/60 dark:border-white/10 dark:bg-white/[0.03]">
        <div className="border-b border-[#d8ddd5] px-5 py-4 dark:border-white/10">
          <PanelHeading
            eyebrow="Quote detail"
            title={`${selectedModel || '所选模型'} 报价明细`}
            description="同一模型按输入单价从低到高排列；输入、输出、缓存读写均为每百万 token 口径，缺价显示「—」不补造。"
            right={
              <label className="flex min-h-10 w-full min-w-[220px] items-center gap-2 rounded-full border border-[#d8ddd5] bg-white px-3 text-sm dark:border-white/10 dark:bg-[#111923] sm:w-64">
                <IconSearch size={15} aria-hidden="true" className="text-[#74807a]" />
                <input
                  value={query}
                  onChange={(event) => { setQuery(event.target.value); setPage(0) }}
                  placeholder="搜索站点、分组或渠道类型"
                  className="min-w-0 flex-1 border-0 bg-transparent text-[12px] text-[#15201c] outline-none placeholder:text-[#8a948e] dark:text-white"
                />
              </label>
            }
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#d8ddd5] bg-[#f6f8f5]/80 text-[#74807a] dark:border-white/10 dark:bg-white/[0.03] dark:text-[#8b978f]">
                {['站点', '分组', '渠道类型', '倍率', '输入 / 1M', '输出 / 1M', '缓存读 / 写', '观察时间'].map((label) => (
                  <th key={label} className="whitespace-nowrap px-4 py-3 font-mono text-[10px] uppercase tracking-[0.14em]">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((offer, index) => (
                <tr key={`${offer.siteSlug}-${offer.model}-${offer.group}-${offer.observedAt}-${index}`} className="border-b border-[#e8ece7] align-top last:border-0 hover:bg-black/[0.02] dark:border-white/[0.06] dark:hover:bg-white/[0.02]">
                  <td className="whitespace-nowrap px-4 py-3">
                    <SourceLink slug={offer.siteSlug} className="font-bold text-[#15201c] dark:text-white">{offer.siteSlug}</SourceLink>
                  </td>
                  <td className="max-w-[240px] px-4 py-3 text-[11px] leading-5 text-[#4f5b56] dark:text-[#aab5b1]">{offer.group}</td>
                  <td className="px-4 py-3"><Pill className={channelTagClass(offer.channelNatureLabel)}>{offer.channelNatureLabel || '未标注'}</Pill></td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] tabular-nums">×{offer.multiplier ?? '—'}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] font-black tabular-nums text-[#216e61] dark:text-[#6bcbbb]">{formatPrice(offer.input, offer.currency)}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] font-black tabular-nums text-[#b07a2a] dark:text-[#d6a85a]">{formatPrice(offer.output, offer.currency)}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] tabular-nums text-[#69756f] dark:text-[#9ca9a3]">
                    {formatPrice(offer.cacheRead, offer.currency)} / {formatPrice(offer.cacheWrite, offer.currency)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-[#69756f] dark:text-[#9ca9a3]">{formatDateTime(offer.observedAt)}</td>
                </tr>
              ))}
              {!pageRows.length ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-[12px] text-[#74807a]">没有匹配的报价，换一个关键词或模型试试。</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <div className="px-5 pb-4">
          <Pagination page={safePage} pageCount={pageCount} total={modelOffers.length} onChange={setPage} />
        </div>
      </section>
    </div>
  )
}
