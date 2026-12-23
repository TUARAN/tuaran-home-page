'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { IconAdjustmentsHorizontal, IconAlertTriangle, IconCalendarTime, IconChevronRight, IconClipboard, IconExternalLink, IconNote, IconPlayerPause, IconPlayerPlay, IconRefresh, IconSearch, IconTrash, IconX } from '@tabler/icons-react'

import { RESULT_STATUS_LABELS } from '../../../../lib/distribution/harness'
import { CONTENT_SHAPE_FILTER_OPTIONS, contentShapeLabel, platformModeLabel } from '../../../../lib/distribution/shapes'
import { shortPlatformProduct } from '../../../../lib/distribution/shortPlatformLabels'
import { DISTRIBUTION_PLATFORMS, distributionPlatformShortLabel } from '../../../../lib/distribution/platforms'
import { executorLabel, jobExecutors } from '../../../../lib/distribution/executors'
import { DISTRIBUTION_JOB_INVOKERS, invokedByLabel } from '../../../../lib/distribution/invokers'
import { RETRO_CAUSES, RETRO_ISSUE_CATEGORIES } from '../../../../lib/distribution/retro'
import { DISTRIBUTION_STATUS_FILTER_OPTIONS, distributionDisplayStatus } from '../../../../lib/distribution/status'
import { buildDistributionClaimPrompt } from '../../../../lib/distribution/taskPrompt'
import { copyPlainText } from '../../../../lib/content/contentClipboard'
import AdminButton from '../../components/ui/AdminButton'
import AdminPagination from '../../components/ui/AdminPagination'
import DataTable from '../../components/ui/DataTable'
import Section from '../../components/ui/Section'
import StatusPill from '../../components/ui/StatusPill'
import { Disclosure, DistributionHistory, PlatformProgress, ProgressFilters } from './DistributionOverview'
import {
  applyVisibleSelection,
  pruneSelectedPaths,
  toggleSelectedPath,
  visibleSelectionState,
} from '../articles/research-import/researchApprovalSelection'

const DEFAULT_FILTERS = { shape: 'article', progress: '', platform: '', status: '', executor: '', invokedBy: '', query: '' }
const JOBS_PAGE_SIZE = 10
const EXECUTOR_PAGE_SIZE = 5

function JobsPagination({ page, total, pageSize, onChange }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  if (pages <= 1) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#686962] dark:text-gray-400">
      <span>共 {total} 条 · 第 {page} / {pages} 页</span>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="rounded border border-[#d8dad0] bg-white px-2.5 py-1 text-[#3f4039] transition hover:border-[#a37b3c] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#2b3644] dark:bg-[#0e141d] dark:text-gray-200"
        >
          上一页
        </button>
        <button
          type="button"
          disabled={page >= pages}
          onClick={() => onChange(page + 1)}
          className="rounded border border-[#d8dad0] bg-white px-2.5 py-1 text-[#3f4039] transition hover:border-[#a37b3c] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#2b3644] dark:bg-[#0e141d] dark:text-gray-200"
        >
          下一页
        </button>
      </div>
    </div>
  )
}

const RESULT_TONES = { published: 'success', reviewing: 'success', draft: 'warning', failed: 'danger', skipped: 'neutral' }

const controlClass = 'h-9 min-w-0 rounded-md border border-[#d8dad0] bg-white px-2 text-[12px] text-[#3f4039] outline-none focus:border-[#818472] dark:border-[#2d3744] dark:bg-[#10161f] dark:text-gray-200'

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const pick = (type) => parts.find((part) => part.type === type)?.value || ''
  return `${pick('year')}-${pick('month')}-${pick('day')} ${pick('hour')}:${pick('minute')}`
}

function toDatetimeLocal(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const pick = (type) => parts.find((part) => part.type === type)?.value || ''
  return `${pick('year')}-${pick('month')}-${pick('day')}T${pick('hour')}:${pick('minute')}`
}

function datetimeLocalToMs(value) {
  const text = String(value || '').trim()
  if (!text) return NaN
  return Date.parse(`${text.length === 16 ? `${text}:00` : text}+08:00`)
}

function plannedAtOf(job) {
  return job.plannedAt || job.createdAt
}

function hasText(value) {
  return Boolean(value && value.trim() && value.trim() !== '无')
}

function isActive(job) {
  return job.status === 'pending' || job.status === 'claimed'
}

function isPaused(job) {
  return job.status === 'paused'
}

function resultLabel(result, cancelled) {
  if (!result) return cancelled ? '已取消' : '未回报'
  if (result.status === 'reviewing') return '已发布（收稿时审核中）'
  return RESULT_STATUS_LABELS[result.status] || result.status
}

function deviationCount(job) {
  return job.results.filter((result) => hasText(result.playbookDeviation)).length
}

function PlatformResultPill({ platformId, result, cancelled, withLink = true, mode = '' }) {
  const name = mode === 'short'
    ? shortPlatformProduct(platformId).shortLabel
    : distributionPlatformShortLabel(platformId)
  const pill = (
    <StatusPill tone={result ? RESULT_TONES[result.status] : 'neutral'} size="sm" icon={false}>
      {name} · {resultLabel(result, cancelled)}
    </StatusPill>
  )
  if (withLink && result?.articleUrl && /^https?:\/\//.test(result.articleUrl)) {
    return <a href={result.articleUrl} target="_blank" rel="noreferrer" title={result.articleUrl}>{pill}</a>
  }
  return pill
}

const RETRO_SUGGESTION_LABELS = { forSelf: '给自己', forPlaybook: '给手册', forHarness: '给 harness' }

// #743：执行者复盘与接口拒绝事件。
function JobRetroSection({ retro, events = [] }) {
  if (!retro && !events.length) return null
  const suggestions = Object.entries(RETRO_SUGGESTION_LABELS).filter(([key]) => hasText(retro?.suggestions?.[key]))
  return (
    <section className="space-y-2 rounded-lg border border-[#e1e2d9] p-3 dark:border-[#263142]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-[13px] font-semibold">执行复盘</h3>
        {retro ? (
          <span className="text-[11px] text-[#82847a] dark:text-gray-500">
            {executorLabel(retro)} · {formatTime(retro.updatedAt)}
          </span>
        ) : (
          <span className="text-[11px] text-[#82847a] dark:text-gray-500">未提交</span>
        )}
      </div>
      {retro ? <p className="m-0 whitespace-pre-wrap break-words">{retro.summary}</p> : null}
      {retro?.issues?.length ? (
        <ul className="m-0 space-y-1.5 pl-0">
          {retro.issues.map((issue, index) => (
            <li key={index} className="list-none rounded-md bg-[#f4f4ef] px-2.5 py-1.5 dark:bg-[#151c27]">
              <p className="m-0 text-[11px] font-medium text-[#67695d] dark:text-gray-400">
                {RETRO_ISSUE_CATEGORIES[issue.category] || issue.category}
                {' · '}
                {RETRO_CAUSES[issue.cause] || issue.cause}
                {issue.platformId ? ` · ${distributionPlatformShortLabel(issue.platformId)}` : ''}
              </p>
              <p className="m-0 whitespace-pre-wrap break-words">{issue.detail}</p>
            </li>
          ))}
        </ul>
      ) : null}
      {suggestions.map(([key, label]) => (
        <div key={key}>
          <p className="m-0 text-[11px] font-medium text-[#82847a] dark:text-gray-500">改进建议 · {label}</p>
          <p className="m-0 whitespace-pre-wrap break-words">{retro.suggestions[key]}</p>
        </div>
      ))}
      {events.length ? (
        <div className="rounded-md bg-red-50 px-2.5 py-1.5 dark:bg-red-950/30">
          <p className="m-0 text-[11px] font-medium text-red-700 dark:text-red-300">接口拒绝 {events.length} 次</p>
          <ul className="m-0 pl-0">
            {events.map((event, index) => (
              <li key={index} className="list-none break-words text-[12px] text-red-800 dark:text-red-200">
                {formatTime(event.createdAt)} · {event.action || '—'}
                {event.platformId ? ` · ${distributionPlatformShortLabel(event.platformId)}` : ''} · <code>{event.code}</code>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}

const ADMIN_NOTE_MAX = 2000

function JobAdminNoteSection({ job, busy, onSave }) {
  const [draft, setDraft] = useState(job.adminNote || '')
  useEffect(() => {
    setDraft(job.adminNote || '')
  }, [job.id, job.adminNote])
  const dirty = draft !== (job.adminNote || '')
  return (
    <section className="space-y-2 rounded-lg border border-[#e1e2d9] p-3 dark:border-[#263142]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-[13px] font-semibold">站长备注</h3>
        <span className="text-[11px] text-[#82847a] dark:text-gray-500">仅后台可见，不发给智能体</span>
      </div>
      <textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value.slice(0, ADMIN_NOTE_MAX))}
        rows={4}
        placeholder="例如：WorkBuddy 均衡模式，约 380 积分；或记录耗时、换模型原因等。"
        className="w-full resize-y rounded-lg border border-[#d8dad0] bg-white px-3 py-2 text-[12px] leading-5 text-[#3f4039] outline-none focus:border-[#818472] dark:border-[#2d3744] dark:bg-[#0c1118] dark:text-gray-200"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] tabular-nums text-[#82847a] dark:text-gray-500">{draft.length}/{ADMIN_NOTE_MAX}</span>
        <AdminButton type="button" size="sm" disabled={busy || !dirty} onClick={() => onSave(draft)}>
          保存备注
        </AdminButton>
      </div>
    </section>
  )
}

function JobInvokedBySection({ job, busy, onSave }) {
  const saved = DISTRIBUTION_JOB_INVOKERS.includes(job.invokedBy) ? job.invokedBy : 'owner_manual'
  const [draft, setDraft] = useState(saved)
  useEffect(() => {
    setDraft(saved)
  }, [job.id, saved])
  const dirty = draft !== saved
  return (
    <section className="space-y-2 rounded-lg border border-[#e1e2d9] p-3 dark:border-[#263142]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-[13px] font-semibold">调用者</h3>
        <span className="text-[11px] text-[#82847a] dark:text-gray-500">写入任务台列表与筛选，与计划时间无关。</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="任务调用者"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className="min-w-[10rem] rounded-lg border border-[#d8dad0] bg-white px-3 py-1.5 text-[12px] text-[#3f4039] outline-none focus:border-[#818472] dark:border-[#2d3744] dark:bg-[#0c1118] dark:text-gray-200"
        >
          {DISTRIBUTION_JOB_INVOKERS.map((value) => (
            <option key={value} value={value}>{invokedByLabel(value)}</option>
          ))}
        </select>
        <AdminButton type="button" size="sm" disabled={busy || !dirty} onClick={() => onSave(draft)}>
          保存调用者
        </AdminButton>
      </div>
    </section>
  )
}

function passCanReissueClaim(pass) {
  return pass?.status === 'pending'
}

function JobPassesSection({ passes, busy, onCopyPass }) {
  if (!passes || passes.length <= 1) return null
  return (
    <section className="space-y-2 rounded-lg border border-[#e1e2d9] p-3 dark:border-[#263142]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-[13px] font-semibold">各批执行</h3>
        <span className="text-[11px] text-[#82847a] dark:text-gray-500">按 job id 复制对应批次的领取指令；仅待执行批次（待处理 / 排队中）会重签 token。</span>
      </div>
      <ul className="m-0 list-none space-y-2 p-0">
        {passes.map((pass) => {
          const status = distributionDisplayStatus(pass)
          const canCopy = passCanReissueClaim(pass)
          const platforms = pass.platformIds.map((id) => distributionPlatformShortLabel(id)).join('、')
          return (
            <li key={pass.id} className="rounded-lg border border-[#e8e9e0] bg-[#fafbf6] px-3 py-2 dark:border-[#243041] dark:bg-[#0e141d]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="m-0 flex flex-wrap items-center gap-2 text-[12px] font-medium text-[#15140f] dark:text-gray-100">
                    <span>第 {pass.passIndex} 批</span>
                    <StatusPill tone={status.tone} size="sm" icon={false}>{status.label}</StatusPill>
                  </p>
                  <p className="m-0 break-all font-mono text-[11px] text-[#67695d] dark:text-gray-400">{pass.id}</p>
                  <p className="m-0 text-[11px] text-[#82847a] dark:text-gray-500">
                    计划 {formatTime(pass.plannedAt)}
                    {pass.claimedAt ? ` · 领取 ${formatTime(pass.claimedAt)}` : ''}
                    {pass.finishedAt ? ` · 结束 ${formatTime(pass.finishedAt)}` : ''}
                  </p>
                  {platforms ? <p className="m-0 text-[11px] text-[#67695d] dark:text-gray-400">平台：{platforms}</p> : null}
                  {passCanReissueClaim(pass) && pass.tokenExpiresAt ? (
                    <p className="m-0 text-[11px] text-[#82847a] dark:text-gray-500">领取指令有效期至 {formatTime(pass.tokenExpiresAt)}</p>
                  ) : null}
                  {!canCopy && pass.status === 'claimed' ? (
                    <p className="m-0 text-[11px] text-amber-800 dark:text-amber-200">该批已领取，请勿重新签发，以免作废旧 token；请用执行时保存的领取指令回报。</p>
                  ) : null}
                </div>
                {canCopy ? (
                  <AdminButton
                    type="button"
                    size="sm"
                    className="shrink-0 max-sm:w-full"
                    disabled={busy}
                    onClick={() => onCopyPass(pass)}
                  >
                    <IconClipboard size={15} /> 复制领取指令
                  </AdminButton>
                ) : null}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function JobPlannedAtSection({ job, busy, onSave }) {
  const saved = toDatetimeLocal(plannedAtOf(job))
  const [draft, setDraft] = useState(saved)
  useEffect(() => {
    setDraft(saved)
  }, [job.id, saved])
  const dirty = draft !== saved
  return (
    <section className="space-y-2 rounded-lg border border-[#e1e2d9] p-3 dark:border-[#263142]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-[13px] font-semibold">计划执行时间</h3>
        <span className="text-[11px] text-[#82847a] dark:text-gray-500">写入列表和领取指令。接口不拦截提前领取。</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="datetime-local"
          aria-label="计划执行时间"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className="min-w-0 rounded-lg border border-[#d8dad0] bg-white px-3 py-1.5 text-[12px] text-[#3f4039] outline-none focus:border-[#818472] dark:border-[#2d3744] dark:bg-[#0c1118] dark:text-gray-200"
        />
        <AdminButton
          type="button"
          size="sm"
          disabled={busy || !dirty || !draft}
          onClick={() => onSave(datetimeLocalToMs(draft))}
        >
          保存时间
        </AdminButton>
      </div>
    </section>
  )
}

function JobPlannedAtDialog({ job, busy, onClose, onSave }) {
  const saved = toDatetimeLocal(plannedAtOf(job))
  const [draft, setDraft] = useState(saved)
  useEffect(() => {
    setDraft(saved)
  }, [job.id, saved])
  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center sm:p-4" role="presentation" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="distribution-planned-at-title"
        className="w-full max-w-md rounded-xl border border-[#d8dad0] bg-white shadow-2xl dark:border-[#2d3744] dark:bg-[#10161f]"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3 border-b border-[#e2e3da] px-5 py-4 dark:border-[#1e2733]">
          <div className="min-w-0">
            <h3 id="distribution-planned-at-title" className="m-0 text-base font-semibold text-[#15140f] dark:text-gray-100">设置计划执行时间</h3>
            <p className="m-0 mt-1 line-clamp-2 text-[12px] text-[#67695d] dark:text-gray-400">{job.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="rounded-md border border-[#d8dad0] p-1 text-[#53554d] hover:border-[#818472] dark:border-[#2d3744] dark:text-gray-300"
          >
            <IconX size={15} />
          </button>
        </header>
        <div className="space-y-3 px-5 py-4 text-[13px] text-[#3f4039] dark:text-gray-200">
          <input
            type="datetime-local"
            aria-label="计划执行时间"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            className="w-full rounded-lg border border-[#d8dad0] bg-white px-3 py-2 text-[13px] outline-none focus:border-[#818472] dark:border-[#2d3744] dark:bg-[#0c1118]"
          />
          <p className="m-0 text-[11px] text-[#82847a] dark:text-gray-500">按北京时间显示与保存。写入列表和领取指令，接口不拦截提前领取。</p>
        </div>
        <footer className="flex flex-col-reverse gap-2 border-t border-[#e2e3da] px-4 py-3 sm:flex-row sm:justify-end sm:px-5 dark:border-[#1e2733]">
          <AdminButton type="button" size="sm" variant="ghost" disabled={busy} onClick={onClose}>取消</AdminButton>
          <AdminButton type="button" size="sm" disabled={busy || !draft || draft === saved} onClick={() => onSave(datetimeLocalToMs(draft))}>
            <IconCalendarTime size={15} /> 保存时间
          </AdminButton>
        </footer>
      </section>
    </div>
  )
}

function JobRowActions({ job, busy, onDetail, onAct, onPlannedAt }) {
  const open = isActive(job)
  const paused = isPaused(job)
  const canDelete = !open && !job.hasCoveredPlan
  const linkClass = 'inline-flex min-h-7 items-center whitespace-nowrap py-0.5 text-[11px] font-medium transition hover:underline disabled:cursor-not-allowed disabled:opacity-40 sm:text-xs'
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-2.5 gap-y-0.5">
      <button type="button" onClick={onDetail} aria-label={`查看分发详情：${job.title}`} className={`${linkClass} text-[var(--admin-ink)]`}>
        详情<IconChevronRight size={13} aria-hidden="true" />
      </button>
      {paused ? (
        <button type="button" onClick={() => onAct(job, 'resume')} disabled={busy} className={`${linkClass} text-emerald-700 dark:text-emerald-300`}>
          启动
        </button>
      ) : open ? (
        <button type="button" onClick={() => onAct(job, 'pause')} disabled={busy} className={`${linkClass} text-[var(--admin-ink)]`}>
          暂停
        </button>
      ) : null}
      {open || paused ? (
        <button type="button" onClick={() => onPlannedAt(job)} disabled={busy} className={`${linkClass} text-[var(--admin-ink)]`}>
          设置时间
        </button>
      ) : null}
      {open || paused ? (
        <button type="button" onClick={() => onAct(job, 'cancel')} disabled={busy} className={`${linkClass} text-amber-700 dark:text-amber-300`}>
          取消
        </button>
      ) : null}
      {canDelete ? (
        <button type="button" onClick={() => onAct(job, 'delete')} disabled={busy} className={`${linkClass} text-rose-600 dark:text-rose-300`}>
          删除
        </button>
      ) : null}
    </div>
  )
}

function JobDetailDialog({ job, busy, onClose, onAct, onCopyPass, onSaveNote, onSavePlannedAt, onSaveInvokedBy }) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const status = distributionDisplayStatus(job)
  const results = new Map(job.results.map((result) => [result.platformId, result]))
  const meta = [
    ['计划执行（北京时间）', formatTime(plannedAtOf(job))],
    job.passCount > 1 ? ['执行', `分 ${job.passCount} 次，按文章记为一条`] : '',
    ['创建', formatTime(job.createdAt)],
    ['领取', formatTime(job.claimedAt)],
    ['结束', formatTime(job.finishedAt)],
    ['harness', job.harnessVersion],
    ['调用者', invokedByLabel(job.invokedBy)],
    ['执行者', jobExecutors(job).join('；')],
    ['领取指令有效期', isActive(job) && job.tokenExpiresAt ? `${formatTime(job.tokenExpiresAt)} 前` : ''],
    ['内容键', job.contentKey],
    ['形态', job.contentShape ? contentShapeLabel(job.contentShape) : ''],
    job.contentShape === 'short' && job.bodyLength ? ['正文字数', String(job.bodyLength)] : '',
    job.contentShape === 'short' ? ['附带原文链', job.appendSourceLink ? '是' : '否'] : '',
    job.contentShape === 'short' && job.mediaCount ? ['配图', `${job.mediaCount} 张`] : '',
  ].filter((entry) => entry && entry[1])

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center sm:p-4" role="presentation" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="distribution-job-title"
        className="flex max-h-[min(100dvh-1.5rem,calc(100vh-2rem))] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#d8dad0] bg-white shadow-2xl dark:border-[#2d3744] dark:bg-[#10161f]"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3 border-b border-[#e2e3da] px-5 py-4 dark:border-[#1e2733]">
          <div className="min-w-0">
            <h3 id="distribution-job-title" className="m-0 line-clamp-3 text-base font-semibold leading-6 text-[#15140f] dark:text-gray-100 [overflow-wrap:anywhere]">{job.title}</h3>
            <a href={job.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex max-w-full items-center gap-1 text-[12px] text-[#67695d] hover:underline dark:text-gray-400">
              <span className="truncate">{job.url}</span>
              <IconExternalLink size={13} className="shrink-0" aria-hidden="true" />
            </a>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <StatusPill tone={status.tone} size="sm">{status.label}</StatusPill>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="rounded-md border border-[#d8dad0] p-1 text-[#53554d] hover:border-[#818472] dark:border-[#2d3744] dark:text-gray-300"
            >
              <IconX size={15} />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-[13px] leading-6 text-[#3f4039] dark:text-gray-200">
          <PlatformProgress job={job} />
          <p className="m-0 text-xs text-[var(--admin-muted)]">已发布表示平台已接收投稿。审核中或审核未通过均算分发成功，无需重发。仅保存草稿不算发布。</p>
          <div className="flex flex-wrap gap-1.5">
            {job.platformIds.map((id) => (
              <PlatformResultPill key={id} platformId={id} result={results.get(id)} cancelled={job.status === 'cancelled'} mode={job.platformModes?.[id] || job.contentShape} />
            ))}
          </div>
          <JobPassesSection passes={job.passes} busy={busy} onCopyPass={onCopyPass} />
          <Disclosure title="任务信息与设置" summary="计划与备注">
            <dl className="m-0 grid grid-cols-1 gap-x-4 gap-y-1 min-[480px]:grid-cols-[auto_1fr] sm:grid-cols-[auto_1fr_auto_1fr]">
              {meta.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="whitespace-nowrap text-[#82847a] dark:text-gray-500">{label}</dt>
                  <dd className="m-0 min-w-0 truncate" title={value}>{value}</dd>
                </div>
              ))}
            </dl>

            {job.summary ? <p className="m-0 text-[#53554d] dark:text-gray-300">{job.summary}</p> : null}
            {job.contentShape === 'short' && job.bodyPreview ? (
              <div>
                <p className="m-0 mb-1 text-[11px] font-medium text-[#82847a] dark:text-gray-500">观点帖预览</p>
                <pre className="m-0 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[#e1e2d9] bg-[#f8f8f4] p-3 text-[12px] leading-5 dark:border-[#263142] dark:bg-[#0c1118]">{job.bodyPreview}{job.bodyLength > job.bodyPreview.length ? '…' : ''}</pre>
              </div>
            ) : null}
            {job.tags?.length ? (
              <div className="flex flex-wrap gap-1.5">
                {job.tags.map((tag) => (
                  <span key={tag} className="rounded border border-[#e1e2d9] px-1.5 text-[11px] text-[#67695d] dark:border-[#263142] dark:text-gray-400">{tag}</span>
                ))}
              </div>
            ) : null}

            <JobInvokedBySection job={job} busy={busy} onSave={onSaveInvokedBy} />
            <JobPlannedAtSection job={job} busy={busy} onSave={onSavePlannedAt} />
            <JobAdminNoteSection job={job} busy={busy} onSave={onSaveNote} />
          </Disclosure>

          <div className="space-y-3">
            {job.platformIds.map((platformId) => {
              const result = results.get(platformId)
              const mode = job.platformModes?.[platformId] || job.contentShape || 'article'
              return (
                <article key={platformId} className="rounded-lg border border-[#e1e2d9] p-3 dark:border-[#263142]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <PlatformResultPill platformId={platformId} result={result} cancelled={job.status === 'cancelled'} withLink={false} mode={mode} />
                    <span className="text-[11px] text-[#82847a] dark:text-gray-500">
                      {platformModeLabel(mode, platformId)}
                      {result?.reportedAt ? ` · ${formatTime(result.reportedAt)} 回报` : ''}
                      {result?.attempts > 1 ? ` · 第 ${result.attempts} 次` : ''}
                      {executorLabel(result || {}) ? ` · ${executorLabel(result)}` : ''}
                    </span>
                  </div>
                  {result?.articleUrl ? (
                    /^https?:\/\//.test(result.articleUrl) ? (
                      <a href={result.articleUrl} target="_blank" rel="noreferrer" className="mt-2 flex items-center gap-1 text-[12px] text-blue-700 hover:underline dark:text-blue-300">
                        <span className="truncate">{result.articleUrl}</span>
                        <IconExternalLink size={13} className="shrink-0" aria-hidden="true" />
                      </a>
                    ) : (
                      <p className="m-0 mt-2 truncate text-[12px] text-[#67695d] dark:text-gray-400">成稿标识：{result.articleUrl}</p>
                    )
                  ) : null}
                  {hasText(result?.notes) ? (
                    <div className="mt-2">
                      <p className="m-0 text-[11px] font-medium text-[#82847a] dark:text-gray-500">发布凭据与平台反馈</p>
                      <p className="m-0 whitespace-pre-wrap break-words">{result.notes}</p>
                    </div>
                  ) : null}
                  {hasText(result?.playbookDeviation) ? (
                    <div className="mt-2 rounded-md bg-amber-50 px-2.5 py-1.5 dark:bg-amber-950/30">
                      <p className="m-0 text-[11px] font-medium text-amber-700 dark:text-amber-300">手册偏差</p>
                      <p className="m-0 whitespace-pre-wrap break-words text-amber-800 dark:text-amber-200">{result.playbookDeviation}</p>
                    </div>
                  ) : null}
                </article>
              )
            })}
          </div>
          <JobRetroSection retro={job.retro} events={job.events} />
        </div>

        <footer className="flex flex-col-reverse gap-2 border-t border-[#e2e3da] px-4 py-3 sm:flex-row sm:justify-end sm:px-5 dark:border-[#1e2733]">
            {isActive(job) ? (
              <>
                <AdminButton type="button" size="sm" variant="ghost" className="w-full sm:w-auto" onClick={() => onAct(job, 'cancel')} disabled={busy}>
                  <IconX size={15} /> 取消任务
                </AdminButton>
                <AdminButton type="button" size="sm" variant="ghost" className="w-full sm:w-auto" onClick={() => onAct(job, 'pause')} disabled={busy}>
                  <IconPlayerPause size={15} /> 暂停任务
                </AdminButton>
                {job.passCount > 1 ? (
                  <p className="m-0 w-full text-center text-[11px] text-[#82847a] sm:mr-auto sm:w-auto sm:text-left dark:text-gray-500">
                    多批任务请在上方「各批执行」中按批次复制领取指令。
                  </p>
                ) : (
                  <AdminButton type="button" size="sm" className="w-full sm:w-auto max-sm:whitespace-normal" onClick={() => onAct(job, 'reissue')} disabled={busy}>
                    <IconClipboard size={15} /> 复制领取指令
                  </AdminButton>
                )}
              </>
            ) : job.status === 'paused' ? (
              <>
                {job.hasCoveredPlan ? null : (
                  <AdminButton type="button" size="sm" variant="danger" className="w-full sm:w-auto" onClick={() => onAct(job, 'delete')} disabled={busy}>
                    <IconTrash size={15} /> 删除任务
                  </AdminButton>
                )}
                <AdminButton type="button" size="sm" variant="ghost" className="w-full sm:w-auto" onClick={() => onAct(job, 'cancel')} disabled={busy}>
                  <IconX size={15} /> 取消任务
                </AdminButton>
                <AdminButton type="button" size="sm" className="w-full sm:w-auto" onClick={() => onAct(job, 'resume')} disabled={busy}>
                  <IconPlayerPlay size={15} /> 启动任务
                </AdminButton>
              </>
            ) : job.hasCoveredPlan ? null : (
              <AdminButton type="button" size="sm" variant="danger" className="w-full sm:w-auto" onClick={() => onAct(job, 'delete')} disabled={busy}>
                <IconTrash size={15} /> 删除任务
              </AdminButton>
            )}
        </footer>
      </section>
    </div>
  )
}

// 智能体任务台：同一篇文章多次执行只记一行。回报全文在详情弹窗里看。
// 执行者表现（#717）：按智能体 · 模型统计逐平台成功率，未全成功时给出换模型或拆任务的建议。
function ExecutorStats({ stats }) {
  const [offset, setOffset] = useState(0)
  if (!stats.length) return <p className="py-6 text-center text-[var(--admin-muted)]">暂无 Agent 执行回报</p>
  const maxOffset = Math.max(0, Math.floor((stats.length - 1) / EXECUTOR_PAGE_SIZE) * EXECUTOR_PAGE_SIZE)
  const safeOffset = Math.min(offset, maxOffset)
  const visible = stats.slice(safeOffset, safeOffset + EXECUTOR_PAGE_SIZE)
  return (
    <div className="min-w-0 space-y-2">
      <p className="m-0 text-[12px] font-medium text-[#53554d] dark:text-gray-300">按 Agent 和模型汇总平台回报，平台收稿即计入执行成功，审核结果不影响成功率，跳过不计入。</p>
      <DataTable rows={visible} rowKey={(row) => JSON.stringify([row.agent, row.model])} className="!touch-auto" tableClassName="min-w-[680px] !w-full" columns={[
        { key: 'label', header: '执行者', render: (row) => row.label + (row.fast ? ' · 快速档' : '') },
        { key: 'jobs', header: '任务数', align: 'right' },
        { key: 'successRate', header: '平台成功率', render: (row) => `${Math.round(row.successRate * 100)}%（${row.succeeded}/${row.total}）` },
        { key: 'retried', header: '重试平台项', align: 'right' },
        { key: 'lastReportedAt', header: '最近回报', render: (row) => formatTime(row.lastReportedAt) || '—' },
        { key: 'advice', header: '建议', render: (row) => row.advice || '—' },
      ]} />
      <AdminPagination total={stats.length} offset={safeOffset} limit={EXECUTOR_PAGE_SIZE} onOffsetChange={setOffset} />
    </div>
  )
}

export default function DistributionJobsPanel({ className = '', initialShape = 'article', dashboard = '', catchupOnly = false, setSummary }) {
  const searchParams = useSearchParams()
  const catchupBatchFilter = catchupOnly ? (searchParams.get('batch') || '') : ''
  const [progressCounts, setProgressCounts] = useState(null)
  const [showFilters, setShowFilters] = useState(false)
  const requestRef = useRef(null)
  const refreshList = useRef(null)
  const lastSearch = useRef('')
  const [history, setHistory] = useState(null)
  const [jobs, setJobs] = useState([])
  const [listTotal, setListTotal] = useState(0)
  const [executorOptions, setExecutorOptions] = useState([])
  const [executorStats, setExecutorStats] = useState([])
  const [jobsPage, setJobsPage] = useState(1)
  const [state, setState] = useState({ loading: true, error: '', notice: '' })
  const [busyId, setBusyId] = useState('')
  const [batchBusy, setBatchBusy] = useState(false)
  const [mergeOpen, setMergeOpen] = useState(false)
  const [mergeMode, setMergeMode] = useState('new')
  const [mergeTitle, setMergeTitle] = useState('')
  const [mergeBatchId, setMergeBatchId] = useState('')
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  const [filters, setFilters] = useState({ ...DEFAULT_FILTERS, shape: initialShape })
  const [detailId, setDetailId] = useState('')
  const [plannedJobId, setPlannedJobId] = useState('')
  const selectAllRef = useRef(null)

  const load = useCallback(async () => {
    requestRef.current?.abort()
    const request = new AbortController()
    requestRef.current = request
    setSummary((old) => ({ ...old, loading: true }))
    setState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const params = new URLSearchParams({
        page: String(jobsPage),
        pageSize: String(JOBS_PAGE_SIZE),
      })
      if (catchupOnly) {
        params.set('scope', 'catchup')
        if (catchupBatchFilter) params.set('batch', catchupBatchFilter)
      }
      if (filters.progress) params.set('progress', filters.progress)
      if (filters.status) params.set('status', filters.status)
      if (filters.shape) params.set('shape', filters.shape)
      if (filters.platform) params.set('platform', filters.platform)
      if (filters.executor) params.set('executor', filters.executor)
      if (filters.invokedBy) params.set('invokedBy', filters.invokedBy)
      const query = filters.query.trim()
      if (query) params.set('q', query)
      const response = await fetch(`/api/admin/distribution-jobs?${params}`, { cache: 'no-store', signal: request.signal })
      const data = await response.json().catch(() => ({}))
      if (request.signal.aborted) return
      if (!response.ok) throw new Error(data.error === 'MIGRATION_REQUIRED' ? '任务表字段不全：请在 Cloudflare D1 依次执行迁移 0139、0141、0142、0143、0144、0145、0150、0151、0157、0170。' : data.error || `HTTP ${response.status}`)
      const total = Number(data.total) || 0
      const maxPage = Math.max(1, Math.ceil(total / JOBS_PAGE_SIZE))
      if (jobsPage > maxPage) {
        setJobsPage(maxPage)
        return
      }
      setJobs(data.jobs || [])
      setListTotal(total)
      setProgressCounts(data.progressCounts || null)
      setExecutorOptions(Array.isArray(data.executors) ? data.executors : [])
      setHistory(data.history || null)
      setSummary({ history: data.history, updatedAt: Date.now(), loading: false })
      setExecutorStats(Array.isArray(data.executorStats) ? data.executorStats : [])
      setState({ loading: false, error: '', notice: '' })
    } catch (error) {
      if (request.signal.aborted) return
      setSummary((old) => ({ ...old, loading: false, error: true }))
      setState({ loading: false, error: error.message, notice: '' })
    }
  }, [catchupBatchFilter, catchupOnly, filters, jobsPage, setSummary])

  const activeCatchupBatches = useMemo(
    () => (history?.catchupBatches || []).filter((batch) => batch.status === 'active' && batch.items?.length),
    [history],
  )

  useEffect(() => {
    // 写操作结束时可能已切到另一页或换了筛选条件。
    refreshList.current = load
    const searching = filters.query.trim() && lastSearch.current !== filters.query
    lastSearch.current = filters.query
    // 每次查询都要读取历史记录，连续输入时只发送最后一次。
    const timer = searching ? setTimeout(load, 250) : null
    if (!searching) load()
    return () => {
      clearTimeout(timer)
      refreshList.current = null
      requestRef.current?.abort()
    }
  }, [load, filters.query, dashboard])

  const detailJob = jobs.find((job) => job.id === detailId) || null
  const plannedJob = jobs.find((job) => job.id === plannedJobId) || null
  const closeDetail = useCallback(() => setDetailId(''), [])
  const closePlannedAt = useCallback(() => setPlannedJobId(''), [])

  const pageJobIds = useMemo(() => jobs.map((job) => job.id), [jobs])
  const selection = visibleSelectionState(selectedIds, pageJobIds)
  const selectedActiveCount = useMemo(
    () => jobs.filter((job) => selectedIds.has(job.id) && (isActive(job) || isPaused(job))).length,
    [jobs, selectedIds],
  )
  const selectedDeletableCount = useMemo(
    () => jobs.filter((job) => selectedIds.has(job.id) && !isActive(job) && !job.hasCoveredPlan).length,
    [jobs, selectedIds],
  )
  const selectedMergeableCount = useMemo(
    () => jobs.filter((job) => selectedIds.has(job.id) && job.status === 'pending' && job.catchupOrder == null).length,
    [jobs, selectedIds],
  )

  useEffect(() => {
    setSelectedIds((current) => pruneSelectedPaths(current, pageJobIds))
  }, [pageJobIds])

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = selection.some
  }, [selection.some, state.loading])

  async function batchCancel() {
    const ids = jobs.filter((job) => selectedIds.has(job.id) && (isActive(job) || isPaused(job))).map((job) => job.id)
    if (!ids.length) return
    if (!window.confirm(`取消选中的 ${ids.length} 个任务？已发出的领取指令随之失效。`)) return
    setBatchBusy(true)
    try {
      const response = await fetch('/api/admin/distribution-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel_batch', ids }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`)
      const skipped = Number(data.skipped) || 0
      let notice = `已取消 ${data.cancelled || ids.length} 个任务。`
      if (skipped) notice += `另有 ${skipped} 个已无法取消（状态已变）。`
      setSelectedIds(new Set())
      await refreshList.current?.()
      setState((current) => ({ ...current, notice, error: '' }))
    } catch (error) {
      setState((current) => ({ ...current, error: error.message }))
    } finally {
      setBatchBusy(false)
    }
  }

  function openMergeCatchup() {
    const ids = jobs.filter((job) => selectedIds.has(job.id) && job.status === 'pending' && job.catchupOrder == null).map((job) => job.id)
    if (!ids.length) return
    setMergeMode(activeCatchupBatches.length ? 'new' : 'new')
    setMergeTitle('')
    setMergeBatchId(activeCatchupBatches[0]?.id || '')
    setMergeOpen(true)
  }

  async function submitMergeCatchup() {
    const ids = jobs.filter((job) => selectedIds.has(job.id) && job.status === 'pending' && job.catchupOrder == null).map((job) => job.id)
    if (!ids.length) return
    if (mergeMode === 'new' && !mergeTitle.trim()) {
      setState((current) => ({ ...current, error: '请填写新补发任务名称。' }))
      return
    }
    if (mergeMode === 'append' && !mergeBatchId) {
      setState((current) => ({ ...current, error: '请选择要追加的补发任务。' }))
      return
    }
    setBatchBusy(true)
    try {
      const payload = {
        action: 'merge_pending_catchup',
        ids,
        ...(mergeMode === 'append'
          ? { catchupBatchId: mergeBatchId }
          : { catchupBatchTitle: mergeTitle.trim() }),
      }
      const response = await fetch('/api/admin/distribution-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`)
      setSelectedIds(new Set())
      setMergeOpen(false)
      await refreshList.current?.()
      setState((current) => ({
        ...current,
        notice: `已并入补发任务「${data.batch?.title || mergeTitle}」${data.merged?.length || ids.length} 条（顺序 ${[...new Set(data.merged?.map((item) => item.catchupOrder) || [])].join('、') || '—'}）。`,
        error: '',
      }))
    } catch (error) {
      setState((current) => ({ ...current, error: error.message }))
    } finally {
      setBatchBusy(false)
    }
  }

  async function batchDelete() {
    const ids = jobs.filter((job) => selectedIds.has(job.id) && !isActive(job) && !job.hasCoveredPlan).map((job) => job.id)
    if (!ids.length) return
    if (!window.confirm(`删除选中的 ${ids.length} 个任务？回报、复盘与拒绝事件将一并清除，且不可恢复。`)) return
    setBatchBusy(true)
    try {
      const response = await fetch('/api/admin/distribution-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_batch', ids }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`)
      const skipped = Number(data.skipped) || 0
      let notice = `已删除 ${data.deleted || ids.length} 个任务。`
      if (skipped) notice += `另有 ${skipped} 个未删除（进行中或已不存在）。`
      setSelectedIds(new Set())
      if (ids.some((id) => id === detailId)) setDetailId('')
      await refreshList.current?.()
      setState((current) => ({ ...current, notice, error: '' }))
    } catch (error) {
      setState((current) => ({ ...current, error: error.message }))
    } finally {
      setBatchBusy(false)
    }
  }

  async function savePlannedAt(job, plannedAt) {
    setBusyId(job.id)
    try {
      const response = await fetch('/api/admin/distribution-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_planned_at', id: job.id, plannedAt }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`)
      await refreshList.current?.()
      setPlannedJobId((current) => (current === job.id ? '' : current))
      setState((current) => ({ ...current, notice: '计划执行时间已保存。', error: '' }))
    } catch (error) {
      setState((current) => ({ ...current, error: error.message }))
    } finally {
      setBusyId('')
    }
  }

  async function saveAdminNote(job, adminNote) {
    setBusyId(job.id)
    try {
      const response = await fetch('/api/admin/distribution-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_admin_note', id: job.id, adminNote }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`)
      await refreshList.current?.()
      setState((current) => ({ ...current, notice: '备注已保存。', error: '' }))
    } catch (error) {
      setState((current) => ({ ...current, error: error.message }))
    } finally {
      setBusyId('')
    }
  }

  async function saveInvokedBy(job, invokedBy) {
    setBusyId(job.id)
    try {
      const response = await fetch('/api/admin/distribution-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_invoked_by', id: job.id, invokedBy }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`)
      await refreshList.current?.()
      setState((current) => ({ ...current, notice: '调用者已保存。', error: '' }))
    } catch (error) {
      setState((current) => ({ ...current, error: error.message }))
    } finally {
      setBusyId('')
    }
  }

  async function reissueAndCopyClaim(job, { targetId = job.id, passIndex, plannedAt } = {}) {
    const response = await fetch('/api/admin/distribution-jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reissue', id: targetId }),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`)
    const copied = await copyPlainText(buildDistributionClaimPrompt({
      jobId: targetId,
      token: data.token,
      title: job.title,
      contentShape: job.contentShape || 'article',
      plannedAt: plannedAt ?? plannedAtOf(job),
    }))
    const batchHint = passIndex ? `第 ${passIndex} 批` : '该批'
    return copied
      ? `已复制${batchHint}领取指令；仅该批此前签发的 token 作废。`
      : '新 token 已签发，但复制失败，请重试。'
  }

  async function act(job, action) {
    if (action === 'pause' && !window.confirm(`暂停任务「${job.title}」？暂停后不会被自动领取，已发出的领取指令随之失效。`)) return
    if (action === 'cancel' && !window.confirm(`取消任务「${job.title}」？已发出的领取指令随之失效。`)) return
    if (action === 'delete' && !window.confirm(`删除任务「${job.title}」？回报、复盘与拒绝事件将一并清除，且不可恢复。`)) return
    setBusyId(job.id)
    try {
      let notice
      if (action === 'reissue') {
        notice = await reissueAndCopyClaim(job, { targetId: job.id })
      } else {
        const response = await fetch('/api/admin/distribution-jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, id: job.id }),
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`)
        notice = {
          delete: '任务已删除。',
          cancel: '任务已取消。',
          pause: '任务已暂停。',
          resume: '任务已启动。',
        }[action] || '任务已更新。'
        if (action === 'delete') {
          setDetailId('')
          setPlannedJobId((current) => (current === job.id ? '' : current))
        }
      }
      await refreshList.current?.()
      setState((current) => ({ ...current, notice }))
    } catch (error) {
      const message = error.message === 'JOB_STILL_ACTIVE'
        ? '进行中的任务请先取消，再删除。'
        : error.message
      setState((current) => ({ ...current, error: message }))
    } finally {
      setBusyId('')
    }
  }

  async function copyPassClaim(job, pass) {
    if (!passCanReissueClaim(pass)) return
    setBusyId(job.id)
    try {
      const notice = await reissueAndCopyClaim(job, {
        targetId: pass.id,
        passIndex: pass.passIndex,
        plannedAt: pass.plannedAt,
      })
      await refreshList.current?.()
      setState((current) => ({ ...current, notice, error: '' }))
    } catch (error) {
      setState((current) => ({ ...current, error: error.message }))
    } finally {
      setBusyId('')
    }
  }

  function setFilter(key, value) {
    setJobsPage(1)
    setSelectedIds(new Set())
    setFilters((current) => ({ ...current, [key]: value }))
  }

  function clearFilters() {
    setJobsPage(1)
    setSelectedIds(new Set())
    setFilters({ ...DEFAULT_FILTERS, shape: filters.shape })
  }

  const shapeLabel = filters.shape ? contentShapeLabel(filters.shape) : '内容'
  const extraFilters = [filters.status, filters.platform, filters.executor, filters.invokedBy].filter(Boolean).length
  const filtered = extraFilters || filters.progress || filters.query.trim()
  const progressTitle = filters.platform ? distributionPlatformShortLabel(filters.platform) : '平台进度'
  const columns = [
    {
      key: 'title',
      header: '内容',
      tdClassName: 'min-w-0',
      render: (job) => {
        const count = deviationCount(job)
        const status = distributionDisplayStatus(job)
        const plan = history?.backlog?.find((item) => job.memberIds?.includes(item.id))
        return (
          <div className="min-w-0 space-y-1">
            <a href={job.url} target="_blank" rel="noreferrer" title={job.title}
              className="line-clamp-2 text-sm font-semibold leading-5 text-[var(--admin-ink)] hover:underline [overflow-wrap:anywhere]">
              {job.title}
            </a>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] tabular-nums text-[var(--admin-muted)]">
              {!filters.shape && <span>{contentShapeLabel(job.contentShape || 'article')}</span>}
              <span className="sm:hidden">{status.label}</span>
              <span className="sm:hidden">计划 {formatTime(plannedAtOf(job))}</span>
              {job.passCount > 1 && <span>{job.passCount} 批</span>}
              {plan && <span className="text-amber-700 dark:text-amber-300">译稿补发 · {plan.complete ? '已处理' : `待核验 ${plan.remaining.length} 个平台`}</span>}
              {count > 0 && (
                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                  <IconAlertTriangle size={12} aria-hidden="true" />{count} 处手册偏差
                </span>
              )}
            </div>
            {job.adminNote && (
              <p className="m-0 flex min-w-0 items-center gap-1 text-xs text-[var(--admin-muted)]" title={job.adminNote}>
                <IconNote size={12} className="shrink-0" aria-hidden="true" />
                <span className="truncate">{job.adminNote}</span>
              </p>
            )}
            <div className="pt-1 sm:hidden">
              {filters.platform && <span className="text-xs">{progressTitle}</span>}
              <PlatformProgress job={job} platform={filters.platform} />
            </div>
          </div>
        )
      },
    },
    {
      key: 'plannedAt',
      header: '计划时间',
      width: '10.5rem',
      hideSm: true,
      render: (job) => {
        const plannedAt = plannedAtOf(job)
        const date = new Date(plannedAt)
        const iso = Number.isNaN(date.getTime()) ? undefined : date.toISOString()
        return (
          <div className="leading-5 tabular-nums">
            <time dateTime={iso} className="whitespace-nowrap text-[12px] font-medium text-[var(--admin-ink)]">
              {formatTime(plannedAt)}
            </time>
            <span className="block text-[11px] text-[var(--admin-muted)]">北京时间</span>
          </div>
        )
      },
    },
    {
      key: 'platforms',
      header: progressTitle,
      width: '27%',
      hideSm: true,
      render: (job) => <PlatformProgress job={job} platform={filters.platform} />,
    },
    {
      key: 'status',
      header: '任务状态',
      width: '6.75rem',
      hideSm: true,
      render: (job) => {
        const status = distributionDisplayStatus(job)
        return <StatusPill tone={status.tone} size="sm">{status.label}</StatusPill>
      },
    },
    {
      key: 'actions',
      header: '操作',
      width: '15rem',
      align: 'right',
      thClassName: 'max-sm:!w-[7.5rem]',
      render: (job) => (
        <JobRowActions
          job={job}
          busy={busyId === job.id}
          onDetail={() => setDetailId(job.id)}
          onAct={act}
          onPlannedAt={(target) => setPlannedJobId(target.id)}
        />
      ),
    },
  ]

  const tableSelection = jobs.length
    ? {
        selectedKeys: selectedIds,
        selectAllRef,
        allSelected: selection.all,
        someSelected: selection.some,
        isSelectable: () => true,
        onToggleRow: (id) => setSelectedIds((current) => toggleSelectedPath(current, id)),
        onToggleAll: (checked) => setSelectedIds((current) => applyVisibleSelection(current, pageJobIds, checked)),
      }
    : null

  if (dashboard) return (
    <Section className={className}>
      <div className="min-w-0 space-y-4" aria-busy={state.loading}>
        <div className="flex items-center justify-between">
          <h2 className="m-0 text-sm font-semibold">{dashboard === 'feedback' ? `Agent执行反馈 · ${executorStats.length} 组` : '核验与补发'}</h2>
          <AdminButton size="sm" disabled={state.loading} onClick={load}><IconRefresh size={15} /> 刷新</AdminButton>
        </div>
        {dashboard !== 'feedback' && <p className="m-0 text-sm text-[var(--admin-muted)]">按批次汇总核验与补发进度。逐篇状态、平台回执和执行备注请到任务台查看。</p>}
        {state.loading ? <p role="status">正在读取记录…</p> : state.error ? <p role="alert">{state.error}</p> : (
          dashboard === 'feedback' ? <ExecutorStats stats={executorStats} /> : <DistributionHistory history={history} />
        )}
      </div>
    </Section>
  )

  return (
    <Section className={className}>
      <div className="min-w-0 space-y-3 text-sm" aria-busy={state.loading}>
        {catchupOnly && (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <strong>
              译稿补发任务台
              {catchupBatchFilter
                ? ` · ${history?.catchupBatches?.find((batch) => batch.id === catchupBatchFilter)?.title || '当前批次'}`
                : ` · 共 ${history?.catchupBatches?.length ?? '—'} 个批次`}
            </strong>
            {(history?.catchupBatches || []).map((batch) => (
              <a
                key={batch.id}
                href={`?tab=jobs&scope=catchup&batch=${encodeURIComponent(batch.id)}`}
                className={`underline underline-offset-4 ${catchupBatchFilter === batch.id ? 'font-semibold text-[var(--admin-ink)]' : ''}`}
              >
                {batch.title} ({batch.completed}/{batch.total})
              </a>
            ))}
            {catchupBatchFilter ? (
              <a href="?tab=jobs&scope=catchup" className="underline underline-offset-4">全部批次</a>
            ) : null}
            <a href="?tab=jobs" className="underline underline-offset-4">显示全部任务</a>
            <a href="?tab=stats" className="underline underline-offset-4">返回批次汇总</a>
          </div>
        )}
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <select aria-label="按形态筛选" className={`${controlClass} max-w-full font-medium`} value={filters.shape} onChange={(event) => setFilter('shape', event.target.value)}>
            {CONTENT_SHAPE_FILTER_OPTIONS.map((option) => <option key={option.value || 'all'} value={option.value}>{option.label}</option>)}
          </select>
          <label className="relative min-w-0 flex-1 basis-36 sm:max-w-sm">
            <IconSearch size={15} aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--admin-muted)]" />
            <input
              type="search"
              aria-label="按标题、正文、链接、标签或备注搜索"
              placeholder={`搜索${shapeLabel}、链接或备注`}
              className={`${controlClass} w-full min-w-0 pl-8`}
              value={filters.query}
              onChange={(event) => setFilter('query', event.target.value)}
            />
          </label>
          <AdminButton type="button" aria-expanded={showFilters} aria-controls="distribution-filters" onClick={() => setShowFilters(!showFilters)}>
            <IconAdjustmentsHorizontal size={15} aria-hidden="true" />筛选{extraFilters > 0 ? ` (${extraFilters})` : ''}
          </AdminButton>
          {filtered ? (
            <button type="button" className="text-xs text-[var(--admin-muted)] hover:underline" onClick={clearFilters}>
              清除筛选
            </button>
          ) : null}
          <AdminButton type="button" variant="ghost" className="ml-auto" onClick={load} disabled={state.loading}>
            <IconRefresh size={15} aria-hidden="true" /> 刷新
          </AdminButton>
        </div>
        <div id="distribution-filters" hidden={!showFilters}>
          <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 lg:grid-cols-4">
            <select aria-label="按平台筛选" className={controlClass} value={filters.platform} onChange={(event) => setFilter('platform', event.target.value)}>
              <option value="">全部平台</option>
              {DISTRIBUTION_PLATFORMS.map((platform) => <option key={platform.id} value={platform.id}>{platform.shortLabel}</option>)}
            </select>
            <select aria-label="按任务状态筛选" className={controlClass} value={filters.status} onChange={(event) => setFilter('status', event.target.value)}>
              <option value="">全部任务状态</option>
              {DISTRIBUTION_STATUS_FILTER_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select aria-label="按调用者筛选" className={controlClass} value={filters.invokedBy} onChange={(event) => setFilter('invokedBy', event.target.value)}>
              <option value="">全部调用者</option>
              {DISTRIBUTION_JOB_INVOKERS.map((value) => <option key={value} value={value}>{invokedByLabel(value)}</option>)}
            </select>
            {executorOptions.length > 0 && (
              <select aria-label="按执行者筛选" className={controlClass} value={filters.executor} onChange={(event) => setFilter('executor', event.target.value)}>
                <option value="">全部执行者</option>
                {executorOptions.map((label) => <option key={label} value={label}>{label}</option>)}
              </select>
            )}
          </div>
        </div>
        <ProgressFilters counts={state.loading || state.error ? null : progressCounts} shapeLabel={shapeLabel}
          value={filters.progress} onChange={(value) => setFilter('progress', value)} />
        {state.error ? <p className="m-0 text-xs text-rose-600 dark:text-rose-300">{state.error}</p> : null}
        {state.notice ? <p className="m-0 text-xs text-emerald-700 dark:text-emerald-300">{state.notice}</p> : null}
        {mergeOpen ? (
          <div
            className="rounded-lg border border-[var(--admin-line)] bg-[var(--admin-canvas)] p-3 text-xs dark:bg-[#0e141d]"
            role="dialog"
            aria-label="并入补发任务"
          >
            <p className="m-0 font-medium text-[var(--admin-ink)]">将选中的 {selectedMergeableCount} 条普通排队任务并入补发</p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <label className="inline-flex items-center gap-1.5">
                <input type="radio" name="merge-catchup-mode" checked={mergeMode === 'new'} onChange={() => setMergeMode('new')} />
                新建补发任务
              </label>
              <label className={`inline-flex items-center gap-1.5 ${activeCatchupBatches.length ? '' : 'opacity-50'}`}>
                <input type="radio" name="merge-catchup-mode" checked={mergeMode === 'append'} disabled={!activeCatchupBatches.length} onChange={() => setMergeMode('append')} />
                追加到已有任务
              </label>
            </div>
            {mergeMode === 'new' ? (
              <input
                type="text"
                className={`${controlClass} mt-2 w-full max-w-md`}
                placeholder="补发任务名称，例如 12月17-21 积压译稿"
                value={mergeTitle}
                onChange={(event) => setMergeTitle(event.target.value)}
              />
            ) : (
              <select className={`${controlClass} mt-2 w-full max-w-md`} value={mergeBatchId} onChange={(event) => setMergeBatchId(event.target.value)}>
                {activeCatchupBatches.map((batch) => (
                  <option key={batch.id} value={batch.id}>{batch.title}（{batch.completed}/{batch.total}）</option>
                ))}
              </select>
            )}
            <p className="mt-2 text-[var(--admin-muted)]">并入后走补发认领（claim_catchup），不再被普通排队领取。</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <AdminButton type="button" size="sm" disabled={batchBusy} onClick={submitMergeCatchup}>确认并入</AdminButton>
              <AdminButton type="button" size="sm" variant="ghost" disabled={batchBusy} onClick={() => setMergeOpen(false)}>取消</AdminButton>
            </div>
          </div>
        ) : null}
        {selection.selectedCount && !state.loading && !state.error ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e6e7df] bg-[#fafbf6] px-3 py-2 dark:border-[#243041] dark:bg-[#0e141d]">
            <span className="text-[12px] text-[#55574f] dark:text-gray-400">
              已选 {selection.selectedCount} 条 · 可取消 {selectedActiveCount} · 可并入补发 {catchupOnly ? 0 : selectedMergeableCount} · 可删除 {selectedDeletableCount}
            </span>
            <div className="flex flex-wrap gap-2">
              {!catchupOnly ? (
                <AdminButton
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={batchBusy || !selectedMergeableCount}
                  onClick={openMergeCatchup}
                >
                  并入补发任务
                </AdminButton>
              ) : null}
              <AdminButton
                type="button"
                size="sm"
                variant="ghost"
                disabled={batchBusy || !selectedActiveCount}
                onClick={batchCancel}
              >
                <IconX size={15} /> 批量取消
              </AdminButton>
              <AdminButton
                type="button"
                size="sm"
                variant="danger"
                disabled={batchBusy || !selectedDeletableCount}
                onClick={batchDelete}
              >
                <IconTrash size={15} /> 批量删除
              </AdminButton>
            </div>
          </div>
        ) : null}
        {state.loading && <p role="status" className="m-0 py-6 text-center text-xs text-[var(--admin-muted)]">正在读取分发记录…</p>}
        {!state.loading && !state.error ? (
          <DataTable
            columns={columns}
            rows={jobs}
            rowKey={(job) => job.id}
            selection={tableSelection}
            className="!touch-auto"
            tableClassName="w-full min-w-full table-fixed"
            empty={<p className="m-0 py-6 text-center text-xs text-[#7b7d72] dark:text-gray-500">{filtered ? '没有符合筛选条件的记录。' : `暂无${shapeLabel}分发记录。`}</p>}
          />
        ) : null}
        {!state.loading && !state.error ? (
          <JobsPagination page={jobsPage} total={listTotal} pageSize={JOBS_PAGE_SIZE} onChange={setJobsPage} />
        ) : null}
      </div>
      {plannedJob ? (
        <JobPlannedAtDialog
          job={plannedJob}
          busy={busyId === plannedJob.id}
          onClose={closePlannedAt}
          onSave={(plannedAt) => savePlannedAt(plannedJob, plannedAt)}
        />
      ) : null}
      {detailJob ? (
        <JobDetailDialog
          job={detailJob}
          busy={busyId === detailJob.id}
          onClose={closeDetail}
          onAct={act}
          onCopyPass={(pass) => copyPassClaim(detailJob, pass)}
          onSaveNote={(adminNote) => saveAdminNote(detailJob, adminNote)}
          onSavePlannedAt={(plannedAt) => savePlannedAt(detailJob, plannedAt)}
          onSaveInvokedBy={(invokedBy) => saveInvokedBy(detailJob, invokedBy)}
        />
      ) : null}
    </Section>
  )
}
