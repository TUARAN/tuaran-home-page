'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { IconChevronRight, IconX } from '@tabler/icons-react'
import AdminButton from '../../components/ui/AdminButton'
import DataTable from '../../components/ui/DataTable'
import StatusPill from '../../components/ui/StatusPill'
import { buildOperationRecords } from '../../../../lib/admin/operationRecords'

const time = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hour12: false,
})

function actionSummary(actions) {
  const counts = new Map()
  for (const { method } of actions) counts.set(method, (counts.get(method) || 0) + 1)
  const summary = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 4)
    .map(([label, count]) => `${label} ${count} 次`).join(' · ')
  return counts.size > 4 ? summary + ' 等' : summary
}

function OperationSummary({ record, unavailable }) {
  const { recording, actions } = record
  if (!recording && !actions.length) return unavailable || '暂无操作记录'
  return (
    <div className="space-y-1 [overflow-wrap:anywhere]">
      {actions.length > 0 && <div>{actionSummary(actions)}</div>}
      {recording && <div>{recording.actions.filter(item => item.count !== '0').slice(0, 3)
        .map(item => `${item.action} ${item.count} 次`).join(' · ')} 等</div>}
    </div>
  )
}

function HistoryDetail({ record: { recording, handoverNotes } }) {
  return (
    <>
      <div className="space-y-1 text-xs leading-5 text-[var(--admin-muted)]">
        <p className="m-0">{recording.period} · {recording.reportedTotal}</p>
        <p className="m-0">{recording.countNote}</p>
        <p className="m-0">{recording.gapNote}</p>
      </div>
      <DataTable rows={recording.actions} rowKey={row => row.id} className="!touch-auto" columns={[
        { key: 'action', header: '操作', width: '30%' },
        { key: 'count', header: '次数', align: 'right', tdClassName: 'whitespace-nowrap' },
        { key: 'result', header: '处理结果' },
      ]} />
      <h3 className="m-0 text-sm font-semibold">交接复盘</h3>
      <dl className="m-0 grid gap-3 text-[13px] leading-6">
        {handoverNotes.map(({ id, area, note }) => (
          <div key={id}>
            <dt className="font-medium">{area}</dt>
            <dd className="m-0 text-[var(--admin-muted)]">{note}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}

function ActionDetail({ actions }) {
  return (
    <ol className="m-0 list-none divide-y divide-[#eceee6] p-0 dark:divide-[#263142]">
      {actions.map(action => (
        <li key={action.id} className="grid gap-1 py-3 first:pt-0 last:pb-0 sm:grid-cols-[9rem_1fr] sm:gap-4">
          <time dateTime={new Date(action.recorded).toISOString()} className="text-xs leading-6 tabular-nums text-[var(--admin-muted)]">
            {time.format(action.recorded)}
          </time>
          <div className="min-w-0 text-[13px] leading-6 [overflow-wrap:anywhere]">
            <strong className="font-semibold">{action.method}</strong>
            <span className="ml-2 text-[var(--admin-muted)]">{action.target}</span>
            <p className="m-0 whitespace-pre-wrap">{action.note || '未记录结果'}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}

function StrategyDetail({ strategy }) {
  return (
    <>
      <p className="m-0 text-xs leading-5 text-[var(--admin-muted)]">当前策略 · 更新于 {strategy.updated}</p>
      <dl className="m-0 grid gap-3 text-[13px] leading-6">
        {strategy.notes.map(({ id, area, note }) => (
          <div key={id}>
            <dt className="font-medium">{area}</dt>
            <dd className="m-0 text-[var(--admin-muted)]">{note}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}

export function TaskDialog({ record, unavailable, onClose }) {
  const dialog = useRef(null)
  useEffect(() => {
    dialog.current.showModal()
  }, [])
  return (
    <dialog ref={dialog} aria-labelledby="operation-detail-title" onClose={onClose}
      onClick={event => { if (event.target === event.currentTarget) dialog.current.close() }}
      className="m-auto w-[calc(100%_-_1.5rem)] max-w-3xl overflow-hidden rounded-xl border border-[#d8dad0] bg-white p-0 text-[var(--admin-ink)] shadow-2xl backdrop:bg-black/45 dark:border-[#2d3744] dark:bg-[#10161f]">
      <div className="flex max-h-[calc(100dvh-3rem)] flex-col">
        <header className="flex items-start justify-between gap-3 border-b border-[#e2e3da] px-4 py-4 sm:px-5 dark:border-[#263142]">
          <div>
            <h2 id="operation-detail-title" className="m-0 text-base font-semibold">{record.executor} · {record.task}</h2>
            <p className="m-0 mt-1 text-xs leading-5 text-[var(--admin-muted)]">
              {record.target}{record.executor === 'T3' && ' · 每天 21:00 汇总（北京时间）'}
            </p>
          </div>
          <button type="button" aria-label="关闭详情" onClick={() => dialog.current.close()}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10">
            <IconX size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {record.strategy && (
            <section className="space-y-2">
              <h3 className="m-0 text-sm font-semibold">当前策略</h3>
              <StrategyDetail strategy={record.strategy} />
            </section>
          )}
          {record.actions.length > 0 ? (
            <>
              <p className="m-0 text-xs text-[var(--admin-muted)]">操作记录 {record.actions.length} 条 · 按汇报时间倒序（北京时间）</p>
              <ActionDetail actions={record.actions} />
            </>
          ) : !record.recording && <p className="text-sm">{unavailable || '暂无操作记录'}</p>}
          {record.recording && <HistoryDetail record={record} />}
        </div>
      </div>
    </dialog>
  )
}

export default function OperationRecordsBoard() {
  const [actions, setActions] = useState(null)
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (!loading) return
    const controller = new AbortController()
    async function load() {
      try {
        const res = await fetch('/api/admin/operation-tasks', { signal: controller.signal, cache: 'no-store' })
        if (!res.ok) throw new Error()
        const data = await res.json()
        if (!Array.isArray(data.actions)) throw new Error()
        if (!controller.signal.aborted) {
          setActions(data.actions)
          setError(false)
        }
      } catch {
        if (!controller.signal.aborted) setError(true)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    load()
    return () => controller.abort()
  }, [loading])

  const unavailable = actions ? '' : loading ? '加载中…' : '操作记录暂不可用'
  const records = useMemo(() => buildOperationRecords(actions || []), [actions])
  return (
    <div className="min-w-0 space-y-3" aria-busy={loading}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-[var(--admin-muted)]">共 {records.length} 项任务</span>
        <AdminButton type="button" size="sm" disabled={loading} onClick={() => setLoading(true)}>{loading ? '加载中…' : '刷新'}</AdminButton>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">获取操作记录失败。{actions ? '已保留上次结果。' : '仍可查看历史交接。'}</p>}
      <TaskTable records={records} unavailable={unavailable} />
    </div>
  )
}

export function TaskTable({ records, unavailable = '' }) {
  const [selected, setSelected] = useState('')
  const detail = records.find(record => record.executor === selected)
  const columns = [
    {
      key: 'task', header: '运营任务', thClassName: 'w-[38%] sm:w-[26%]', tdClassName: '[overflow-wrap:anywhere]',
      render: row => (
        <div className="space-y-1">
          <div className="text-sm font-semibold leading-5 text-[var(--admin-ink)]">{row.task}</div>
          <div className="text-xs text-[var(--admin-muted)]">{row.target}</div>
          {row.strategy && <div className="text-[11px] leading-5 text-[var(--admin-muted)]">{row.strategy.summary}</div>}
          {row.actions.length > 0 && <div className="text-[11px] tabular-nums text-[var(--admin-muted)]">最近汇报 {time.format(row.actions[0].recorded)}</div>}
          <div className="text-xs sm:hidden">{row.executor} · {row.recording ? '已交接' : '执行中'}</div>
        </div>
      ),
    },
    { key: 'executor', header: '执行者', width: '6rem', hideSm: true, tdClassName: 'font-medium' },
    {
      key: 'status', header: '状态', width: '6rem', hideSm: true,
      render: row => <StatusPill tone={row.recording ? 'neutral' : 'success'} icon={false} size="sm">{row.recording ? '已交接' : '执行中'}</StatusPill>,
    },
    {
      key: 'actions', header: '实际操作', tdClassName: 'leading-6',
      render: row => <OperationSummary record={row} unavailable={unavailable} />,
    },
    {
      key: 'total', header: '操作量', align: 'right', width: '7rem', thClassName: 'hidden md:table-cell', tdClassName: 'hidden md:table-cell',
      render: row => (
        <>
          {row.recording && <div>{row.recording.reportedTotal}</div>}
          {(!row.recording || row.actions.length > 0) && <div>{unavailable ? '—' : `${row.actions.length} 条`}</div>}
        </>
      ),
    },
    {
      key: 'detail', header: '操作', align: 'right', width: '4.25rem',
      render: row => (
        <button type="button" aria-haspopup="dialog" aria-label={`查看 ${row.executor} 运营详情`} onClick={() => setSelected(row.executor)}
          className="inline-flex min-h-10 items-center gap-0.5 whitespace-nowrap text-xs font-medium text-[var(--admin-ink)] hover:underline">
          详情<IconChevronRight size={13} aria-hidden="true" />
        </button>
      ),
    },
  ]
  return (
    <>
      <div className="admin-section overflow-hidden rounded-xl border">
        <DataTable columns={columns} rows={records} rowKey={row => row.executor} className="!touch-auto" tableClassName="table-fixed" />
      </div>
      {detail && <TaskDialog record={detail} unavailable={unavailable} onClose={() => setSelected('')} />}
    </>
  )
}
