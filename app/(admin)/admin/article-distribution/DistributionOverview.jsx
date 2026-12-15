import { useState } from 'react'
import DashboardMetric from '../../components/ui/DashboardMetric'
import DataTable from '../../components/ui/DataTable'
import { copyPlainText } from '../../../../lib/content/contentClipboard'
import CollapsibleSection from '../../components/ui/CollapsibleSection'
import { distributionProgress } from '../../../../lib/distribution/progress'
import { distributionPlatformShortLabel } from '../../../../lib/distribution/platforms'

const PROGRESS = {
  published: { label: '已发布', bar: 'bg-emerald-600 dark:bg-emerald-400' },
  reviewing: { label: '审核中', bar: 'bg-sky-500 dark:bg-sky-400', text: 'text-sky-700 dark:text-sky-300' },
  failed: { label: '失败', bar: 'bg-rose-500 dark:bg-rose-400', text: 'text-rose-700 dark:text-rose-300' },
  pending: { label: '待处理', bar: 'bg-amber-400', text: 'text-amber-800 dark:text-amber-300' },
  skipped: { label: '跳过', bar: 'bg-slate-400', text: 'text-[var(--admin-muted)]' },
  cancelled: { label: '取消', bar: 'bg-stone-300 dark:bg-stone-600', text: 'text-[var(--admin-muted)]' },
}

const VIEWS = [
  ['pending', '待处理'],
  ['failed', '有失败'],
  ['reviewing', '审核中'],
  ['published', '已有发布'],
]

export function ProgressFilters({ counts, value, onChange, shapeLabel }) {
  return (
    <div role="group" aria-label="按平台进度筛选，同一篇可匹配多项" className="grid min-w-0 grid-cols-5 items-stretch border-b border-[var(--admin-line)] sm:flex sm:flex-wrap sm:items-center sm:gap-x-5">
      {[['', '全部' + shapeLabel], ...VIEWS].map(([key, label]) => {
        const active = key === value
        return (
          <button
            key={key}
            type="button"
            aria-pressed={active}
            title={key ? `至少一个平台${PROGRESS[key].label}` : undefined}
            className={`inline-flex min-h-10 min-w-0 flex-col-reverse items-center justify-center gap-1 border-b-2 py-1.5 text-[11px] transition-colors sm:flex-row sm:gap-1.5 sm:text-[13px] hover:text-[var(--admin-ink)] ${active ? 'border-current font-semibold text-[var(--admin-ink)]' : 'border-transparent text-[var(--admin-muted)]'}`}
            onClick={() => onChange(key)}
          >
            {label}
            <span className={`rounded px-1.5 py-0.5 text-xs font-medium tabular-nums sm:text-[11px] ${active ? 'bg-[var(--admin-ink)] text-[var(--admin-surface)]' : 'bg-[var(--admin-canvas)]'}`}>
              {counts?.[key || 'all'] ?? '—'}
            </span>
          </button>
        )
      })}
      <span className="ml-auto hidden text-[11px] text-[var(--admin-muted)] lg:inline">按最新回报统计，同一篇可匹配多项</span>
    </div>
  )
}

export function PlatformProgress({ job, platform = '' }) {
  const counts = distributionProgress(job, platform)
  if (!counts.total) return <span className="text-xs text-[var(--admin-muted)]">暂无平台</span>
  const segments = Object.entries(PROGRESS).filter(([key]) => counts[key])
  return (
    <div className="min-w-0 space-y-1.5">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs tabular-nums">
        <span className="font-medium text-[var(--admin-ink)]">
          已发 {counts.published}/{counts.total}
        </span>
        {segments.map(([key, item]) => key !== 'published' && (
          <span key={key} className={item.text}>{item.label} {counts[key]}</span>
        ))}
      </div>
      <div aria-hidden="true" className="flex h-1 w-full gap-px overflow-hidden rounded-full">
        {segments.map(([key, item]) => (
          <span key={key} style={{ flex: counts[key] }} className={item.bar} />
        ))}
      </div>
    </div>
  )
}

export function Disclosure({ title, summary, children }) {
  return (
    <CollapsibleSection variant="nested" title={title} badge={summary} badgeTone="neutral">
      <div className="min-w-0 space-y-3 text-[13px]">{children}</div>
    </CollapsibleSection>
  )
}

function platformNames(ids) {
  return ids.map((id) => distributionPlatformShortLabel(id) || id).join('、')
}

function CatchupTable({ backlog, today }) {
  const [notice, setNotice] = useState('')
  const completed = backlog.filter((item) => item.complete).length
  const current = backlog.find((item) => item.id === today?.jobId)
  const action = !today ? '请刷新确认今日领取记录'
    : completed === backlog.length ? '全部已处理'
    : current?.complete ? '今日已处理，明天再领下一篇'
    : current ? (today.claimed ? '今日已领取，核验剩余平台' : '今日可领取，先核验平台记录')
    : today.claimed ? '今日已领取，请核对计划记录'
    : '暂无到期译稿，等待计划时间'

  async function copyCheck() {
    const copied = await copyPlainText([
      '只读核验译稿补发。先通过已授权的管理端 GET /api/admin/distribution-jobs 核对 history.today 和 backlog。',
      `上海日期 ${today.day}，计划 ID ${current.id}，原文 ${current.url}。`,
      `仅检查仍在 remaining 中的平台（当前为${platformNames(current.remaining)}）。日期或计划变化、无权限时停止并说明。`,
      '逐平台核对已发链接、审核状态、草稿和失败原因，列出证据、阻塞和下一步。无法确认的标为待人工核验。不要领取、建任务、写回、发布或重发。',
    ].join('\n'))
    setNotice(copied ? '已复制，粘贴给 Agent 后开始核验' : '复制失败，请检查剪贴板权限')
  }

  return (
    <section className="min-w-0 space-y-3">
      <h2 className="m-0 text-sm font-semibold">译稿补发 · 已处理 {completed}/{backlog.length} 篇</h2>
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className="text-xs text-[var(--admin-muted)]">{today?.day} 上海时间</span>
        <strong>{action}</strong>
        {current && <span className="break-words">#{current.order} {current.title}</span>}
        {current && !current.complete && (
          <button type="button" onClick={copyCheck} className="rounded border border-[var(--admin-line)] px-3 py-1.5 text-xs hover:bg-[var(--admin-canvas)]">复制 Agent 核验指令</button>
        )}
        <span role="status" className="text-xs">{notice}</span>
      </div>
      <DataTable className="!touch-auto" rows={backlog} rowKey={(row) => row.id} columns={[
        { key: 'title', header: '译稿', tdClassName: 'min-w-32 [overflow-wrap:anywhere]', render: (row) => (
          <div>
            <a className="font-medium hover:underline" href={row.url} target="_blank" rel="noreferrer">{row.order}. {row.title}</a>
            {row.adminNote && <div className="mt-1 text-xs text-[var(--admin-muted)]">{row.adminNote}</div>}
          </div>
        ) },
        { key: 'progress', header: '平台进度', tdClassName: 'min-w-32', render: (row) => {
          const results = Object.entries(row.platforms)
          return <PlatformProgress job={{ platformIds: Object.keys(row.platforms), results: results.map(([platformId, result]) => ({ platformId, status: result.status })) }} />
        } },
        { key: 'next', header: '下一步', tdClassName: 'min-w-28', render: (row) => {
          if (row.complete) return '已处理，无需重发'
          const failed = row.remaining.filter((id) => row.platforms[id]?.status === 'failed')
          const future = row.plannedAt > today?.now
          const status = row === current ? (today.claimed ? '今日已领取' : '今日可领取')
            : future ? new Date(row.plannedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) + ' 到期' : '排队中'
          return <div><strong className={row === current ? 'text-amber-700 dark:text-amber-300' : ''}>{status}</strong>
            {failed.length > 0 && <div className="mt-1 text-xs text-rose-700 dark:text-rose-300">先查失败原因 · {platformNames(failed)}</div>}
            <div className="mt-1 text-xs">待核验 · {platformNames(row.remaining)}</div></div>
        } },
      ]} />
      <p className="m-0 text-xs leading-5 text-[var(--admin-muted)]">每日正常分发两篇，另补一篇。未完成次日继续。已发、审核中、跳过和取消均计入已处理，跳过需注明原因。</p>
    </section>
  )
}

const SUMMARY_METRICS = [
  ['failed', 'audit', 'danger'],
  ['pending', 'todo', 'warning'],
  ['reviewing', 'eye', 'neutral'],
  ['published', 'approval', 'success'],
  ['skipped', 'logs', 'neutral'],
  ['cancelled', 'archive', 'neutral'],
]

export function DistributionSummary({ history, updatedAt, loading, error }) {
  const time = updatedAt && new Date(updatedAt).toLocaleString('zh-CN', {
    timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  })
  return (
    <section className="admin-section mb-5 overflow-hidden rounded-xl border" aria-labelledby="distribution-summary" aria-busy={loading}>
      <header className="flex items-center justify-between gap-3 px-4 py-3 md:px-5">
        <div>
          <h2 id="distribution-summary" className="text-[13px] font-semibold text-[var(--admin-ink)]">
            全历史分发统计{history && ` · ${history.articleCount} 条内容`}
          </h2>
          <p className="mt-0.5 text-[10.5px] text-[var(--admin-muted)]">
            {time && `更新于 ${time} · `}全部形态，按整篇归类
          </p>
        </div>
        <span role="status" className="shrink-0 rounded-full bg-[var(--admin-canvas)] px-2.5 py-1 text-[10.5px] font-semibold text-[var(--admin-muted)]">
          {loading ? '正在同步' : error ? (history ? '同步失败 · 上次数据' : '读取失败') : '已同步'}
        </span>
      </header>
      <div className="grid grid-cols-2 border-t border-[#e6e7df] dark:border-[#1b2430] md:grid-cols-6">
        {SUMMARY_METRICS.map(([key, icon, tone], index) => (
          <DashboardMetric key={key} index={index} label={PROGRESS[key].label} icon={icon} tone={tone}
            value={history?.articles[key] ?? '—'} sub={`平台结果 ${history?.platforms[key] ?? '—'}`} />
        ))}
      </div>
    </section>
  )
}

export function DistributionHistory({ history }) {
  if (!history) return null
  return (
    <>
      {history.backlog?.length ? <CatchupTable backlog={history.backlog} today={history.today} />
        : <p className="m-0 py-6 text-center text-sm text-[var(--admin-muted)]">暂无译稿补发计划</p>}
      <Disclosure title="统计口径" summary="整篇归类与平台去重">
        <p>整篇按失败、待处理、审核中、已发布、跳过、取消的顺序归入首个匹配状态。草稿计入待处理。例如两个平台已发、一个失败，整篇计为失败，平台分别计为已发 2、失败 1。</p>
        <p>同一形态按内容键归并，缺少内容键时按链接归并。每篇在同一平台只计一次，优先保留已发布、审核中，再看最近回报。</p>
      </Disclosure>
    </>
  )
}
