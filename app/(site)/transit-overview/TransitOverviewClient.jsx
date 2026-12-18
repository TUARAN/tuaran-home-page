'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import {
  IconActivity,
  IconArrowUpRight,
  IconChartBar,
  IconExternalLink,
  IconFlask,
  IconRadar,
  IconReceipt2,
  IconSearch,
  IconUsers,
} from '@tabler/icons-react'

import PageContainer from '../components/PageContainer'
import SharePageButton from '../components/SharePageButton'
import { unpackOffers } from '../../../lib/transit/offerCompact'
import { TRANSIT_DATA_BASE, TRANSIT_SOURCE } from '../../../lib/transit/transitSource'
import { formatDateTime, formatLatencyMs, formatPercent, formatUsdPerMillion } from '../../../lib/transit/transitFormat'

const PAGE_URL = 'https://2aran.com/transit-overview'

const TABS = [
  { id: 'core', label: '核心档案', icon: IconReceipt2 },
  { id: 'monitoring', label: '可用性', icon: IconActivity },
  { id: 'pricing', label: '模型比价', icon: IconChartBar },
  { id: 'crowd', label: '公开众测', icon: IconUsers },
  { id: 'bench', label: '编程 Bench', icon: IconFlask },
  { id: 'radar', label: '官方雷达', icon: IconRadar },
  { id: 'directory', label: '目录检索', icon: IconSearch },
]

async function loadTransitFile(name) {
  const response = await fetch(`${TRANSIT_DATA_BASE}/${name}`, { cache: 'force-cache' })
  if (!response.ok) throw new Error(`加载 ${name} 失败 (${response.status})`)
  return response.json()
}

function KpiCard({ label, value, hint }) {
  return (
    <div className="rounded-2xl border border-[#d8ddd5] bg-white/60 p-4 dark:border-white/10 dark:bg-white/[0.03]">
      <p className="font-mono text-[10px] uppercase tracking-widest text-[#74807a] dark:text-[#8b978f]">{label}</p>
      <p className="mt-2 text-2xl font-black tabular-nums text-[#15201c] dark:text-white">{value}</p>
      {hint ? <p className="mt-1 text-[12px] leading-5 text-[#69756f] dark:text-[#9ca9a3]">{hint}</p> : null}
    </div>
  )
}

function CoreSitesPanel({ sites }) {
  const rows = useMemo(
    () => [...sites].sort((left, right) => (Number(right.rank) || 0) - (Number(left.rank) || 0)),
    [sites],
  )
  return (
    <div className="overflow-x-auto rounded-2xl border border-[#d8ddd5] bg-white/50 dark:border-white/10 dark:bg-white/[0.025]">
      <table className="w-full min-w-[920px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-[#d8ddd5] dark:border-white/10">
            {['站点', '72h 可用率', '延迟', '档案分', '退款/发票', '模型覆盖'].map((label) => (
              <th key={label} className="px-3 py-3 font-mono text-[10px] uppercase tracking-widest text-[#74807a] dark:text-[#8b978f]">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((site) => (
            <tr key={site.slug} className="border-b border-[#e4e8e1] align-top last:border-0 hover:bg-black/[0.02] dark:border-white/[0.06] dark:hover:bg-white/[0.02]">
              <td className="px-3 py-3">
                <span className="block text-sm font-bold text-[#15201c] dark:text-white">{site.name}</span>
                {site.url ? (
                  <a href={site.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-[#216e61] no-underline hover:underline dark:text-[#6bcbbb]">
                    {site.domain || site.url.replace(/^https?:\/\//, '')}
                    <IconExternalLink size={11} aria-hidden="true" />
                  </a>
                ) : (
                  <span className="mt-1 block font-mono text-[11px] text-[#8a948e]">{site.domain}</span>
                )}
                {site.priceText ? <p className="mt-1 max-w-xs text-[11px] leading-5 text-[#69756f] dark:text-[#9ca9a3]">{site.priceText}</p> : null}
              </td>
              <td className="whitespace-nowrap px-3 py-3 font-bold tabular-nums">{formatPercent(site.availability)}</td>
              <td className="whitespace-nowrap px-3 py-3 tabular-nums">{formatLatencyMs(site.latency)}</td>
              <td className="whitespace-nowrap px-3 py-3 tabular-nums">{site.score ?? '—'}</td>
              <td className="px-3 py-3 text-[11px] text-[#4f5b56] dark:text-[#aab5b1]">
                {site.supportsRefund ? '可退款' : '退款未标注'}
                <span className="mx-1 opacity-40">·</span>
                {site.supportsInvoice ? '可开票' : '发票未标注'}
              </td>
              <td className="px-3 py-3 text-[11px] leading-5 text-[#4f5b56] dark:text-[#aab5b1]">
                {(site.models || []).slice(0, 4).join('、')}
                {(site.models || []).length > 4 ? ` 等 ${site.models.length} 个` : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function MonitoringPanel({ payload }) {
  const rows = useMemo(() => {
    if (!payload?.items) return []
    return [...payload.items].sort(
      (a, b) => (Number(b.availability) || 0) - (Number(a.availability) || 0),
    )
  }, [payload])
  return (
    <>
      <p className="mb-3 text-[13px] text-[#4f5b56] dark:text-[#aab5b1]">
        近 {payload?.hours ?? 72} 小时真实调用监测 · 更新 {formatDateTime(payload?.generatedAt)}
      </p>
      <div className="overflow-x-auto rounded-2xl border border-[#d8ddd5] bg-white/50 dark:border-white/10 dark:bg-white/[0.025]">
        <table className="w-full min-w-[980px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#d8ddd5] dark:border-white/10">
              {['站点', '渠道/分组', '模型', '样本', '通过', '可用率', '延迟', '首字', 'TPS'].map((label) => (
                <th key={label} className="px-3 py-3 font-mono text-[10px] uppercase tracking-widest text-[#74807a] dark:text-[#8b978f]">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.siteSlug}-${row.model}-${row.group}`} className="border-b border-[#e4e8e1] align-top last:border-0 hover:bg-black/[0.02] dark:border-white/[0.06] dark:hover:bg-white/[0.02]">
                <td className="px-3 py-3 font-semibold text-[#15201c] dark:text-white">{row.siteName || row.siteSlug}</td>
                <td className="px-3 py-3 text-[11px] leading-5 text-[#4f5b56] dark:text-[#aab5b1]">
                  {row.group}
                  {row.multiplier != null ? <span className="mt-1 block font-mono text-[10px]">×{row.multiplier}</span> : null}
                </td>
                <td className="px-3 py-3 font-mono text-[11px]">{row.model}</td>
                <td className="px-3 py-3 tabular-nums">{row.total ?? '—'}</td>
                <td className="px-3 py-3 tabular-nums">{row.passed ?? '—'}</td>
                <td className="px-3 py-3 font-bold tabular-nums">{formatPercent(row.availability)}</td>
                <td className="px-3 py-3 tabular-nums">{formatLatencyMs(row.latency)}</td>
                <td className="px-3 py-3 tabular-nums">{formatLatencyMs(row.firstToken)}</td>
                <td className="px-3 py-3 tabular-nums">{row.tps != null ? Number(row.tps).toFixed(2) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function PricingPanel({ dictionary }) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const pageSize = 40
  const offers = useMemo(() => unpackOffers(dictionary), [dictionary])
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return offers
    return offers.filter((row) =>
      [row.siteSlug, row.model, row.vendor, row.group, row.channelNatureLabel]
        .filter(Boolean)
        .some((part) => String(part).toLowerCase().includes(needle)),
    )
  }, [offers, query])
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const slice = filtered.slice(page * pageSize, page * pageSize + pageSize)

  useEffect(() => {
    setPage(0)
  }, [query])

  return (
    <>
      <form className="mb-3 flex flex-wrap items-center gap-2" onSubmit={(event) => event.preventDefault()}>
        <label className="flex min-h-10 flex-1 items-center gap-2 rounded-full border border-[#d8ddd5] bg-white px-4 py-2 text-sm dark:border-white/10 dark:bg-[#111923]">
          <IconSearch size={16} aria-hidden="true" className="text-[#74807a]" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="按站点 slug、模型 ID 或分组筛选"
            className="min-w-0 flex-1 border-0 bg-transparent text-[#15201c] outline-none dark:text-white"
          />
        </label>
        <span className="text-[12px] text-[#69756f] dark:text-[#9ca9a3]">
          共 {filtered.length.toLocaleString('zh-CN')} 条（快照分批渲染，避免卡顿）
        </span>
      </form>
      <div className="overflow-x-auto rounded-2xl border border-[#d8ddd5] bg-white/50 dark:border-white/10 dark:bg-white/[0.025]">
        <table className="w-full min-w-[1040px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#d8ddd5] dark:border-white/10">
              {['站点', '模型', '分组', '渠道类型', '倍率', '输入/1M', '输出/1M', '观察时间'].map((label) => (
                <th key={label} className="px-3 py-3 font-mono text-[10px] uppercase tracking-widest text-[#74807a] dark:text-[#8b978f]">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slice.map((row) => (
              <tr key={`${row.siteSlug}-${row.model}-${row.group}-${row.observedAt}`} className="border-b border-[#e4e8e1] align-top last:border-0 hover:bg-black/[0.02] dark:border-white/[0.06] dark:hover:bg-white/[0.02]">
                <td className="px-3 py-3 font-semibold text-[#15201c] dark:text-white">{row.siteSlug}</td>
                <td className="px-3 py-3 font-mono text-[11px]">{row.model}</td>
                <td className="px-3 py-3 text-[11px]">{row.group}</td>
                <td className="px-3 py-3 text-[11px]">{row.channelNatureLabel || '—'}</td>
                <td className="px-3 py-3 tabular-nums">×{row.multiplier ?? '—'}</td>
                <td className="px-3 py-3 tabular-nums">{formatUsdPerMillion(row.input)}</td>
                <td className="px-3 py-3 tabular-nums">{formatUsdPerMillion(row.output)}</td>
                <td className="px-3 py-3 font-mono text-[10px] text-[#69756f]">{formatDateTime(row.observedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pageCount > 1 ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <button
            type="button"
            disabled={page <= 0}
            onClick={() => setPage((value) => Math.max(0, value - 1))}
            className="rounded-full border border-[#d8ddd5] px-3 py-1.5 font-semibold disabled:opacity-40 dark:border-white/15"
          >
            上一页
          </button>
          <span className="tabular-nums text-[#69756f] dark:text-[#9ca9a3]">
            第 {page + 1} / {pageCount} 页
          </span>
          <button
            type="button"
            disabled={page >= pageCount - 1}
            onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}
            className="rounded-full border border-[#d8ddd5] px-3 py-1.5 font-semibold disabled:opacity-40 dark:border-white/15"
          >
            下一页
          </button>
        </div>
      ) : null}
    </>
  )
}

function CrowdPanel({ payload }) {
  const questions = payload?.questions || []
  const [questionId, setQuestionId] = useState(questions[0]?.questionId || '')
  const question = questions.find((item) => item.questionId === questionId) || questions[0]
  const entries = question?.entries || []

  return (
  <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="text-[12px] font-semibold text-[#4f5b56] dark:text-[#aab5b1]">题目</label>
        <select
          value={question?.questionId || ''}
          onChange={(event) => setQuestionId(event.target.value)}
          className="min-h-10 rounded-xl border border-[#d8ddd5] bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-[#111923] dark:text-white"
        >
          {questions.map((item) => (
            <option key={item.questionId} value={item.questionId}>
              {item.questionTitle || item.questionId}
            </option>
          ))}
        </select>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-[#d8ddd5] bg-white/50 dark:border-white/10 dark:bg-white/[0.025]">
        <table className="w-full min-w-[920px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#d8ddd5] dark:border-white/10">
              {['目标', '分组', '提交模型', '判定', '耗时', 'TPS', '费用'].map((label) => (
                <th key={label} className="px-3 py-3 font-mono text-[10px] uppercase tracking-widest text-[#74807a] dark:text-[#8b978f]">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entries.slice(0, 120).map((entry, index) => (
              <tr key={`${entry.targetHost}-${index}`} className="border-b border-[#e4e8e1] align-top last:border-0">
                <td className="px-3 py-3 font-mono text-[11px]">{entry.targetHost}</td>
                <td className="px-3 py-3 text-[11px]">{entry.groupName}</td>
                <td className="px-3 py-3 font-mono text-[11px]">{entry.submittedModel}</td>
                <td className="px-3 py-3">{entry.verdict}</td>
                <td className="px-3 py-3 tabular-nums">{formatLatencyMs(entry.totalMs)}</td>
                <td className="px-3 py-3 tabular-nums">{entry.outputTps != null ? Number(entry.outputTps).toFixed(2) : '—'}</td>
                <td className="px-3 py-3 tabular-nums">{entry.cost != null ? `$${Number(entry.cost).toFixed(4)}` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {entries.length > 120 ? (
        <p className="mt-2 text-[12px] text-[#69756f] dark:text-[#9ca9a3]">本题共 {entries.length} 条记录，首屏展示 120 条。</p>
      ) : null}
    </>
  )
}

function BenchPanel({ payload }) {
  const attempts = payload?.attempts || []
  const bySite = useMemo(() => {
    const map = new Map()
    for (const row of attempts) {
      const key = row.siteSlug || 'unknown'
      const bucket = map.get(key) || { siteSlug: key, total: 0, passed: 0, cost: 0 }
      bucket.total += 1
      if (row.verdict === 'passed') bucket.passed += 1
      bucket.cost += Number(row.cost) || 0
      map.set(key, bucket)
    }
    return [...map.values()].sort(
      (a, b) => b.passed / Math.max(b.total, 1) - a.passed / Math.max(a.total, 1),
    )
  }, [attempts])

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {bySite.map((row) => (
        <div key={row.siteSlug} className="rounded-2xl border border-[#d8ddd5] bg-white/60 p-4 dark:border-white/10 dark:bg-white/[0.03]">
          <p className="font-mono text-[11px] uppercase tracking-widest text-[#74807a]">{row.siteSlug}</p>
          <p className="mt-2 text-xl font-black tabular-nums">
            {row.passed}/{row.total}{' '}
            <span className="text-sm font-semibold text-[#69756f]">通过</span>
          </p>
          <p className="mt-1 text-[12px] text-[#4f5b56] dark:text-[#aab5b1]">
            通过率 {formatPercent(row.passed / Math.max(row.total, 1))} · 累计成本约 ${row.cost.toFixed(2)}
          </p>
        </div>
      ))}
    </div>
  )
}

function RadarPanel({ payload }) {
  const vendors = Object.values(payload?.vendors || {})
  const [vendorKey, setVendorKey] = useState(vendors[0]?.vendor || '')
  const vendor = vendors.find((item) => item.vendor === vendorKey) || vendors[0]
  if (!vendor) return <p className="text-sm text-[#69756f]">暂无雷达快照。</p>

  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2">
        {vendors.map((item) => (
          <button
            key={item.vendor}
            type="button"
            onClick={() => setVendorKey(item.vendor)}
            className={`rounded-full border px-3 py-1.5 text-[12px] font-semibold ${
              item.vendor === vendor.vendor
                ? 'border-[#216e61] bg-[#216e61]/10 text-[#216e61] dark:border-[#6bcbbb] dark:text-[#6bcbbb]'
                : 'border-[#d8ddd5] text-[#4f5b56] dark:border-white/15 dark:text-[#aab5b1]'
            }`}
          >
            {item.sourceName || item.vendor}
          </button>
        ))}
      </div>
      <p className="mb-3 text-[13px] leading-6 text-[#4f5b56] dark:text-[#aab5b1]">
        {vendor.headline || '官方外部雷达快照'}
        <span className="ml-2 font-mono text-[11px] text-[#8a948e]">观察 {formatDateTime(vendor.observedAt)}</span>
      </p>
      <div className="overflow-x-auto rounded-2xl border border-[#d8ddd5] bg-white/50 dark:border-white/10 dark:bg-white/[0.025]">
        <table className="w-full min-w-[720px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#d8ddd5] dark:border-white/10">
              <th className="px-3 py-3 font-mono text-[10px] uppercase tracking-widest text-[#74807a]">模型</th>
              {(vendor.matrixRows?.[0]?.cells || []).map((cell, index) => (
                <th key={index} className="px-3 py-3 font-mono text-[10px] uppercase tracking-widest text-[#74807a]">
                  {cell.interval || `档 ${index + 1}`}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(vendor.matrixRows || []).map((row) => (
              <tr key={row.modelId} className="border-b border-[#e4e8e1] last:border-0 dark:border-white/[0.06]">
                <td className="px-3 py-3 font-semibold text-[#15201c] dark:text-white">{row.modelName || row.modelId}</td>
                {(row.cells || []).map((cell, index) => (
                  <td key={index} className="px-3 py-3 tabular-nums">
                    {cell.score != null ? `${cell.score}${vendor.scoreUnit ? ` ${vendor.scoreUnit}` : ''}` : '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[12px] leading-5 text-[#8a948e]">
        外部雷达仅作官方原版模型能力参照，不得与中转站实测榜单混排。
        {vendor.sourceUrl ? (
          <>
            {' '}
            <a href={vendor.sourceUrl} target="_blank" rel="noreferrer" className="text-[#216e61] no-underline hover:underline dark:text-[#6bcbbb]">
              查看来源
            </a>
          </>
        ) : null}
      </p>
    </>
  )
}

function DirectoryPanel({ payload }) {
  const [query, setQuery] = useState('')
  const items = payload?.items || []
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return items.slice(0, 80)
    return items
      .filter((row) => [row.slug, row.name, row.domain].filter(Boolean).some((part) => String(part).toLowerCase().includes(needle)))
      .slice(0, 120)
  }, [items, query])

  return (
    <>
      <form className="mb-3 flex flex-wrap items-center gap-2" onSubmit={(event) => event.preventDefault()}>
        <label className="flex min-h-10 flex-1 items-center gap-2 rounded-full border border-[#d8ddd5] bg-white px-4 py-2 text-sm dark:border-white/10 dark:bg-[#111923]">
          <IconSearch size={16} aria-hidden="true" className="text-[#74807a]" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索收录目录（slug / 名称 / 域名）"
            className="min-w-0 flex-1 border-0 bg-transparent outline-none dark:text-white"
          />
        </label>
        <span className="text-[12px] text-[#69756f]">目录总量 {payload?.total ?? items.length}</span>
      </form>
      <ul className="grid gap-2 md:grid-cols-2">
        {filtered.map((row) => (
          <li key={row.slug} className="rounded-xl border border-[#e4e8e1] bg-white/50 px-3 py-2.5 text-[12px] dark:border-white/10 dark:bg-white/[0.03]">
            <span className="font-bold text-[#15201c] dark:text-white">{row.name}</span>
            <span className="mx-2 text-[#8a948e]">·</span>
            <span className="font-mono text-[11px] text-[#69756f]">{row.domain || row.slug}</span>
            <span className="mt-1 block text-[#74807a]">可用率 {formatPercent(row.availability)}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

function PanelFallback({ label, error }) {
  return (
    <p className="rounded-2xl border border-dashed border-rose-300/60 bg-rose-50/50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/40 dark:bg-rose-950/20 dark:text-rose-100">
      {error ? `${label}加载失败：${error}` : `正在加载${label}…`}
    </p>
  )
}

export default function TransitOverviewClient({ summary, coreSites, manifest }) {
  const [tab, setTab] = useState('core')
  const [cache, setCache] = useState({})
  const [errors, setErrors] = useState({})

  useEffect(() => {
    if (tab === 'core') return undefined
    const fileMap = {
      monitoring: manifest?.files?.monitoring72h,
      pricing: manifest?.files?.offersCompact,
      crowd: manifest?.files?.crowdtest,
      bench: manifest?.files?.bench,
      radar: manifest?.files?.radar,
      directory: manifest?.files?.directory,
    }
    const file = fileMap[tab]
    if (!file || cache[tab]) return undefined
    let cancelled = false
    ;(async () => {
      try {
        const payload = await loadTransitFile(file)
        if (!cancelled) {
          setCache((state) => ({ ...state, [tab]: payload }))
          setErrors((state) => ({ ...state, [tab]: null }))
        }
      } catch (error) {
        if (!cancelled) {
          setErrors((state) => ({ ...state, [tab]: error.message }))
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [tab, manifest, cache])

  const snapshotLabel = formatDateTime(manifest?.generatedAt)

  return (
    <PageContainer className="codex-reset-post-card pb-16 pt-8 md:pt-10">
      <header className="mb-8 flex flex-col gap-4 border-b border-[#d8ddd5] pb-6 dark:border-white/10 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#74807a]">Transit Observatory</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-[#15201c] dark:text-white md:text-4xl">中转服务总览</h1>
          <p className="mt-3 max-w-3xl text-[14px] leading-7 text-[#4f5b56] dark:text-[#aab5b1]">
            市场化观察面板：核心档案、真实调用可用性、模型报价比价、公开众测、隔离 Bench 与官方外部雷达。快照时间 {snapshotLabel}。
          </p>
          <p className="mt-2 max-w-3xl text-[12px] leading-6 text-[#8a948e]">
            {TRANSIT_SOURCE.disclaimer}{' '}
            <a href={TRANSIT_SOURCE.siteUrl} target="_blank" rel="noreferrer" className="font-semibold text-[#216e61] no-underline hover:underline dark:text-[#6bcbbb]">
              数据来源：{TRANSIT_SOURCE.name}
              <IconArrowUpRight size={12} className="ml-0.5 inline" aria-hidden="true" />
            </a>
          </p>
        </div>
        <SharePageButton url={PAGE_URL} title="中转服务总览" className="shrink-0" />
      </header>

      <section className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="核心完整档案" value={summary.coreSiteCount} hint="含 72h 实测口径" />
        <KpiCard
          label="监测通道 × 样本"
          value={`${summary.monitoringChannels} · ${summary.monitoringSamples}`}
          hint={`通过率 ${formatPercent(summary.monitoringAvailability)}`}
        />
        <KpiCard label="Bench 尝试" value={`${summary.benchPassed}/${summary.benchAttempts}`} hint="隔离容器 CLI 评测" />
        <KpiCard label="众测记录" value={summary.crowdEntries} hint={`${summary.crowdQuestions} 道题横向对比`} />
      </section>

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {TABS.map((item) => {
          const Icon = item.icon
          const active = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-[12px] font-semibold transition ${
                active
                  ? 'border-[#216e61] bg-[#216e61]/10 text-[#216e61] dark:border-[#6bcbbb] dark:text-[#6bcbbb]'
                  : 'border-[#d8ddd5] text-[#4f5b56] hover:border-[#216e61]/40 dark:border-white/15 dark:text-[#aab5b1]'
              }`}
            >
              <Icon size={15} aria-hidden="true" />
              {item.label}
            </button>
          )
        })}
      </div>

      <section aria-live="polite">
        {tab === 'core' ? <CoreSitesPanel sites={coreSites} /> : null}
        {tab === 'monitoring' && (cache.monitoring ? <MonitoringPanel payload={cache.monitoring} /> : <PanelFallback label="可用性" error={errors.monitoring} />)}
        {tab === 'pricing' && (cache.pricing ? <PricingPanel dictionary={cache.pricing} /> : <PanelFallback label="模型比价" error={errors.pricing} />)}
        {tab === 'crowd' && (cache.crowd ? <CrowdPanel payload={cache.crowd} /> : <PanelFallback label="公开众测" error={errors.crowd} />)}
        {tab === 'bench' && (cache.bench ? <BenchPanel payload={cache.bench} /> : <PanelFallback label="Bench" error={errors.bench} />)}
        {tab === 'radar' && (cache.radar ? <RadarPanel payload={cache.radar} /> : <PanelFallback label="官方雷达" error={errors.radar} />)}
        {tab === 'directory' && (cache.directory ? <DirectoryPanel payload={cache.directory} /> : <PanelFallback label="目录" error={errors.directory} />)}
      </section>

      <footer className="mt-10 rounded-2xl border border-[#d8ddd5] bg-[#f6f8f5] px-4 py-3 text-[12px] leading-6 text-[#4f5b56] dark:border-white/10 dark:bg-white/[0.03] dark:text-[#aab5b1]">
        与站内的{' '}
        <Link href="/claude-relay-market" className="font-semibold text-[#216e61] no-underline hover:underline dark:text-[#6bcbbb]">
          Claude 中转市场全景
        </Link>{' '}
        互补：本页侧重第三方公开监测快照，不做充值导购。刷新快照请在本机运行{' '}
        <code className="rounded bg-black/[0.04] px-1.5 py-0.5 font-mono text-[11px] dark:bg-white/10">npm run transit:snapshot</code>。
      </footer>
    </PageContainer>
  )
}