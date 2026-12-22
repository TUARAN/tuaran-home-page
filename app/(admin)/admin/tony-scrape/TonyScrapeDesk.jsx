import { TONY_SCRAPE_TASKS } from '../../../../lib/admin/tonyScrapeTasks'
import AdminButton from '../../components/ui/AdminButton'
import AdminPage from '../../components/ui/AdminPage'
import DataTable from '../../components/ui/DataTable'
import Section from '../../components/ui/Section'
import StatusPill from '../../components/ui/StatusPill'

function formatTime(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

const columns = [
  {
    key: 'title',
    header: '任务',
    width: '32%',
    minWidth: '12rem',
    tdClassName: 'min-w-0',
    render: (task) => (
      <div className="min-w-0">
        <p className="m-0 truncate font-medium text-[#15140f] dark:text-gray-100" title={task.title}>{task.title}</p>
        <p className="m-0 mt-0.5 truncate font-mono text-[11px] tabular-nums text-[#82847a] dark:text-gray-500">{task.id}</p>
        {task.note ? (
          <p className="m-0 mt-0.5 line-clamp-2 text-[11px] leading-5 text-[#67695d] dark:text-gray-400" title={task.note}>{task.note}</p>
        ) : null}
      </div>
    ),
  },
  {
    key: 'tool',
    header: '工具',
    hideSm: true,
    width: '8.5rem',
    minWidth: '8.5rem',
    render: (task) => (
      <span className="text-[12px] text-[#53554d] dark:text-gray-300">{task.tool} {task.version}</span>
    ),
  },
  {
    key: 'method',
    header: '方式',
    width: '10rem',
    minWidth: '10rem',
    render: (task) => (
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <StatusPill tone="info" size="sm" icon={false}>{task.method}</StatusPill>
        <span className="text-[11px] tabular-nums text-[#82847a] dark:text-gray-500">{task.resultLabel ?? `${task.ocrBlocks} 块 · ${task.captures} 次`}</span>
      </div>
    ),
  },
  {
    key: 'page',
    header: '页面',
    hideSm: true,
    width: '16%',
    minWidth: '8rem',
    render: (task) => (
      <span className="text-[12px] text-[#53554d] dark:text-gray-300">{task.page}</span>
    ),
  },
  {
    key: 'span',
    header: '覆盖',
    hideSm: true,
    width: '9rem',
    minWidth: '9rem',
    render: (task) => (
      <span className="whitespace-nowrap text-[12px] tabular-nums text-[#53554d] dark:text-gray-300">{task.span}</span>
    ),
  },
  {
    key: 'time',
    header: '时间',
    width: '11rem',
    minWidth: '11rem',
    render: (task) => (
      <p className="m-0 text-[11px] leading-5 tabular-nums text-[#53554d] dark:text-gray-300">
        <span className="block">开始 {formatTime(task.firstCapturedAt)}</span>
        <span className="block text-[#82847a] dark:text-gray-500">最后 {formatTime(task.capturedAt)}</span>
      </p>
    ),
  },
  {
    key: 'actions',
    header: '操作',
    width: '6.5rem',
    minWidth: '6.5rem',
    align: 'right',
    render: (task) => (
      task.boardHref
        ? <AdminButton href={task.boardHref} size="sm">{task.boardLabel}</AdminButton>
        : <span className="text-[11px] text-[#82847a] dark:text-gray-500">—</span>
    ),
  },
]

export default function TonyScrapeDesk() {
  return (
    <AdminPage
      title="东尼抓取任务台"
      description="按任务查找采集时间、覆盖范围和资料入口。原件保留在各任务的归档位置。"
    >
      <Section
        title="抓取记录"
        description="一行一次导出。工具、方式、页面和覆盖写在列里。"
        actions={(
          <span className="text-[12px] tabular-nums text-[#82847a] dark:text-gray-500">共 {TONY_SCRAPE_TASKS.length} 个任务</span>
        )}
      >
        <DataTable
          columns={columns}
          rows={TONY_SCRAPE_TASKS}
          rowKey={(task) => task.id}
          tableClassName="w-full min-w-full table-fixed"
          empty={<p className="m-0 py-6 text-center text-xs text-[#7b7d72] dark:text-gray-500">还没有任务。</p>}
        />
      </Section>
    </AdminPage>
  )
}
