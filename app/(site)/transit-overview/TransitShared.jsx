'use client'

import { useTheme } from 'next-themes'
import { IconExternalLink, IconRefresh } from '@tabler/icons-react'

import { TRANSIT_SOURCE } from '../../../lib/transit/transitSource'
import { formatNumber, formatPercent } from '../../../lib/transit/transitFormat'

export function useChartDark() {
  const { resolvedTheme } = useTheme()
  return resolvedTheme === 'dark'
}

export function SourceLink({ slug, children, className = '' }) {
  return (
    <a
      href={`${TRANSIT_SOURCE.siteUrl}/transit/info/${encodeURIComponent(slug || '')}`}
      target="_blank"
      rel="noreferrer noopener"
      className={`inline-flex items-center gap-1 no-underline hover:underline ${className}`}
    >
      {children}
      <IconExternalLink size={11} aria-hidden="true" />
    </a>
  )
}

const FAMILY_TAG = {
  Claude: 'border-[#216e61]/25 bg-[#216e61]/10 text-[#18594e] dark:border-[#6bcbbb]/25 dark:bg-[#6bcbbb]/10 dark:text-[#a8e0d4]',
  GPT: 'border-[#b07a2a]/25 bg-[#b07a2a]/10 text-[#7a4b14] dark:border-[#d6a85a]/25 dark:bg-[#d6a85a]/10 dark:text-[#ecd0a0]',
  Gemini: 'border-[#3b6f9e]/25 bg-[#3b6f9e]/10 text-[#2b5377] dark:border-[#84b4e0]/25 dark:bg-[#84b4e0]/10 dark:text-[#b9d9f5]',
  DeepSeek: 'border-[#7a5aa6]/25 bg-[#7a5aa6]/10 text-[#563a7f] dark:border-[#b59bdb]/25 dark:bg-[#b59bdb]/10 dark:text-[#d9c7f2]',
  Grok: 'border-[#b0433a]/25 bg-[#b0433a]/10 text-[#8a2f27] dark:border-[#e08a80]/25 dark:bg-[#e08a80]/10 dark:text-[#f1b6af]',
}

export function familyTagClass(family) {
  return FAMILY_TAG[family] || 'border-[#8a948e]/25 bg-[#8a948e]/10 text-[#4f5b56] dark:border-white/15 dark:bg-white/[0.05] dark:text-[#b7c4bf]'
}

const CHANNEL_TAG = {
  常规按量分组: 'border-[#216e61]/25 bg-[#216e61]/10 text-[#18594e] dark:border-[#6bcbbb]/25 dark:bg-[#6bcbbb]/10 dark:text-[#a8e0d4]',
  超低倍特惠池: 'border-[#b07a2a]/25 bg-[#b07a2a]/10 text-[#7a4b14] dark:border-[#d6a85a]/25 dark:bg-[#d6a85a]/10 dark:text-[#ecd0a0]',
  '官转通道（待核验）': 'border-[#3b6f9e]/25 bg-[#3b6f9e]/10 text-[#2b5377] dark:border-[#84b4e0]/25 dark:bg-[#84b4e0]/10 dark:text-[#b9d9f5]',
  订阅额度扣减: 'border-[#7a5aa6]/25 bg-[#7a5aa6]/10 text-[#563a7f] dark:border-[#b59bdb]/25 dark:bg-[#b59bdb]/10 dark:text-[#d9c7f2]',
}

export function channelTagClass(label) {
  return CHANNEL_TAG[label] || 'border-[#8a948e]/25 bg-[#8a948e]/10 text-[#4f5b56] dark:border-white/15 dark:bg-white/[0.05] dark:text-[#b7c4bf]'
}

const VENDOR_LABELS = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  google: 'Google',
  other: '其他',
  deepseek: 'DeepSeek',
  qwen: 'Qwen',
  xai: 'xAI',
  gemini: 'Gemini',
  moonshot: 'Moonshot',
  grok: 'Grok',
  bytedance: '字节',
  zhipu: '智谱',
  minimax: 'MiniMax',
  xiaomi: '小米',
  tencent: '腾讯',
}

export function vendorLabel(vendor) {
  return VENDOR_LABELS[vendor] || vendor
}

const PASS_CLS = 'border-[#216e61]/25 bg-[#216e61]/10 text-[#18594e] dark:border-[#6bcbbb]/25 dark:bg-[#6bcbbb]/10 dark:text-[#a8e0d4]'
const FAIL_CLS = 'border-[#b0433a]/25 bg-[#b0433a]/10 text-[#8a2f27] dark:border-[#e08a80]/25 dark:bg-[#e08a80]/10 dark:text-[#f1b6af]'
const WARN_CLS = 'border-[#b07a2a]/25 bg-[#b07a2a]/10 text-[#7a4b14] dark:border-[#d6a85a]/25 dark:bg-[#d6a85a]/10 dark:text-[#ecd0a0]'
const NEUTRAL_CLS = 'border-[#8a948e]/25 bg-[#8a948e]/10 text-[#4f5b56] dark:border-white/15 dark:bg-white/[0.05] dark:text-[#b7c4bf]'
const BLUE_CLS = 'border-[#3b6f9e]/25 bg-[#3b6f9e]/10 text-[#2b5377] dark:border-[#84b4e0]/25 dark:bg-[#84b4e0]/10 dark:text-[#b9d9f5]'

export const MUTED_TAG_CLS = 'border-[#d8ddd5] bg-white/40 text-[#69756f] dark:border-white/10 dark:bg-white/[0.03] dark:text-[#9ca9a3]'

export const PASS_TAG_CLS = PASS_CLS
export const FAIL_TAG_CLS = FAIL_CLS
export const WARN_TAG_CLS = WARN_CLS
export const NEUTRAL_TAG_CLS = NEUTRAL_CLS
export const BLUE_TAG_CLS = BLUE_CLS

export function verdictMeta(verdict) {
  if (verdict === 'passed') return { label: '通过', cls: PASS_CLS }
  if (verdict === 'failed') return { label: '未通过', cls: FAIL_CLS }
  if (verdict === 'error') return { label: '错误', cls: WARN_CLS }
  if (verdict === 'partial') return { label: '部分通过', cls: WARN_CLS }
  return { label: '未判定', cls: NEUTRAL_CLS }
}

export function tierMeta(tier) {
  if (tier === 'relay') return { label: '中转', cls: PASS_CLS }
  if (tier === 'reference') return { label: '参照', cls: BLUE_CLS }
  if (tier === 'official') return { label: '官方', cls: WARN_CLS }
  return { label: tier || '未知', cls: NEUTRAL_CLS }
}

export function formatCostUsd(value) {
  if (value == null || Number.isNaN(Number(value))) return '—'
  const numeric = Number(value)
  return `$${numeric < 0.001 ? numeric.toFixed(5) : numeric.toFixed(4)}`
}

export function KpiTile({ label, value, hint, accent = false }) {
  return (
    <div
      className={`rounded-2xl border p-4 ${
        accent
          ? 'border-[#216e61]/25 bg-[#143f37] text-white dark:border-[#6bcbbb]/25 dark:bg-[#0f2b25]'
          : 'border-[#d8ddd5] bg-white/60 text-[#15201c] dark:border-white/10 dark:bg-white/[0.03] dark:text-white'
      }`}
    >
      <p className={`font-mono text-[10px] uppercase tracking-[0.18em] ${accent ? 'text-white/60' : 'text-[#74807a] dark:text-[#8b978f]'}`}>{label}</p>
      <p className="mt-2 text-[1.5rem] font-black leading-none tracking-tight tabular-nums">{value}</p>
      {hint ? <p className={`mt-2 text-[11px] leading-5 ${accent ? 'text-white/70' : 'text-[#69756f] dark:text-[#9ca9a3]'}`}>{hint}</p> : null}
    </div>
  )
}

export function Pill({ children, className = '' }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold ${className}`}>{children}</span>
}

export function Meter({ value, width = 'w-20' }) {
  const numeric = value == null || Number.isNaN(Number(value)) ? null : Number(value)
  const pct = numeric == null ? 0 : Math.max(0, Math.min(100, numeric * 100))
  const tone =
    numeric == null
      ? 'bg-[#b8c2bc] dark:bg-white/20'
      : numeric >= 0.98
        ? 'bg-[#216e61] dark:bg-[#6bcbbb]'
        : numeric >= 0.9
          ? 'bg-[#b07a2a] dark:bg-[#d6a85a]'
          : 'bg-[#b0433a] dark:bg-[#e08a80]'
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`h-1.5 overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/10 ${width}`} aria-hidden="true">
        <span className={`block h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
      </span>
      <span className="font-mono text-[11px] font-bold tabular-nums text-[#26332e] dark:text-[#dbe5e1]">{formatPercent(numeric)}</span>
    </span>
  )
}

export function Sparkbars({ series = [] }) {
  return (
    <span className="inline-flex h-5 w-24 items-end gap-px" aria-hidden="true">
      {series.map((bucket, index) => {
        if (!Array.isArray(bucket) || !(Number(bucket[0]) > 0)) {
          return <span key={index} className="h-[3px] flex-1 rounded-sm bg-black/[0.08] dark:bg-white/10" />
        }
        const ratio = Math.max(0, Math.min(1, Number(bucket[1]) / Number(bucket[0])))
        const tone =
          ratio >= 0.99
            ? 'bg-[#216e61]/85 dark:bg-[#6bcbbb]/80'
            : ratio >= 0.9
              ? 'bg-[#b07a2a]/85 dark:bg-[#d6a85a]/80'
              : 'bg-[#b0433a]/85 dark:bg-[#e08a80]/80'
        return (
          <span
            key={index}
            className={`flex-1 rounded-sm ${tone}`}
            style={{ height: `${Math.max(18, ratio * 100)}%` }}
            title={`已通过 ${bucket[1]}/${bucket[0]}`}
          />
        )
      })}
    </span>
  )
}

export function FilterChip({ active = false, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-8 shrink-0 items-center rounded-full border px-3 text-[11px] font-bold transition ${
        active
          ? 'border-[#216e61] bg-[#216e61] text-white dark:border-[#6bcbbb] dark:bg-[#6bcbbb] dark:text-[#07130f]'
          : 'border-[#d8ddd5] bg-white/50 text-[#4f5b56] hover:border-[#9db5ab] dark:border-white/10 dark:bg-white/[0.03] dark:text-[#b7c4bf]'
      }`}
    >
      {children}
    </button>
  )
}

export function Pagination({ page, pageCount, total, onChange }) {
  if (pageCount <= 1) return null
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#69756f] dark:text-[#9ca9a3]">
      <button
        type="button"
        disabled={page <= 0}
        onClick={() => onChange(Math.max(0, page - 1))}
        className="min-h-9 rounded-full border border-[#d8ddd5] px-4 font-semibold text-[#26332e] disabled:opacity-40 dark:border-white/15 dark:text-[#dbe5e1]"
      >
        上一页
      </button>
      <span className="tabular-nums">第 {page + 1} / {pageCount} 页 · 共 {formatNumber(total)} 条</span>
      <button
        type="button"
        disabled={page >= pageCount - 1}
        onClick={() => onChange(Math.min(pageCount - 1, page + 1))}
        className="min-h-9 rounded-full border border-[#d8ddd5] px-4 font-semibold text-[#26332e] disabled:opacity-40 dark:border-white/15 dark:text-[#dbe5e1]"
      >
        下一页
      </button>
    </div>
  )
}

export function PanelSkeleton({ label }) {
  return (
    <div role="status" aria-live="polite" className="rounded-3xl border border-[#d8ddd5] bg-white/50 p-5 dark:border-white/10 dark:bg-white/[0.025]">
      <span className="sr-only">正在加载{label}…</span>
      <div className="h-4 w-36 animate-pulse rounded bg-black/[0.07] dark:bg-white/10" />
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="h-72 animate-pulse rounded-2xl bg-black/[0.05] dark:bg-white/[0.05]" />
        <div className="h-72 animate-pulse rounded-2xl bg-black/[0.05] dark:bg-white/[0.05]" />
      </div>
      <div className="mt-4 space-y-2">
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="h-9 animate-pulse rounded-xl bg-black/[0.04] dark:bg-white/[0.04]" />
        ))}
      </div>
    </div>
  )
}

export function PanelError({ label, message, onRetry }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#b0433a]/25 bg-[#fbe9e7]/60 px-5 py-4 text-sm text-[#8a2f27] dark:border-[#e08a80]/25 dark:bg-[#e08a80]/10 dark:text-[#f1b6af]">
      <span>{label}加载失败{message ? `：${message}` : '。'}</span>
      <button type="button" onClick={onRetry} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-current px-4 text-[12px] font-bold">
        <IconRefresh size={14} aria-hidden="true" />
        重新加载
      </button>
    </div>
  )
}

export function PanelHeading({ eyebrow, title, description, right }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#74807a] dark:text-[#8b978f]">{eyebrow}</p>
        <h2 className="mt-1 font-serif text-[1.45rem] font-bold tracking-tight text-[#15201c] dark:text-white">{title}</h2>
        {description ? <p className="mt-1.5 max-w-3xl text-[12px] leading-6 text-[#69756f] dark:text-[#9ca9a3]">{description}</p> : null}
      </div>
      {right ? <div className="shrink-0 max-w-full">{right}</div> : null}
    </div>
  )
}
