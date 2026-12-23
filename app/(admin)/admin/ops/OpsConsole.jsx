'use client'

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'

import { normalizeOpsTaskId } from '../../../../lib/admin/adminRoutes'
import { automationFocusTarget, countAutomationFacet, filterAutomationRegistry } from '../../../../lib/admin/adminOpsRegistry'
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
  const pagedRegistry = filteredRegistry.slice((registryPage - 1) * PAGE_SIZE, registryPage * PAGE_SIZE)
  const filtersActive = Object.values(filters).some((value) => value !== 'all')
  const facetCount = useCallback(
    (skip, predicate) => countAutomationFacet(registry, filters, skip, predicate),
    [registry, filters],
  )
  const visibleScheduleOptions = SCHEDULE_OPTIONS.filter(
    (option) => option.value !== 'running' || filters.schedule === 'running' || facetCount('schedule', (item) => item.status === 'running') > 0,
  )
  const stats = {
    totalTasks: filteredRegistry.length,
    cloudTasks: filteredRegistry.filter((item) => item.scope === 'cloud').length,
    localTasks: filteredRegistry.filter((item) => item.scope === 'local').length,
    reviewRequired: filteredRegistry.filter((item) => item.reviewRequired).length,
  }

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
      description="云端与本地自动化统一登记；列表紧凑展示，点击任意一行查看详情。"
      notificationTargetReady={!loading && !error && !!status}
      actions={
        <div className="flex flex-wrap gap-2">
          <AdminButton href="/admin/ops?tab=runs">运行记录</AdminButton>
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
      {focusTask && !loading && !error && (!focusedItem || focusedItem.incident) ? <FailureFocus item={focusedItem} taskId={focusTask} /> : null}

      <section className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="自动化总数" value={loading ? '—' : stats.totalTasks ?? '—'} />
        <Stat label="云端自动化" value={loading ? '—' : stats.cloudTasks ?? '—'} />
        <Stat label="本地自动化" value={loading ? '—' : stats.localTasks ?? '—'} />
        <Stat label="需人工审核" value={loading ? '—' : stats.reviewRequired ?? '—'} />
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
            <h2 className="text-sm font-semibold text-[#15140f] dark:text-gray-100">自动化列表</h2>
            <p className="text-[11px] text-[#858779] dark:text-gray-500">点击标签切换分类，点击行查看详情；共 {filteredRegistry.length} 条</p>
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
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] border-separate border-spacing-0 text-left text-[13px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-[0.1em] text-[#858779] dark:text-[#8e9ab0]">
                <th className="border-b border-[#e6e7df] px-3 py-2 dark:border-[#263142]">调度状态</th>
                <th className="border-b border-[#e6e7df] px-3 py-2 dark:border-[#263142]">名称</th>
                <th className="border-b border-[#e6e7df] px-3 py-2 dark:border-[#263142]">环境</th>
                <th className="border-b border-[#e6e7df] px-3 py-2 dark:border-[#263142]">触发</th>
                <th className="border-b border-[#e6e7df] px-3 py-2 dark:border-[#263142]">最近运行</th>
                <th className="border-b border-[#e6e7df] px-3 py-2 dark:border-[#263142]">成功率</th>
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
                    onToggle={togglePause}
                    onCopy={copyText}
                    onOpen={() => setOpenId(open ? '' : item.id)}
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

      <p className="mt-4 text-[12px] leading-6 text-[#858779] dark:text-gray-500">
        调度状态表示任务是否已启用：定时任务在两次触发之间仍显示“已启用”，仅有实时执行记录时才使用“运行中”；“按需运行”表示由人工触发。最近一次执行结果见任务中心的“最近运行”。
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

function FragmentRow({ item, open, focused, toggling, copied, onToggle, onCopy, onOpen }) {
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
          <StatusPill tone={item.status === 'paused' ? 'danger' : item.status === 'active' || item.status === 'running' ? 'success' : 'neutral'} size="sm">
            {statusText(item.status)}
          </StatusPill>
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
        <td className="border-b border-[#f0f1ea] px-3 py-2.5 text-[12px] text-[#686962] dark:border-[#1c2632] dark:text-gray-400">{item.successRate}</td>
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
              </div>
            </div>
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

function Stat({ label, value }) {
  return (
    <div className="rounded-xl border border-[#d5d7cd] bg-white/70 px-4 py-2.5 dark:border-[#252e39] dark:bg-[#10161f]">
      <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#858779] dark:text-[#8e9ab0]">{label}</div>
      <div className="mt-0.5 text-xl font-semibold text-[#15140f] dark:text-gray-100">{value}</div>
    </div>
  )
}
