'use client'

import { useMemo, useState } from 'react'

import TransitChart from './TransitChart'
import {
  KpiTile,
  PanelHeading,
  Pill,
  formatCostUsd,
  tierMeta,
  verdictMeta,
} from './TransitShared'
import {
  crowdQuestionOption,
  crowdTargetOption,
} from '../../../lib/transit/transitCharts'
import {
  formatDateTime,
  formatLatencyMs,
  formatNumber,
  formatPercent,
} from '../../../lib/transit/transitFormat'

const EMPTY_QUESTIONS = []

export default function CrowdPanel({ payload, dark = false }) {
  const questions = payload?.questions || EMPTY_QUESTIONS
  const [questionId, setQuestionId] = useState(() => questions[0]?.questionId || '')
  const question = questions.find((item) => item.questionId === questionId) || questions[0]
  const entries = question?.entries || []

  const totals = useMemo(() => {
    const counts = { passed: 0, failed: 0, partial: 0, unknown: 0 }
    for (const item of questions) {
      for (const entry of item.entries || []) {
        if (entry.verdict === 'passed') counts.passed += 1
        else if (entry.verdict === 'failed') counts.failed += 1
        else if (entry.verdict === 'partial') counts.partial += 1
        else counts.unknown += 1
      }
    }
    return { ...counts, total: counts.passed + counts.failed + counts.partial + counts.unknown }
  }, [questions])

  const questionOption = useMemo(() => crowdQuestionOption(questions, dark), [questions, dark])
  const targetOption = useMemo(() => crowdTargetOption(questions, dark), [questions, dark])

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="众测题目" value={formatNumber(payload?.totalQuestions || questions.length)} hint="固定题库横向 PK" />
        <KpiTile label="运行记录" value={formatNumber(totals.total)} hint={`通过 ${formatNumber(totals.passed)} · 未通过 ${formatNumber(totals.failed)}`} />
        <KpiTile label="部分通过 / 未判定" value={`${formatNumber(totals.partial)} / ${formatNumber(totals.unknown)}`} hint="未判定单列，不按失败混算" />
        <KpiTile label="通过占比" value={formatPercent(totals.total ? totals.passed / totals.total : null)} hint="通过记录 / 全部记录（含未判定）" accent />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-3xl border border-[#d8ddd5] bg-white/60 p-5 dark:border-white/10 dark:bg-white/[0.03]">
          <PanelHeading
            eyebrow="By question"
            title="各题判定分布"
            description="按公开题汇总运行判定；未判定记录单独显示，避免把无结果算成失败。"
          />
          <TransitChart
            option={questionOption}
            height={Math.max(320, questions.length * 34 + 70)}
            label="公开众测各题通过、部分通过、未通过与未判定分布堆叠条形图"
          />
        </section>
        <section className="rounded-3xl border border-[#d8ddd5] bg-white/60 p-5 dark:border-white/10 dark:bg-white/[0.03]">
          <PanelHeading
            eyebrow="By target"
            title="目标站通过率"
            description="取运行记录最多的 12 个目标站，按通过率从高到低排列；样本差异较大，仅作公开快照观察。"
          />
          <TransitChart option={targetOption} height={360} label="公开众测各目标站通过率横向条形图" />
        </section>
      </div>

      <section className="overflow-hidden rounded-3xl border border-[#d8ddd5] bg-white/60 dark:border-white/10 dark:bg-white/[0.03]">
        <div className="border-b border-[#d8ddd5] px-5 py-4 dark:border-white/10">
          <PanelHeading
            eyebrow="Run detail"
            title={question?.questionTitle || '题目明细'}
            description={`${question?.category || '未分类'} · 期望答案 ${question?.expectedAnswer ?? '—'} · 共 ${entries.length} 条运行记录`}
            right={
              <label className="block">
                <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#74807a] dark:text-[#8b978f]">切换题目</span>
                <select
                  value={question?.questionId || ''}
                  onChange={(event) => setQuestionId(event.target.value)}
                  className="min-h-10 w-full min-w-[240px] max-w-[360px] rounded-full border border-[#d8ddd5] bg-white px-4 text-[12px] font-bold text-[#15201c] outline-none dark:border-white/10 dark:bg-[#111923] dark:text-white"
                >
                  {questions.map((item) => (
                    <option key={item.questionId} value={item.questionId}>{item.questionTitle || item.questionId}（{item.entries?.length || 0}）</option>
                  ))}
                </select>
              </label>
            }
          />
        </div>
        <div className="max-h-[560px] overflow-auto">
          <table className="w-full min-w-[1040px] border-collapse text-left text-xs">
            <thead className="sticky top-0 z-[1]">
              <tr className="border-b border-[#d8ddd5] bg-[#f6f8f5] text-[#74807a] dark:border-white/10 dark:bg-[#111916] dark:text-[#8b978f]">
                {['目标站', '分组', '层级', '提交模型 / 实际模型', '判定', '耗时', 'TPS', '费用', '时间'].map((label) => (
                  <th key={label} className="whitespace-nowrap px-4 py-3 font-mono text-[10px] uppercase tracking-[0.14em]">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, index) => {
                const meta = verdictMeta(entry.verdict || 'unknown')
                const tier = tierMeta(entry.sampleTier)
                return (
                  <tr key={`${entry.targetHost}-${entry.createdAt}-${index}`} className="border-b border-[#e8ece7] align-top last:border-0 hover:bg-black/[0.02] dark:border-white/[0.06] dark:hover:bg-white/[0.02]">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] font-bold text-[#15201c] dark:text-white">{entry.targetHost}</td>
                    <td className="max-w-[180px] px-4 py-3 text-[11px] leading-5 text-[#4f5b56] dark:text-[#aab5b1]">
                      {entry.groupName || '—'}
                      {entry.groupMultiplier != null ? <span className="ml-1 font-mono text-[10px]">×{entry.groupMultiplier}</span> : null}
                    </td>
                    <td className="px-4 py-3"><Pill className={tier.cls}>{tier.label}</Pill></td>
                    <td className="px-4 py-3 font-mono text-[10px] leading-5 text-[#26332e] dark:text-[#dbe5e1]">
                      <span className="block">{entry.submittedModel || '—'}</span>
                      {entry.actualModel && entry.actualModel !== entry.submittedModel ? (
                        <span className="block text-[#74807a]">实际 {entry.actualModel}</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3"><Pill className={meta.cls}>{meta.label}</Pill></td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] tabular-nums">{formatLatencyMs(entry.totalMs)}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] tabular-nums">{entry.outputTps != null ? formatNumber(entry.outputTps, 2) : '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] tabular-nums">{formatCostUsd(entry.cost)}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-[#69756f] dark:text-[#9ca9a3]">{formatDateTime(entry.createdAt)}</td>
                  </tr>
                )
              })}
              {!entries.length ? (
                <tr><td colSpan={9} className="px-4 py-10 text-center text-[12px] text-[#74807a]">该题暂无运行记录。</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
