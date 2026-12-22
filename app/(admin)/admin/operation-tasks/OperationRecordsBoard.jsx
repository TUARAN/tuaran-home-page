'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AdminButton from '../../components/ui/AdminButton'
import DataTable from '../../components/ui/DataTable'
import Section from '../../components/ui/Section'
import StatusPill from '../../components/ui/StatusPill'
import { reviewOperations } from '../../../../lib/admin/operationReview'
import {
  OPERATION_STATUS_FILTERS,
  OPERATION_TYPE_FILTERS,
  buildOperationRecords,
  filterOperationRecords,
  operationFilterOptions,
} from '../../../../lib/admin/operationRecords'
import {
  OPERATION_TASK_HANDOVER_NOTES,
  OPERATION_TASK_RECORDINGS,
} from '../../../../lib/admin/operationTasks'

const field = 'min-w-0 rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-gray-600'
const date = value => new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
const duration = ms => ms < 60000 ? '不足 1 分钟' : Math.floor(ms / 60000) + ' 分钟'
const average = list => list.length ? duration(list.reduce((a, b) => a + b, 0) / list.length) : '—'

const actionColumns = [
  { key: 'executor', header: '执行者', width: '7rem', minWidth: '6.5rem' },
  { key: 'action', header: '操作', minWidth: '12rem' },
  { key: 'count', header: '次数', align: 'right', width: '6.5rem', minWidth: '5.5rem' },
  { key: 'result', header: '结果', minWidth: '16rem' },
]

const noteColumns = [
  { key: 'area', header: '方面', width: '7.5rem', minWidth: '6.5rem' },
  { key: 'note', header: '记录' },
]

const reviewColumns = [
  { key: 'executor', header: '执行者' },
  { key: 'method', header: '处置方法' },
  { key: 'count', header: '登记次数' },
  { key: 'verified', header: '后续已验收' },
  { key: 'unverified', header: '未验收或已换方法', render: r => r.count - r.verified - r.pending },
  { key: 'pending', header: '仍在等待' },
  { key: 'response', header: '平均首次响应', render: row => average(row.response) },
  { key: 'recovery', header: '平均等待成功回执', render: row => average(row.recovery) },
]

function Timeline({ label, children }) {
  return (
    <div className="min-w-0 rounded-lg border border-gray-200 px-3 py-2 dark:border-gray-800">
      <dt className="text-[11px] leading-5 text-[#7b7d72] dark:text-gray-500">{label}</dt>
      <dd className="m-0 break-words text-[12px] leading-5 text-[#15140f] dark:text-gray-100">{children}</dd>
    </div>
  )
}

function IncidentDetail({ record }) {
  const { row } = record
  const attempts = (row.actions || []).filter(action => action.method)
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-[#67695d] dark:text-gray-400">
        <span>执行者：{record.executor}</span>
        <a className="underline" href={'https://x.2aran.com/?platform=x&account=' + encodeURIComponent(row.account) + '#monitor'}>查看 X 现场 ↗</a>
        <span>验收只关联最后一次处置之后的成功回执。</span>
      </div>
      <dl className="m-0 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Timeline label="失联前心跳">{date(row.last_seen)}</Timeline>
        <Timeline label="发现">{date(row.detected)}</Timeline>
        {row.heartbeat ? <Timeline label="恢复心跳">{date(row.heartbeat)}</Timeline> : null}
        {row.receipt ? <Timeline label="成功回执">{date(row.receipt)}</Timeline> : null}
        {row.ended ? <Timeline label="结束">{date(row.ended)}</Timeline> : null}
      </dl>
      <div className="grid gap-2">
        <h4 className="m-0 text-sm font-semibold text-[#15140f] dark:text-gray-100">记录明细</h4>
        {row.actions?.length ? (
          <ol className="m-0 grid list-none gap-2 p-0">
            {row.actions.map(action => (
              <li key={action.id} className="rounded-lg border border-gray-200 px-3 py-2 text-xs leading-6 text-[#53554d] dark:border-gray-800 dark:text-gray-300">
                <time dateTime={new Date(action.recorded).toISOString()}>{date(action.recorded)}</time>
                {' · '}
                {action.method ? `${action.executor} · ${action.method}` : `分派给 ${action.executor}`}
                {action.note ? ` · ${action.note}` : ''}
              </li>
            ))}
          </ol>
        ) : (
          <p className="m-0 rounded-lg border border-dashed border-gray-300 px-3 py-3 text-xs leading-6 text-[#67695d] dark:border-gray-700 dark:text-gray-400">
            暂无处置记录。{row.heartbeat ? '心跳已恢复；还需最近处置后的成功回执才能验收。' : '等待恢复在线并产生成功回执。'}
          </p>
        )}
      </div>
      {attempts.length ? (
        <p className="m-0 text-[11px] leading-5 text-[#7b7d72] dark:text-gray-500">已登记 {attempts.length} 次处置尝试。</p>
      ) : null}
    </div>
  )
}

function HistoryDetail({ record }) {
  const { recording, handoverNotes } = record
  return (
    <div className="grid gap-4">
      <div className="space-y-1 text-[12px] leading-6 text-[#67695d] dark:text-gray-400">
        <p className="m-0">{recording.countNote}</p>
        <p className="m-0">{recording.gapNote}</p>
        <p className="m-0">汇报口径：{recording.reportedTotal} · {recording.actions.length} 类动作</p>
      </div>
      <DataTable
        columns={actionColumns}
        rows={recording.actions.map(action => ({ ...action, executor: recording.executor }))}
        rowKey={row => row.id}
        tableClassName="w-full min-w-[46rem]"
        empty={<p className="m-0 py-6 text-center text-xs text-[#7b7d72] dark:text-gray-500">还没有操作记录。</p>}
      />
      <div className="grid gap-2">
        <h4 className="m-0 text-sm font-semibold text-[#15140f] dark:text-gray-100">交接复盘</h4>
        <DataTable
          columns={noteColumns}
          rows={handoverNotes}
          rowKey={note => note.id}
          tableClassName="w-full min-w-[38rem]"
        />
      </div>
    </div>
  )
}

function OperationRecord({ record }) {
  return (
    <details className="group rounded-xl border border-gray-200 bg-white/70 dark:border-gray-800 dark:bg-transparent">
      <summary className="flex cursor-pointer list-none flex-wrap items-start justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="m-0 text-sm font-semibold text-[#15140f] dark:text-gray-100">{record.title}</h3>
            <StatusPill tone={record.statusTone}>{record.statusLabel}</StatusPill>
            <span className="text-[11px] text-[#7b7d72] dark:text-gray-500">{record.typeLabel}</span>
          </div>
          <p className="mb-0 mt-1 text-xs leading-6 text-[#67695d] dark:text-gray-400">
            {record.kind === 'incident'
              ? `${record.executor} · 发现 ${date(record.row.detected)}`
              : `${record.executor} · ${record.recording.period}`}
          </p>
          {record.kind === 'history' ? (
            <p className="m-0 text-xs leading-6 text-[#67695d] dark:text-gray-400">
              {record.recording.target} · 汇报口径 {record.recording.reportedTotal} · {record.recording.actions.length} 类动作
            </p>
          ) : null}
        </div>
        <span className="shrink-0 text-xs text-[#67695d] underline dark:text-gray-400 group-open:hidden">查看详情</span>
        <span className="hidden shrink-0 text-xs text-[#67695d] underline dark:text-gray-400 group-open:inline">收起详情</span>
      </summary>
      <div className="border-t border-gray-200 p-4 dark:border-gray-800">
        {record.kind === 'incident' ? <IncidentDetail record={record} /> : <HistoryDetail record={record} />}
      </div>
    </details>
  )
}

export default function OperationRecordsBoard() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [filters, setFilters] = useState({ type: '', account: '', status: '', executor: '' })
  const active = useRef(false)

  const save = useCallback(async () => {
    if (active.current) return false
    active.current = true
    setBusy(true)
    try {
      const res = await fetch('/api/admin/operation-tasks', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'sync' }),
      })
      const result = await res.json()
      if (!res.ok) {
        setError(result.error === 'MIGRATION_REQUIRED' ? '任务表尚未初始化，请应用迁移 0168。'
          : res.status === 400 ? '同步请求被拒绝。' : '无法同步，请核对登录状态和数据库连接。')
        return false
      }
      setData(result)
      setError('')
      return true
    } catch {
      setError('连接中断，请刷新核对后再查看。')
      return false
    } finally {
      active.current = false
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    save()
    const timer = setInterval(() => { if (!document.hidden) save() }, 60000)
    return () => clearInterval(timer)
  }, [save])

  const records = useMemo(() => buildOperationRecords({
    data,
    recordings: OPERATION_TASK_RECORDINGS,
    handoverNotes: OPERATION_TASK_HANDOVER_NOTES,
  }), [data])
  const options = useMemo(() => operationFilterOptions(records), [records])
  const visible = useMemo(() => filterOperationRecords(records, filters), [records, filters])
  const recent = useMemo(() => (data?.incidents || []).filter(row => row.detected >= data.now - 30 * 86400000), [data])
  const reviewRows = useMemo(() => reviewOperations(recent), [recent])

  const setFilter = key => event => setFilters(current => ({
    ...current,
    [key]: event.target.value,
    ...(key === 'type' && event.target.value === 'history' ? { account: '' } : {}),
  }))

  return (
    <>
      <Section
        title="运营记录"
        description="只读展示巡检与交接记录；按账号、状态、类型和执行者筛选，点击记录查看详情。"
        actions={(
          <>
            <span className="text-[12px] tabular-nums text-[#82847a] dark:text-gray-500">共 {visible.length} 条</span>
            <AdminButton disabled={busy} onClick={() => save()}>{busy ? '同步中…' : '刷新记录'}</AdminButton>
          </>
        )}
      >
        {error && <p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="grid gap-1 text-[11px] text-[#7b7d72] dark:text-gray-500">
            记录类型
            <select className={field} aria-label="筛选记录类型" value={filters.type} onChange={setFilter('type')}>
              {OPERATION_TYPE_FILTERS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-[11px] text-[#7b7d72] dark:text-gray-500">
            账号
            <select className={field} aria-label="筛选 X 账号" value={filters.account} onChange={setFilter('account')} disabled={filters.type === 'history'}>
              <option value="">全部账号</option>
              {options.accounts.map(account => <option key={account} value={account}>@{account}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-[11px] text-[#7b7d72] dark:text-gray-500">
            状态
            <select className={field} aria-label="筛选记录状态" value={filters.status} onChange={setFilter('status')}>
              {OPERATION_STATUS_FILTERS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-[11px] text-[#7b7d72] dark:text-gray-500">
            执行者
            <select className={field} aria-label="筛选执行者" value={filters.executor} onChange={setFilter('executor')}>
              <option value="">全部执行者</option>
              {options.executors.map(executor => <option key={executor} value={executor}>{executor}</option>)}
            </select>
          </label>
        </div>
        {!data ? (
          <p className="m-0 py-4 text-sm text-[#67695d] dark:text-gray-400">正在同步记录…</p>
        ) : visible.length ? (
          <div className="grid gap-3">
            {visible.map(record => <OperationRecord key={record.id} record={record} />)}
          </div>
        ) : (
          <p className="m-0 rounded-lg border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-[#67695d] dark:border-gray-700 dark:text-gray-400">
            没有符合条件的记录。
          </p>
        )}
      </Section>

      <Section
        title="近 30 天处置复盘"
        description="仅统计结构化登记的处置。一次验收最多对应最后一次处置，不把分派当成操作；历史汇报单列在上方记录中。"
      >
        {data ? (
          <DataTable
            columns={reviewColumns}
            rows={reviewRows}
            rowKey={row => row.key}
            tableClassName="min-w-[58rem]"
            empty={<p className="m-0 text-sm text-[#67695d] dark:text-gray-400">暂无结构化处置记录；历史 Grokbot 汇总见上方记录详情。</p>}
          />
        ) : <p className="m-0 text-sm text-[#67695d] dark:text-gray-400">正在同步记录…</p>}
      </Section>
    </>
  )
}
