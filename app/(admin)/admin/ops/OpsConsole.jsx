'use client'

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'

import { normalizeOpsTaskId } from '../../../../lib/admin/adminRoutes'
import {
  AUTOMATION_STALE_DAYS,
  automationBoardState,
  automationFocusTarget,
  automationIdleDays,
  countAutomationFacet,
  filterAutomationRegistry,
} from '../../../../lib/admin/adminOpsRegistry'
import { AdminButton, AdminPage, StatusPill } from '../../components/ui'

const PAGE_SIZE = 10

async function safeJson(res) {
  try {
    return await res.json()
  } catch {
    return null
  }
}

function statusText(status) {
  return (
    {
      success: '成功',
      failed: '失败',
      running: '运行中',
      active: '已启用',
      on_demand: '按需运行',
      paused: '已暂停',
      never_run: '未运行',
    }[status] || status || '状态未知'
  )
}

function riskTone(level) {
  if (level === 'high') return 'danger'
  if (level === 'medium') return 'warning'
  return 'success'
}

function riskText(level) {
  return (
    {
      high: '高风险',
      medium: '中风险',
      low: '低风险',
    }[level] || '未分级'
  )
}

function scopeText(scope) {
  return scope === 'cloud' ? '云端' : '本地'
}

function Pagination({ page, total, pageSize, onChange }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  if (pages <= 1) return null
  return (
    <div className="mt-3 flex items-center justify-between text-[12px] text-[#686962] dark:text-gray-400">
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

const CONTROL_CLASS = 'h-9 rounded-lg border border-[#d8dad0] bg-white px-2.5 text-[13px] text-[#3f4039] dark:border-[#2b3644] dark:bg-[#0e141d] dark:text-gray-200'

const EMPTY_FILTERS = {
  repository: 'all',
  scope: 'all',
  schedule: 'all',
  risk: 'all',
  review: 'all',
  archived: 'active',
}

const SCOPE_OPTIONS = [
  { value: 'all', label: '全部' },
  { value: 'cloud', label: '云端' },
  { value: 'local', label: '本地' },
]

const SCHEDULE_OPTIONS = [
  { value: 'all', label: '全部' },
  { value: 'active', label: '已启用' },
  { value: 'paused', label: '已暂停' },
  { value: 'on_demand', label: '按需' },
  { value: 'running', label: '运行中' },
]

const RISK_OPTIONS = [
  { value: 'all', label: '全部' },
  { value: 'high', label: '高风险' },
  { value: 'medium', label: '中风险' },
  { value: 'low', label: '低风险' },
]

const REVIEW_OPTIONS = [
  { value: 'all', label: '全部' },
  { value: 'required', label: '需审核' },
  { value: 'open', label: '免审核' },
]

const ARCHIVE_OPTIONS = [
  { value: 'all', label: '全部' },
  { value: 'active', label: '活跃' },
  { value: 'stale', label: '建议归档' },
  { value: 'archived', label: '已归档' },
]

const RUN_BLOCK_CLASS = {
  success: 'bg-emerald-600 dark:bg-emerald-500',
  failure: 'bg-rose-600 dark:bg-rose-500',
  running: 'bg-blue-500 dark:bg-blue-400',
  skipped: 'bg-[#c8cbc0] dark:bg-[#3b4654]',
}

const RUN_STATE_TEXT = {
  success: '成功',
  failure: '失败',
  running: '运行中',
  skipped: '跳过',
}

function formatRunTime(at) {
  const time = Number(at)
  if (!time) return '时间未知'
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(time)
  } catch {
    return '时间未知'
  }
}

function initialArchiveNote(item) {
  const idle = automationIdleDays(item)
  const overdue = item.stale || (idle !== null && idle >= AUTOMATION_STALE_DAYS)
  if (overdue) {
    return `超过 ${AUTOMATION_STALE_DAYS} 天未运行（最近运行：${item.lastRun || '尚无运行记录'}），归档备查。`
  }
  return `手动归档（最近运行：${item.lastRun || '尚无运行记录'}）。`
}

function archiveErrorText(code) {
  return (
    {
      ARCHIVE_NOTE_REQUIRED: '归档备注不能为空，请写明为什么归档。',
      UNKNOWN_TASK: '台账里没有这个任务。',
      D1_UNAVAILABLE: 'D1 存储不可用，暂时无法保存归档。',
      WRITE_FAILED: '写入归档状态失败，请重试。',
    }[code] || code || '归档操作失败，请重试。'
  )
}

function OpsConsoleClient({ embedded = false }) {
  const searchParams = useSearchParams()
  const focusTask = normalizeOpsTaskId(searchParams.get('task'))
  const appliedFocus = useRef('')
  const scrolledFocus = useRef('')
  const [status, setStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const [copyError, setCopyError] = useState('')
  const [togglingId, setTogglingId] = useState('')
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [openId, setOpenId] = useState('')
  const [registryPage, setRegistryPage] = useState(1)
  const [archiveDraft, setArchiveDraft] = useState({ id: '', note: '' })
  const [archiveSavingId, setArchiveSavingId] = useState('')
  const [archiveError, setArchiveError] = useState('')
  const [notice, setNotice] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/admin/ops-console', { cache: 'no-store', credentials: 'same-origin' })
      const data = await safeJson(res)
      if (!res.ok) throw new Error(data?.error || `HTTP_${res.status}`)
      setStatus(data)
    } catch (e) {
      setError(e?.message || 'FETCH_FAILED')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const registry = useMemo(() => status?.registry || [], [status?.registry])
  const focus = useMemo(() => automationFocusTarget(registry, focusTask, PAGE_SIZE), [registry, focusTask])
  const focusedItem = useMemo(
    () => registry.find((item) => item.id === focusTask) || null,
    [registry, focusTask],
  )
  const repositoryOptions = useMemo(
    () => Array.from(new Set(registry.map((item) => item.repository).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [registry],
  )
  const filteredRegistry = useMemo(() => filterAutomationRegistry(registry, filters), [registry, filters])
  const statsRegistry = useMemo(
    () => filterAutomationRegistry(registry, { ...filters, archived: 'all' }),
    [registry, filters],
  )
  const pagedRegistry = filteredRegistry.slice((registryPage - 1) * PAGE_SIZE, registryPage * PAGE_SIZE)
  const filtersActive = Object.entries(filters).some(([key, value]) => (key === 'archived' ? value !== 'active' : value !== 'all'))
  const facetCount = useCallback(
    (skip, predicate) => countAutomationFacet(registry, filters, skip, predicate),
    [registry, filters],
  )
  const visibleScheduleOptions = SCHEDULE_OPTIONS.filter(
    (option) => option.value !== 'running' || filters.schedule === 'running' || facetCount('schedule', (item) => item.status === 'running') > 0,
  )
  const boardCounts = useMemo(() => {
    const counts = { success: 0, warning: 0, failed: 0, unknown: 0, archived: 0 }
    for (const item of statsRegistry) {
      const state = automationBoardState(item)
      if (state.key === 'archived') counts.archived += 1
      else if (state.key === 'success' || state.key === 'running') counts.success += 1
      else if (state.key === 'stale' || state.key === 'paused') counts.warning += 1
      else if (state.key === 'failed') counts.failed += 1
      else counts.unknown += 1
    }
    return counts
  }, [statsRegistry])
  const staleCount = useMemo(
    () => registry.filter((item) => !item.archived && item.stale).length,
    [registry],
  )

  const copyText = useCallback(async (key, text) => {
    setCopyError('')
    try {
      let wrote = false
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(text)
          wrote = true
        } catch {
          wrote = false
        }
      }
      try {
        const textarea = document.createElement('textarea')
        textarea.value = text
        textarea.setAttribute('readonly', '')
        textarea.style.position = 'fixed'
        textarea.style.left = '-9999px'
        document.body.appendChild(textarea)
        textarea.select()
        const ok = document.execCommand('copy')
        textarea.remove()
        wrote = wrote || ok
      } catch {
        // Keep the Clipboard API result if it already succeeded.
      }
      if (!wrote) throw new Error('COPY_UNAVAILABLE')
      setCopied(key)
      window.setTimeout(() => setCopied(''), 1200)
    } catch (e) {
      setCopied('')
      setCopyError(e?.message || 'COPY_FAILED')
    }
  }, [])

  const togglePause = useCallback(
    async (item) => {
      const action = item.status === 'paused' ? 'resume' : 'pause'
      setTogglingId(item.id)
      try {
        const res = await fetch('/api/admin/ops-console', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action, id: item.id }),
        })
        const data = await safeJson(res)
        if (!res.ok) throw new Error(data?.error || `HTTP_${res.status}`)
        await refresh()
      } catch (e) {
        setError(e?.message || 'TOGGLE_FAILED')
      } finally {
        setTogglingId('')
      }
    },
    [refresh],
  )

  function openArchiveForm(item) {
    setArchiveError('')
    setNotice('')
    setArchiveDraft({ id: item.id, note: initialArchiveNote(item) })
  }

  function closeArchiveForm() {
    setArchiveError('')
    setArchiveDraft({ id: '', note: '' })
  }

  async function archiveTask(item) {
    const note = archiveDraft.note.trim()
    if (!note) {
      setArchiveError('归档备注不能为空，请写明为什么归档。')
      return
    }
    setArchiveSavingId(item.id)
    setArchiveError('')
    setNotice('')
    try {
      const res = await fetch('/api/admin/ops-console', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'archive', id: item.id, note }),
      })
      const data = await safeJson(res)
      if (!res.ok || !data?.ok) throw new Error(data?.error || `HTTP_${res.status}`)
      await refresh()
      setArchiveDraft({ id: '', note: '' })
      setNotice(`已归档「${item.name}」，可在“已归档”中查看。`)
    } catch (e) {
      setArchiveError(archiveErrorText(e?.message))
    } finally {
      setArchiveSavingId('')
    }
  }

  async function restoreTask(item) {
    setArchiveSavingId(item.id)
    setArchiveError('')
    setNotice('')
    try {
      const res = await fetch('/api/admin/ops-console', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'restore', id: item.id }),
      })
      const data = await safeJson(res)
      if (!res.ok || !data?.ok) throw new Error(data?.error || `HTTP_${res.status}`)
      await refresh()
      setNotice(`已恢复「${item.name}」到活跃列表。`)
    } catch (e) {
      setArchiveError(archiveErrorText(e?.message))
    } finally {
      setArchiveSavingId('')
    }
  }

  useEffect(() => {
    if (!focusTask) {
      appliedFocus.current = ''
      scrolledFocus.current = ''
      return
    }
    if (loading || appliedFocus.current === focusTask) return
    appliedFocus.current = focusTask
    if (!focus) return
    setFilters(EMPTY_FILTERS)
    setRegistryPage(focus.page)
    setOpenId(focus.id)
  }, [focusTask, loading, focus])

  useEffect(() => {
    if (!focusTask || loading) return
    if (scrolledFocus.current === focusTask) return
    const node = document.getElementById('ops-failure') || document.getElementById('ops-task-details')
    if (!node) return
    scrolledFocus.current = focusTask
    node.scrollIntoView({ block: 'center' })
  }, [focusTask, loading, focusedItem, openId, registryPage])

  function changeFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }))
    setRegistryPage(1)
  }

  return (
    <AdminPage
      embedded={embedded}
      title="任务台账"
      description="云端与本地自动化统一登记；看板展示最近状态与运行轨迹，点击任意一行查看详情与归档。"
      notificationTargetReady={!loading && !error && !!status}
      actions={
        <div className="flex flex-wrap gap-2">
          {!embedded ? <AdminButton href="/admin/ops?tab=runs">运行记录</AdminButton> : null}
          <AdminButton href={status?.localUrl || 'http://localhost:4179'} target="_blank" rel="noreferrer">本机控制台</AdminButton>
          <AdminButton href={status?.externalUrl || 'https://ops.2aran.com/'} target="_blank" rel="noreferrer">Tunnel 入口</AdminButton>
          <AdminButton
            type="button"
            onClick={() => copyText('registry', JSON.stringify(filteredRegistry, null, 2))}
            disabled={!filteredRegistry.length}
          >
            {copied === 'registry' ? '已复制' : '复制台账'}
          </AdminButton>
          <AdminButton type="button" onClick={refresh} disabled={loading}>
            {loading ? '检查中…' : '重新检查'}
          </AdminButton>
        </div>
      }
    >
      {error ? (
        <div role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </div>
      ) : null}
      {copyError ? (
        <div role="alert" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          复制失败：{copyError}
        </div>
      ) : null}
      {notice ? (
        <div role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          {notice}
        </div>
      ) : null}
      {archiveError && !archiveDraft.id ? (
        <div role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          {archiveError}
        </div>
      ) : null}
      {focusTask && !loading && !error && (!focusedItem || focusedItem.incident) ? <FailureFocus item={focusedItem} taskId={focusTask} /> : null}

      <section className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="正常" value={loading ? '—' : boardCounts.success} tone="success" />
        <Stat label="异常 · 闲置或暂停" value={loading ? '—' : boardCounts.warning} tone="warning" />
        <Stat label="失败" value={loading ? '—' : boardCounts.failed} tone="danger" />
        <Stat label="未测 · 无运行记录" value={loading ? '—' : boardCounts.unknown} tone="neutral" />
        <Stat label="已归档" value={loading ? '—' : boardCounts.archived} tone="neutral" />
      </section>

      <section className="mb-4 rounded-xl border border-[#d5d7cd] bg-white/70 p-4 dark:border-[#252e39] dark:bg-[#10161f]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#858779] dark:text-[#8e9ab0]">Current Status</p>
            <h2 className="mt-0.5 text-base font-semibold text-[#15140f] dark:text-gray-100">{loading ? '检查中' : status?.label || '未知'}</h2>
            <p className="mt-0.5 truncate text-[12px] leading-5 text-[#686962] dark:text-gray-400">{status?.message || '正在检查自动化注册表。'}</p>
          </div>
        </div>
      </section>

      <section className="mb-4 overflow-hidden rounded-xl border border-[#d5d7cd] bg-white/70 dark:border-[#252e39] dark:bg-[#10161f]">
        <div className="flex flex-col gap-3 border-b border-[#e6e7df] px-4 py-3 dark:border-[#263142] sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#15140f] dark:text-gray-100">自动化状态看板</h2>
            <p className="text-[11px] text-[#858779] dark:text-gray-500">
              点击标签切换分类，点击行查看详情；当前筛选共 {filteredRegistry.length} 条
              {staleCount ? ` · 建议归档 ${staleCount} 条` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select className={CONTROL_CLASS} value={filters.repository} onChange={(event) => changeFilter('repository', event.target.value)} aria-label="按项目仓库筛选">
              <option value="all">全部仓库（{facetCount('repository', () => true)}）</option>
              {repositoryOptions.map((repository) => (
                <option key={repository} value={repository}>
                  {repository}（{facetCount('repository', (item) => item.repository === repository)}）
                </option>
              ))}
            </select>
            {filtersActive ? (
              <button
                type="button"
                onClick={() => {
                  setFilters(EMPTY_FILTERS)
                  setRegistryPage(1)
                }}
                className="h-9 rounded-lg px-2.5 text-[12px] text-[#8a6b2e] transition hover:bg-[#e7eadc] dark:text-[#d7a85c] dark:hover:bg-[#1b1c13]"
              >
                清除筛选
              </button>
            ) : null}
          </div>
        </div>
        <div className="space-y-2 border-b border-[#e6e7df] px-4 py-3 dark:border-[#263142]">
          <FilterRow label="环境">
            {SCOPE_OPTIONS.map((option) => (
              <FilterChip
                key={option.value}
                current={filters.scope}
                value={option.value}
                count={facetCount('scope', (item) => option.value === 'all' || item.scope === option.value)}
                onClick={(value) => changeFilter('scope', value)}
              >
                {option.label}
              </FilterChip>
            ))}
          </FilterRow>
          <FilterRow label="调度">
            {visibleScheduleOptions.map((option) => (
              <FilterChip
                key={option.value}
                current={filters.schedule}
                value={option.value}
                count={facetCount('schedule', (item) => option.value === 'all' || item.status === option.value)}
                onClick={(value) => changeFilter('schedule', value)}
              >
                {option.label}
              </FilterChip>
            ))}
          </FilterRow>
          <FilterRow label="风险">
            {RISK_OPTIONS.map((option) => (
              <FilterChip
                key={option.value}
                current={filters.risk}
                value={option.value}
                count={facetCount('risk', (item) => option.value === 'all' || item.riskLevel === option.value)}
                onClick={(value) => changeFilter('risk', value)}
              >
                {option.label}
              </FilterChip>
            ))}
          </FilterRow>
          <FilterRow label="审核">
            {REVIEW_OPTIONS.map((option) => (
              <FilterChip
                key={option.value}
                current={filters.review}
                value={option.value}
                count={facetCount('review', (item) => option.value === 'all' || (option.value === 'required' ? item.reviewRequired : !item.reviewRequired))}
                onClick={(value) => changeFilter('review', value)}
              >
                {option.label}
              </FilterChip>
            ))}
          </FilterRow>
          <FilterRow label="归档">
            {ARCHIVE_OPTIONS.map((option) => (
              <FilterChip
                key={option.value}
                current={filters.archived}
                value={option.value}
                count={facetCount('archived', (item) => {
                  if (option.value === 'all') return true
                  if (option.value === 'active') return !item.archived
                  if (option.value === 'archived') return Boolean(item.archived)
                  return Boolean(item.stale && !item.archived)
                })}
                onClick={(value) => changeFilter('archived', value)}
              >
                {option.label}
              </FilterChip>
            ))}
          </FilterRow>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] text-[#77796d] dark:text-gray-400">
            <span className="inline-flex items-center gap-1"><span className={`h-3 w-3 rounded-[3px] ${RUN_BLOCK_CLASS.success}`} />成功</span>
            <span className="inline-flex items-center gap-1"><span className={`h-3 w-3 rounded-[3px] ${RUN_BLOCK_CLASS.failure}`} />失败</span>
            <span className="inline-flex items-center gap-1"><span className={`h-3 w-3 rounded-[3px] ${RUN_BLOCK_CLASS.running}`} />运行中</span>
            <span className="inline-flex items-center gap-1"><span className={`h-3 w-3 rounded-[3px] ${RUN_BLOCK_CLASS.skipped}`} />跳过</span>
            <span>每格一次最近运行，最新在最右；≥{AUTOMATION_STALE_DAYS} 天未运行记为异常。</span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] border-separate border-spacing-0 text-left text-[13px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-[0.1em] text-[#858779] dark:text-[#8e9ab0]">
                <th className="border-b border-[#e6e7df] px-3 py-2 dark:border-[#263142]">状态</th>
                <th className="border-b border-[#e6e7df] px-3 py-2 dark:border-[#263142]">名称</th>
                <th className="border-b border-[#e6e7df] px-3 py-2 dark:border-[#263142]">环境</th>
                <th className="border-b border-[#e6e7df] px-3 py-2 dark:border-[#263142]">触发</th>
                <th className="border-b border-[#e6e7df] px-3 py-2 dark:border-[#263142]">最近运行</th>
                <th className="border-b border-[#e6e7df] px-3 py-2 dark:border-[#263142]">最近运行轨迹</th>
                <th className="border-b border-[#e6e7df] px-3 py-2 dark:border-[#263142]">风险</th>
              </tr>
            </thead>
            <tbody>
              {pagedRegistry.map((item) => {
                const open = openId === item.id
                return (
                  <FragmentRow
                    key={item.id}
                    item={item}
                    open={open}
                    focused={item.id === focusTask}
                    toggling={togglingId === item.id}
                    copied={copied}
                    archiveOpen={archiveDraft.id === item.id}
                    archiveNote={archiveDraft.id === item.id ? archiveDraft.note : ''}
                    archiveSaving={archiveSavingId === item.id}
                    archiveError={archiveDraft.id === item.id ? archiveError : ''}
                    onToggle={togglePause}
                    onCopy={copyText}
                    onOpen={() => setOpenId(open ? '' : item.id)}
                    onOpenArchive={openArchiveForm}
                    onCancelArchive={closeArchiveForm}
                    onArchiveNoteChange={(note) => setArchiveDraft((current) => ({ ...current, note }))}
                    onArchive={archiveTask}
                    onRestore={restoreTask}
                  />
                )
              })}
              {!loading && !pagedRegistry.length ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-sm text-[#77796d] dark:text-gray-400">没有符合筛选条件的自动化。</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <div className="px-4 pb-3">
          <Pagination page={registryPage} total={filteredRegistry.length} pageSize={PAGE_SIZE} onChange={setRegistryPage} />
        </div>
      </section>

      <p className="mt-4 text-[12px] leading-6 text-[#858779] dark:text-gray-400">
        状态检测按最近一次有效运行判定：最近成功为正常，最近失败为失败，超过 {AUTOMATION_STALE_DAYS} 天未运行记为异常，尚无运行记录为未测；已暂停和已归档单独标注。调度状态表示任务是否启用：定时任务在两次触发之间仍显示“已启用”，仅有实时执行记录时才使用“运行中”，“按需运行”表示由人工触发。
        归档不会删除任务登记，只将任务移出默认活跃列表并保存归档时间与备注，可随时恢复。
      </p>
    </AdminPage>
  )
}

function FailureFocus({ item, taskId }) {
  if (!item) {
    return (
      <section id="ops-failure" className="scroll-mt-24 mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
        台账里没有任务 <code className="font-mono">{taskId}</code>，请核对任务链接。
      </section>
    )
  }
  const incident = item.incident
  const when = formatIncidentTime(incident?.at)
  return (
    <section id="ops-failure" className="scroll-mt-24 mb-4 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 dark:border-rose-900 dark:bg-rose-950/40">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-rose-700 dark:text-rose-300">这次失败</p>
          <h2 className="mt-1 text-base font-semibold text-rose-950 dark:text-rose-50">{incident?.taskName || item.name}</h2>
          <p className="mt-1 text-[13px] leading-6 text-rose-900 dark:text-rose-100">
            {incident?.error || '最近没有读到这次失败的错误摘要。'}
          </p>
          <p className="mt-1 font-mono text-[12px] text-rose-800 dark:text-rose-200">{[when, item.id].filter(Boolean).join(' · ')}</p>
          {incident && !incident.runUrl ? (
            <p className="mt-1 text-[12px] text-rose-800 dark:text-rose-200">这次告警没有带上部署日志链接。</p>
          ) : null}
        </div>
        {incident?.runUrl ? (
          <AdminButton href={incident.runUrl} target="_blank" rel="noreferrer">打开部署日志</AdminButton>
        ) : null}
      </div>
    </section>
  )
}

function formatIncidentTime(at) {
  const time = Number(at)
  if (!time) return ''
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(time)
  } catch {
    return ''
  }
}

function RunHistoryStrip({ runs }) {
  const list = Array.isArray(runs) ? runs : []
  if (!list.length) {
    return <span className="text-[11px] text-[#858779] dark:text-gray-500">尚无运行记录</span>
  }
  const label = [...list]
    .reverse()
    .map((run) => `${formatRunTime(run.at)} ${RUN_STATE_TEXT[run.conclusion] || run.conclusion || '未知'}`)
    .join('，')
  return (
    <div className="flex items-center gap-1" role="img" aria-label={`最近运行轨迹：${label}`}>
      {list.map((run, index) => {
        const conclusion = run.conclusion || 'skipped'
        const latest = index === list.length - 1
        const detail = `${formatRunTime(run.at)} ${RUN_STATE_TEXT[conclusion] || conclusion}${run.error ? ` · ${run.error}` : ''}`
        return (
          <span
            key={`${run.at}-${index}`}
            title={detail}
            className={`h-6 w-6 rounded-[5px] ${RUN_BLOCK_CLASS[conclusion] || RUN_BLOCK_CLASS.skipped} ${
              latest ? 'ring-2 ring-[#15140f] ring-offset-1 dark:ring-gray-100 dark:ring-offset-[#10161f]' : ''
            }`}
          />
        )
      })}
    </div>
  )
}

function FragmentRow({
  item,
  open,
  focused,
  toggling,
  copied,
  archiveOpen,
  archiveNote,
  archiveSaving,
  archiveError,
  onToggle,
  onCopy,
  onOpen,
  onOpenArchive,
  onCancelArchive,
  onArchiveNoteChange,
  onArchive,
  onRestore,
}) {
  const state = automationBoardState(item)
  const idleDays = automationIdleDays(item)
  return (
    <>
      <tr
        onClick={onOpen}
        className={`cursor-pointer transition ${
          focused && item.incident
            ? 'bg-rose-50 dark:bg-rose-950/30'
            : open
              ? 'bg-[#f4f5ee] dark:bg-[#151d29]'
              : 'hover:bg-[#f8f9f3] dark:hover:bg-[#131b26]'
        }`}
      >
        <td className="border-b border-[#f0f1ea] px-3 py-2.5 dark:border-[#1c2632]">
          <div className="flex flex-col items-start gap-1">
            <StatusPill tone={state.tone} size="sm">{state.label}</StatusPill>
            {state.key === 'stale' ? (
              <span className="text-[10px] text-amber-700 dark:text-amber-300">
                {idleDays !== null ? `${idleDays} 天未运行` : `≥${AUTOMATION_STALE_DAYS} 天未运行`}
              </span>
            ) : null}
          </div>
        </td>
        <td className="border-b border-[#f0f1ea] px-3 py-2.5 dark:border-[#1c2632]">
          <div className="font-medium text-[#15140f] dark:text-gray-100">{item.name}</div>
          <div className="font-mono text-[11px] text-[#858779] dark:text-gray-500">{item.id}</div>
        </td>
        <td className="border-b border-[#f0f1ea] px-3 py-2.5 dark:border-[#1c2632]">
          <StatusPill tone={item.scope === 'cloud' ? 'info' : 'neutral'} size="sm">{scopeText(item.scope)}</StatusPill>
        </td>
        <td className="max-w-[180px] border-b border-[#f0f1ea] px-3 py-2.5 text-[12px] text-[#54554e] dark:border-[#1c2632] dark:text-gray-300">{item.trigger}</td>
        <td className="border-b border-[#f0f1ea] px-3 py-2.5 text-[12px] text-[#686962] dark:border-[#1c2632] dark:text-gray-400">{item.lastRun}</td>
        <td className="border-b border-[#f0f1ea] px-3 py-2.5 dark:border-[#1c2632]">
          <RunHistoryStrip runs={item.history} />
          <div className="mt-1 text-[11px] text-[#858779] dark:text-gray-500">{item.successRate}</div>
        </td>
        <td className="border-b border-[#f0f1ea] px-3 py-2.5 dark:border-[#1c2632]">
          <StatusPill tone={riskTone(item.riskLevel)} size="sm">{riskText(item.riskLevel)}</StatusPill>
        </td>
      </tr>
      {open ? (
        <tr id={focused ? 'ops-task-details' : undefined} className="bg-[#fafbf6] dark:bg-[#0f1722]">
          <td colSpan={7} className="border-b border-[#e6e7df] px-4 py-3 dark:border-[#263142]">
            <div className="grid gap-3 lg:grid-cols-[1fr_auto]">
              <div className="min-w-0">
                <p className="text-[13px] leading-6 text-[#3f4039] dark:text-gray-200">{item.description}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <StatusPill tone={item.status === 'paused' ? 'neutral' : item.status === 'active' || item.status === 'running' ? 'success' : 'info'} size="sm">
                    调度：{statusText(item.status)}
                  </StatusPill>
                  <StatusPill tone={item.autoRun ? 'info' : 'neutral'} size="sm">自动执行：{item.autoRun ? '是' : '否'}</StatusPill>
                  <StatusPill tone={item.reviewRequired ? 'warning' : 'success'} size="sm">人工审核：{item.reviewRequired ? '是' : '否'}</StatusPill>
                  {(item.artifacts || []).map((artifact) => (
                    <span key={artifact} className="rounded border border-[#d9dbd1] px-2 py-0.5 font-mono text-[11px] text-[#6b6d61] dark:border-[#263142] dark:text-gray-400">
                      {artifact}
                    </span>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-[12px] text-[#686962] dark:text-gray-400">
                  <span>仓库：<code className="font-mono">{item.repository || '—'}</code></span>
                  <span>入口：<code className="font-mono break-all">{item.entry || '—'}</code></span>
                </div>
              </div>
              <div className="flex flex-wrap items-start gap-2">
                {item.outputHref ? (
                  <AdminButton href={item.outputHref} target="_blank" rel="noreferrer" size="sm">阅读周刊</AdminButton>
                ) : null}
                {item.adminHref ? (
                  <AdminButton href={item.adminHref} size="sm">进入管理</AdminButton>
                ) : null}
                {String(item.entry || '').startsWith('http') ? (
                  <AdminButton href={item.entry} target="_blank" rel="noreferrer" size="sm">打开入口</AdminButton>
                ) : null}
                <AdminButton type="button" size="sm" onClick={() => onCopy(item.id, item.registryText)}>
                  {copied === item.id ? '已复制' : '复制任务字段'}
                </AdminButton>
                {item.pausable ? (
                  <AdminButton type="button" size="sm" onClick={() => onToggle(item)} disabled={toggling}>
                    {toggling ? '处理中…' : item.status === 'paused' ? '恢复执行' : '暂停'}
                  </AdminButton>
                ) : null}
                {item.archived ? (
                  <AdminButton type="button" size="sm" onClick={() => onRestore(item)} disabled={archiveSaving}>
                    {archiveSaving ? '处理中…' : '恢复任务'}
                  </AdminButton>
                ) : archiveOpen ? null : (
                  <AdminButton type="button" size="sm" onClick={() => onOpenArchive(item)} disabled={archiveSaving}>
                    归档
                  </AdminButton>
                )}
              </div>
            </div>
            {item.archived ? (
              <div className="mt-3 rounded-lg border border-[#d8dad0] bg-white/70 px-3 py-2 text-[12px] leading-6 text-[#54554e] dark:border-[#263142] dark:bg-[#0f1722] dark:text-gray-300">
                <p className="font-medium text-[#15140f] dark:text-gray-100">已归档</p>
                <p>归档时间：{item.archivedAt ? formatIncidentTime(item.archivedAt) : '未知'} · 归档人：{item.archivedBy || 'admin'}</p>
                <p>归档备注：{item.archiveNote || '—'}</p>
              </div>
            ) : null}
            {archiveOpen && !item.archived ? (
              <div className="mt-3 rounded-lg border border-[#d8dad0] bg-white/70 px-3 py-2 dark:border-[#263142] dark:bg-[#0f1722]">
                <label className="block text-[12px] font-medium text-[#15140f] dark:text-gray-100" htmlFor={`archive-note-${item.id}`}>
                  归档备注（必填）
                </label>
                <textarea
                  id={`archive-note-${item.id}`}
                  rows={2}
                  maxLength={300}
                  value={archiveNote}
                  onChange={(event) => onArchiveNoteChange(event.target.value)}
                  placeholder="写明为什么归档、最近运行情况"
                  className="mt-1 w-full rounded-lg border border-[#d8dad0] bg-white px-2.5 py-1.5 text-[12px] leading-5 text-[#3f4039] outline-none focus:border-[#8b5a1f] dark:border-[#2b3644] dark:bg-[#0e141d] dark:text-gray-200"
                />
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <AdminButton type="button" size="sm" variant="primary" onClick={() => onArchive(item)} disabled={archiveSaving || !archiveNote.trim()}>
                    {archiveSaving ? '归档中…' : '确认归档'}
                  </AdminButton>
                  <AdminButton type="button" size="sm" onClick={onCancelArchive} disabled={archiveSaving}>取消</AdminButton>
                  {archiveError ? <span role="alert" className="text-[12px] text-rose-700 dark:text-rose-300">{archiveError}</span> : null}
                </div>
              </div>
            ) : null}
          </td>
        </tr>
      ) : null}
    </>
  )
}

function FilterRow({ label, children }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-8 shrink-0 text-[11px] text-[#858779] dark:text-[#8e9ab0]">{label}</span>
      <div role="group" aria-label={`按${label}筛选`} className="flex flex-wrap gap-1.5">
        {children}
      </div>
    </div>
  )
}

function FilterChip({ current, value, count, onClick, children }) {
  const active = current === value
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => onClick(value)}
      className={[
        'rounded-full border px-2.5 py-1 text-xs transition',
        active
          ? 'border-[#8b5a1f] bg-[#e7eadc] text-[#8a6b2e] dark:border-[#d7a85c] dark:bg-[#1b1c13] dark:text-[#9aa27a]'
          : 'border-[#caccc0] bg-white text-[#63645a] hover:bg-[#edefe7] dark:border-[#2d3744] dark:bg-[#10161f] dark:text-[#9aa6b6] dark:hover:bg-[#151c25]',
      ].join(' ')}
    >
      {children}
      <span className="ml-1 font-mono text-[10px] opacity-70">{count}</span>
    </button>
  )
}

export default function OpsConsole() {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-sm text-[#77796d] dark:text-gray-400">正在打开任务台账</p>}>
      <OpsConsoleClient />
    </Suspense>
  )
}

const STAT_TONE = {
  success: 'text-emerald-700 dark:text-emerald-300',
  warning: 'text-amber-700 dark:text-amber-300',
  danger: 'text-rose-700 dark:text-rose-300',
  neutral: 'text-[#15140f] dark:text-gray-100',
}

function Stat({ label, value, tone = 'neutral' }) {
  return (
    <div className="rounded-xl border border-[#d5d7cd] bg-white/70 px-4 py-2.5 dark:border-[#252e39] dark:bg-[#10161f]">
      <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#858779] dark:text-[#8e9ab0]">{label}</div>
      <div className={`mt-0.5 text-xl font-semibold ${STAT_TONE[tone] || STAT_TONE.neutral}`}>{value}</div>
    </div>
  )
}
