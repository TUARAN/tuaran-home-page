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

export function DistributionHistory({ history }) {
  if (!history) return null
  const backlog = history.backlog || []
  const completed = backlog.filter((item) => item.complete).length
  return (
    <>
      {backlog.length > 0 && (
        <Disclosure title="译稿补发" summary={`已处理 ${completed}/${backlog.length} 篇`}>
          <p className="m-0 text-xs leading-5 text-[var(--admin-muted)]">
            每天正常分发两篇，另补一篇。未完成的次日继续，已发布和审核中的平台不重发，跳过时需说明原因。
          </p>
          <ol className="m-0 list-none divide-y divide-[var(--admin-line-soft)] p-0">
            {backlog.map((item) => (
              <li key={item.id} className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2">
                <a className="min-w-0 break-words font-medium hover:underline [overflow-wrap:anywhere]" href={item.url} target="_blank" rel="noreferrer">
                  {item.order}. {item.title}
                </a>
                <span className="text-xs text-[var(--admin-muted)]">
                  {item.complete ? '本轮已处理' : '待核验 · ' + item.remaining.map((id) => distributionPlatformShortLabel(id) || id).join('、')}
                </span>
                {item.adminNote && <p className="m-0 w-full text-xs text-[var(--admin-muted)] [overflow-wrap:anywhere]">{item.adminNote}</p>}
              </li>
            ))}
          </ol>
        </Disclosure>
      )}
      <Disclosure title="历史统计" summary={`全部形态 · ${history.articleCount} 条内容`}>
        <p className="m-0 text-xs leading-5 text-[var(--admin-muted)]">
          不受列表筛选影响。每篇内容只归入一类，依次优先看失败、待处理、审核中、已发布、跳过和取消。草稿计入待处理。
        </p>
        <table className="w-full max-w-xl text-right text-xs tabular-nums">
          <thead className="text-[var(--admin-muted)]">
            <tr><th className="text-left">状态</th><th>内容数</th><th>平台结果数</th></tr>
          </thead>
          <tbody>
            {Object.entries(PROGRESS).map(([key, item]) => (
              <tr key={key} className="border-t border-[var(--admin-line-soft)]">
                <th scope="row" className="py-1.5 text-left font-normal">{item.label}</th>
                <td>{history.articles[key]}</td>
                <td>{history.platforms[key]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="m-0 text-xs leading-5 text-[var(--admin-muted)]">
          同一形态按内容键归并，缺少内容键时按链接归并。每篇在同一平台只计一次，保留优先级为已发布、审核中、最近回报。
        </p>
      </Disclosure>
    </>
  )
}
