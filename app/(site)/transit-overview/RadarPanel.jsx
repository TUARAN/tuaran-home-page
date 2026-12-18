'use client'

import { useMemo, useState } from 'react'
import { IconExternalLink } from '@tabler/icons-react'

import TransitChart from './TransitChart'
import { PanelHeading } from './TransitShared'
import { radarSeriesOption } from '../../../lib/transit/transitCharts'
import {
  formatDateTime,
  formatNumber,
} from '../../../lib/transit/transitFormat'

const RADAR_LABELS = {
  gpt: 'GPT / Codex',
  claude: 'Claude Code',
  gemini: 'Gemini',
}

function radarLabel(vendor) {
  return RADAR_LABELS[vendor] || vendor
}

export default function RadarPanel({ payload, dark = false }) {
  const vendors = useMemo(() => Object.values(payload?.vendors || {}), [payload])
  const [vendorKey, setVendorKey] = useState(() => vendors[0]?.vendor || '')
  const activeVendor = vendors.find((vendor) => vendor.vendor === vendorKey) || vendors[0]

  const chartOption = useMemo(() => radarSeriesOption(activeVendor, dark), [activeVendor, dark])
  const matrixRows = activeVendor?.matrixRows || []
  const cellHeaders = (matrixRows[0]?.cells || []).map((cell, index) => cell.effort || `档 ${index + 1}`)

  if (!activeVendor) {
    return <p className="text-sm text-[#69756f] dark:text-[#9ca9a3]">暂无雷达快照。</p>
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 md:grid-cols-3">
        {vendors.map((vendor) => {
          const active = vendor.vendor === activeVendor.vendor
          return (
            <button
              key={vendor.vendor}
              type="button"
              onClick={() => setVendorKey(vendor.vendor)}
              aria-pressed={active}
              className={`rounded-3xl border p-4 text-left transition ${
                active
                  ? 'border-[#216e61] bg-[#143f37] text-white shadow-[0_18px_40px_rgba(20,63,55,0.18)] dark:border-[#6bcbbb] dark:bg-[#0f2b25]'
                  : 'border-[#d8ddd5] bg-white/60 text-[#15201c] hover:border-[#9db5ab] dark:border-white/10 dark:bg-white/[0.03] dark:text-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`truncate font-mono text-[10px] uppercase tracking-[0.18em] ${active ? 'text-white/60' : 'text-[#74807a] dark:text-[#8b978f]'}`}>
                  {vendor.sourceName || vendor.vendor}
                </span>
                <span className={`shrink-0 font-mono text-[10px] ${active ? 'text-white/55' : 'text-[#74807a] dark:text-[#8b978f]'}`}>
                  {formatDateTime(vendor.observedAt).slice(5, 16)}
                </span>
              </div>
              <p className="mt-3 font-serif text-[1.25rem] font-bold">{radarLabel(vendor.vendor)}</p>
              <p className={`mt-2 text-[1.65rem] font-black leading-none tracking-tight tabular-nums ${active ? 'text-white' : 'text-[#216e61] dark:text-[#6bcbbb]'}`}>
                {vendor.headline?.value || '—'}
              </p>
              <p className={`mt-2 text-[11px] leading-5 ${active ? 'text-white/70' : 'text-[#69756f] dark:text-[#9ca9a3]'}`}>
                {vendor.headline?.label || '外部雷达快照'}{vendor.headline?.sub ? ` · ${vendor.headline.sub}` : ''}
              </p>
            </button>
          )
        })}
      </div>

      <section className="rounded-3xl border border-[#d8ddd5] bg-white/60 p-5 dark:border-white/10 dark:bg-white/[0.03]">
        <PanelHeading
          eyebrow="External radar"
          title={`${radarLabel(activeVendor.vendor)} 走势`}
          description={activeVendor.headline?.sub || '外部官方雷达快照'}
          right={
            activeVendor.sourceUrl ? (
              <a
                href={activeVendor.sourceUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#216e61] no-underline hover:underline dark:text-[#6bcbbb]"
              >
                查看原始来源
                <IconExternalLink size={12} aria-hidden="true" />
              </a>
            ) : null
          }
        />
        {chartOption ? (
          <TransitChart option={chartOption} height={360} label={`${activeVendor.sourceName || activeVendor.vendor} 官方模型得分走势折线图`} />
        ) : (
          <p className="text-sm text-[#69756f] dark:text-[#9ca9a3]">暂无走势数据。</p>
        )}
      </section>

      <section className="overflow-hidden rounded-3xl border border-[#d8ddd5] bg-white/60 dark:border-white/10 dark:bg-white/[0.03]">
        <div className="border-b border-[#d8ddd5] px-5 py-4 dark:border-white/10">
          <PanelHeading
            eyebrow="Score matrix"
            title="分档得分矩阵"
            description="颜色越深表示得分越高；缺测保持「—」。外部雷达只反映官方原版模型的波动参照，不与中转站实测榜单混排。"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#d8ddd5] bg-[#f6f8f5]/80 text-[#74807a] dark:border-white/10 dark:bg-white/[0.03] dark:text-[#8b978f]">
                <th className="px-4 py-3 font-mono text-[10px] uppercase tracking-[0.14em]">模型</th>
                {cellHeaders.map((header) => (
                  <th key={header} className="px-4 py-3 font-mono text-[10px] uppercase tracking-[0.14em]">{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrixRows.map((row) => (
                <tr key={row.modelId || row.modelName} className="border-b border-[#e8ece7] last:border-0 dark:border-white/[0.06]">
                  <td className="whitespace-nowrap px-4 py-3 font-bold text-[#15201c] dark:text-white">{row.modelName || row.modelId}</td>
                  {(row.cells || []).map((cell, index) => {
                    const score = cell.score
                    const scoreMax = Number(activeVendor.scoreMax) || 150
                    const ratio = score == null ? 0 : Math.max(0, Math.min(1, Number(score) / scoreMax))
                    const background = score == null
                      ? undefined
                      : dark
                        ? `rgba(107, 203, 187, ${0.06 + ratio * 0.22})`
                        : `rgba(33, 110, 97, ${0.05 + ratio * 0.2})`
                    return (
                      <td key={index} className="px-4 py-3" style={{ background }}>
                        <span className="block font-mono text-[12px] font-black tabular-nums text-[#15201c] dark:text-white">
                          {score != null ? formatNumber(score, 2) : '—'}
                        </span>
                        {Array.isArray(cell.interval) ? (
                          <span className="mt-0.5 block font-mono text-[10px] text-[#69756f] dark:text-[#9ca9a3]">
                            {formatNumber(cell.interval[0], 1)}–{formatNumber(cell.interval[1], 1)}
                          </span>
                        ) : null}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-[#e4e8e1] px-5 py-3 text-[11px] leading-5 text-[#74807a] dark:border-white/[0.06] dark:text-[#8b978f]">
          {activeVendor.disclaimer || '数据来自外部第三方公开页面，仅作官方模型能力波动参照。'}
          {' '}观察时间 {formatDateTime(activeVendor.observedAt)}。
        </p>
      </section>
    </div>
  )
}
