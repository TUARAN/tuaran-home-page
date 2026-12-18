'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  IconActivity,
  IconArrowUpRight,
  IconChartBar,
  IconFlask,
  IconRadar,
  IconScale,
  IconUsers,
  IconWorld,
} from '@tabler/icons-react'

import PageContainer from '../components/PageContainer'
import SharePageButton from '../components/SharePageButton'
import BenchPanel from './BenchPanel'
import CorePanel from './CorePanel'
import CrowdPanel from './CrowdPanel'
import DirectoryPanel from './DirectoryPanel'
import MonitoringPanel from './MonitoringPanel'
import PricingPanel from './PricingPanel'
import RadarPanel from './RadarPanel'
import TransitChart from './TransitChart'
import {
  KpiTile,
  PanelError,
  PanelSkeleton,
  useChartDark,
} from './TransitShared'
import { TRANSIT_DATA_BASE, TRANSIT_SOURCE } from '../../../lib/transit/transitSource'
import { coreRankingOption } from '../../../lib/transit/transitCharts'
import {
  formatDateTime,
  formatNumber,
  formatPercent,
} from '../../../lib/transit/transitFormat'

const PAGE_URL = 'https://2aran.com/transit-overview'

const TABS = [
  { id: 'core', label: '站点排行', icon: IconScale },
  { id: 'monitoring', label: '可用性监测', icon: IconActivity },
  { id: 'pricing', label: '模型比价', icon: IconChartBar },
  { id: 'radar', label: '官方雷达', icon: IconRadar },
  { id: 'crowd', label: '公开众测', icon: IconUsers },
  { id: 'bench', label: '编程 Bench', icon: IconFlask },
  { id: 'directory', label: '站点目录', icon: IconWorld },
]

const TAB_FILES = {
  monitoring: 'monitoring-72h.json',
  pricing: 'offers.compact.json',
  radar: 'radar.json',
  crowd: 'crowdtest.json',
  bench: 'bench.json',
  directory: 'directory-index.json',
}

export default function TransitOverviewClient({ summary, coreSites, manifest }) {
  const [tab, setTab] = useState('core')
  const [cache, setCache] = useState({})
  const [errors, setErrors] = useState({})
  const [retryTick, setRetryTick] = useState(0)
  const panelRef = useRef(null)
  const dark = useChartDark()

  const selectTab = useCallback((id, scroll = false) => {
    setTab(id)
    if (scroll && panelRef.current) {
      const reduceMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      panelRef.current.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
    }
  }, [])

  useEffect(() => {
    const file = TAB_FILES[tab]
    if (!file || cache[tab]) return undefined
    let cancelled = false
    const controller = new AbortController()
    ;(async () => {
      try {
        const response = await fetch(`${TRANSIT_DATA_BASE}/${file}`, { cache: 'force-cache', signal: controller.signal })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const payload = await response.json()
        if (!cancelled) {
          setCache((state) => ({ ...state, [tab]: payload }))
          setErrors((state) => {
            if (!state[tab]) return state
            const next = { ...state }
            delete next[tab]
            return next
          })
        }
      } catch (error) {
        if (!cancelled && error?.name !== 'AbortError') {
          setErrors((state) => ({ ...state, [tab]: error?.message || '加载失败' }))
        }
      }
    })()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [tab, cache, retryTick])

  const retryTab = useCallback((id) => {
    setErrors((state) => {
      if (!state[id]) return state
      const next = { ...state }
      delete next[id]
      return next
    })
    setRetryTick((value) => value + 1)
  }, [])

  const coreOption = useMemo(() => coreRankingOption(coreSites, dark), [coreSites, dark])
  const snapshotLabel = formatDateTime(manifest?.generatedAt)
  const tabItem = TABS.find((item) => item.id === tab) || TABS[0]

  return (
    <div className="min-h-screen bg-[#f3f6f1] dark:bg-[#0b100d]">
      <PageContainer width="wide" className="relative z-[1] py-6 md:py-10">
        <header className="relative overflow-hidden rounded-[28px] border border-[#d3dbd2] bg-[#eef2e9]/90 p-5 shadow-[0_24px_80px_rgba(33,60,51,0.08)] dark:border-white/10 dark:bg-[#0d1512]/90 md:p-8 lg:p-10">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#216e61]/10 blur-3xl dark:bg-[#6bcbbb]/10" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-[#b07a2a]/10 blur-3xl dark:bg-[#d6a85a]/10" aria-hidden="true" />
          <div className="relative z-[1] grid gap-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(360px,0.92fr)] lg:items-stretch">
            <div className="flex flex-col">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span className="rounded-full border border-[#216e61]/25 bg-[#216e61]/10 px-3 py-1.5 text-[#18594e] dark:border-[#6bcbbb]/25 dark:bg-[#6bcbbb]/10 dark:text-[#a8e0d4]">
                  公开数据镜像
                </span>
                <a
                  href={TRANSIT_SOURCE.siteUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1 rounded-full border border-[#c5d0c6] bg-white/55 px-3 py-1.5 text-[#496058] no-underline hover:border-[#6a8b7f] dark:border-white/10 dark:bg-white/5 dark:text-[#a5b7b0]"
                >
                  来源：{TRANSIT_SOURCE.name}
                  <IconArrowUpRight size={13} aria-hidden="true" />
                </a>
                <span className="font-mono text-[#77837d] dark:text-[#8f9d97]">SNAPSHOT {snapshotLabel}</span>
              </div>
              <p className="mt-6 font-mono text-[11px] font-bold uppercase tracking-[0.28em] text-[#1c7467] dark:text-[#64c7b6]">AI Relay &amp; Model Observatory</p>
              <h1 className="mt-3 font-serif text-[40px] font-black leading-[1.02] tracking-[-0.045em] text-[#0e1814] dark:text-white sm:text-[54px] lg:text-[64px]">
                中转站，<br />
                <span className="text-[#216e61] dark:text-[#6bcbbb]">摊开看。</span>
              </h1>
              <p className="mt-5 max-w-2xl text-[14px] leading-7 text-[#4e6059] dark:text-[#aab9b3] md:text-[15px]">
                收录 {formatNumber(summary?.siteTotal ?? 375)} 家站点，抽取 {formatNumber(summary?.coreSiteCount ?? coreSites.length)} 份核心档案，把近 72 小时真实调用、{formatNumber(summary?.offerCount ?? 5257)} 条模型报价、公开众测、隔离 Bench 与官方外部雷达放进同一张市场化观察面板。
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => selectTab('pricing', true)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#143f37] px-5 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-[#0b302a] dark:bg-[#75d0bf] dark:text-[#07130f]"
                >
                  看模型报价
                  <IconChartBar size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => selectTab('monitoring', true)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#bdc9be] bg-white/55 px-5 text-sm font-bold text-[#315e56] transition hover:-translate-y-0.5 dark:border-white/10 dark:bg-white/5 dark:text-[#a5b7b0]"
                >
                  看可用性监测
                  <IconActivity size={16} aria-hidden="true" />
                </button>
                <SharePageButton title="中转服务总览" text="AI 中转站排行、72h 实测可用率、模型比价、公开众测、Bench 与官方雷达。" url={PAGE_URL} />
              </div>
              <p className="mt-5 max-w-2xl text-[11px] leading-5 text-[#77837d] dark:text-[#8f9d97]">
                {TRANSIT_SOURCE.disclaimer} 缺测、未判定与未监测均保留为空，不补造数值。
              </p>
            </div>
            <div className="flex min-h-[320px] flex-col rounded-3xl border border-[#d3dbd2] bg-white/70 p-4 dark:border-white/10 dark:bg-white/[0.03] md:p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#1c7467] dark:text-[#64c7b6]">Scoreboard</p>
                  <h2 className="mt-1 font-serif text-[1.2rem] font-bold text-[#15201c] dark:text-white">综合评分 · 前 12</h2>
                </div>
                <span className="rounded-full border border-[#d8ddd5] px-2.5 py-1 font-mono text-[10px] text-[#69756f] dark:border-white/10 dark:text-[#9ca9a3]">72h 实测口径</span>
              </div>
              <TransitChart
                option={coreOption}
                height={330}
                className="mt-2 flex-1"
                label="核心站点综合评分前十二名横向条形图"
              />
            </div>
          </div>
        </header>

        <section className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-label="市场快照关键指标">
          <KpiTile
            label="收录站点"
            value={formatNumber(summary?.siteTotal)}
            hint={`核心档案 ${formatNumber(summary?.coreSiteCount ?? coreSites.length)} · 目录 ${formatNumber(manifest?.directoryTotal)}`}
          />
          <KpiTile
            label="72h 实测通过率"
            value={formatPercent(summary?.monitoringAvailability)}
            hint={`${formatNumber(summary?.monitoringPassed)} / ${formatNumber(summary?.monitoringSamples)} 次真实调用`}
            accent
          />
          <KpiTile
            label="监测通道"
            value={formatNumber(summary?.monitoringChannels)}
            hint={`覆盖 ${formatNumber(summary?.monitoredSites)} 家站点`}
          />
          <KpiTile
            label="模型报价"
            value={formatNumber(summary?.offerCount)}
            hint={`${formatNumber(summary?.offerModels)} 个模型 · ${formatNumber(summary?.offerSites)} 家站点`}
          />
          <KpiTile
            label="Bench / 众测"
            value={`${formatNumber(summary?.benchPassed)} / ${formatNumber(summary?.benchAttempts)}`}
            hint={`众测 ${summary?.crowdQuestions ?? '—'} 题 · ${formatNumber(summary?.crowdEntries)} 条记录`}
          />
        </section>

        <nav className="mt-8 flex gap-2 overflow-x-auto pb-1" aria-label="中转服务总览分区">
          {TABS.map((item) => {
            const Icon = item.icon
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => selectTab(item.id)}
                className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[12px] font-bold transition ${
                  active
                    ? 'border-[#143f37] bg-[#143f37] text-white shadow-sm dark:border-[#6bcbbb] dark:bg-[#6bcbbb] dark:text-[#07130f]'
                    : 'border-[#d3dbd2] bg-white/60 text-[#4f5b56] hover:border-[#9db5ab] dark:border-white/10 dark:bg-white/[0.03] dark:text-[#b7c4bf]'
                }`}
              >
                <Icon size={15} aria-hidden="true" />
                {item.label}
              </button>
            )
          })}
        </nav>

        <section ref={panelRef} className="mt-2 scroll-mt-4" aria-live="polite" aria-label={`${tabItem.label}面板`}>
          {tab === 'core' ? <CorePanel sites={coreSites} dark={dark} /> : null}
          {tab === 'monitoring' && (cache.monitoring ? <MonitoringPanel payload={cache.monitoring} dark={dark} /> : errors.monitoring ? <PanelError label="可用性监测" message={errors.monitoring} onRetry={() => retryTab('monitoring')} /> : <PanelSkeleton label="可用性监测" />)}
          {tab === 'pricing' && (cache.pricing ? <PricingPanel dictionary={cache.pricing} dark={dark} /> : errors.pricing ? <PanelError label="模型比价" message={errors.pricing} onRetry={() => retryTab('pricing')} /> : <PanelSkeleton label="模型比价" />)}
          {tab === 'radar' && (cache.radar ? <RadarPanel payload={cache.radar} dark={dark} /> : errors.radar ? <PanelError label="官方雷达" message={errors.radar} onRetry={() => retryTab('radar')} /> : <PanelSkeleton label="官方雷达" />)}
          {tab === 'crowd' && (cache.crowd ? <CrowdPanel payload={cache.crowd} dark={dark} /> : errors.crowd ? <PanelError label="公开众测" message={errors.crowd} onRetry={() => retryTab('crowd')} /> : <PanelSkeleton label="公开众测" />)}
          {tab === 'bench' && (cache.bench ? <BenchPanel payload={cache.bench} dark={dark} /> : errors.bench ? <PanelError label="编程 Bench" message={errors.bench} onRetry={() => retryTab('bench')} /> : <PanelSkeleton label="编程 Bench" />)}
          {tab === 'directory' && (cache.directory ? <DirectoryPanel payload={cache.directory} /> : errors.directory ? <PanelError label="站点目录" message={errors.directory} onRetry={() => retryTab('directory')} /> : <PanelSkeleton label="站点目录" />)}
        </section>

        <footer className="mt-10 flex flex-col gap-3 rounded-3xl border border-[#d8ddd5] bg-white/50 px-5 py-4 text-[12px] leading-6 text-[#5d6963] dark:border-white/10 dark:bg-white/[0.03] dark:text-[#9eaaa5] md:flex-row md:items-center md:justify-between">
          <p className="m-0 max-w-3xl">
            数据镜像自{' '}
            <a href={TRANSIT_SOURCE.siteUrl} target="_blank" rel="noreferrer noopener" className="font-semibold text-[#216e61] no-underline hover:underline dark:text-[#6bcbbb]">
              中转查
            </a>{' '}
            公开只读接口，快照生成于 {snapshotLabel}；仅作公开资料与监测观察，不构成资金安全或充值建议。站内另有{' '}
            <Link href="/claude-relay-market" className="font-semibold text-[#216e61] no-underline hover:underline dark:text-[#6bcbbb]">
              Claude 中转市场全景
            </Link>
            。
          </p>
          <p className="m-0 shrink-0 font-mono text-[10px] text-[#8a948e] dark:text-[#7c8781]">
            本机更新：npm run transit:snapshot
          </p>
        </footer>
      </PageContainer>
    </div>
  )
}
