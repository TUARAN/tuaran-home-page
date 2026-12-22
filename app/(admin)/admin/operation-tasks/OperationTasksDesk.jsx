import IncidentBoard from './IncidentBoard'
import {
  OPERATION_TASK_HANDOVER_NOTES,
  OPERATION_TASK_RECORDINGS,
} from '../../../../lib/admin/operationTasks'
import AdminPage from '../../components/ui/AdminPage'
import DataTable from '../../components/ui/DataTable'
import Section from '../../components/ui/Section'

const actionColumns = [
  {
    key: 'executor',
    header: '执行者',
    width: '7rem',
    minWidth: '6.5rem',
    render: (row) => (
      <span className="font-medium text-[#15140f] dark:text-gray-100">{row.executor}</span>
    ),
  },
  {
    key: 'action',
    header: '操作',
    minWidth: '12rem',
    tdClassName: 'min-w-0',
    render: (row) => (
      <span className="font-medium text-[#15140f] dark:text-gray-100">{row.action}</span>
    ),
  },
  {
    key: 'count',
    header: '次数',
    align: 'right',
    width: '6.5rem',
    minWidth: '5.5rem',
    render: (row) => (
      <span className="whitespace-nowrap tabular-nums">{row.count}</span>
    ),
  },
  {
    key: 'result',
    header: '结果',
    minWidth: '16rem',
    render: (row) => (
      <span className="text-[12px] leading-5 text-[#53554d] dark:text-gray-300">{row.result}</span>
    ),
  },
]

const noteColumns = [
  {
    key: 'area',
    header: '方面',
    width: '7.5rem',
    minWidth: '6.5rem',
    render: (note) => (
      <span className="font-medium text-[#15140f] dark:text-gray-100">{note.area}</span>
    ),
  },
  {
    key: 'note',
    header: '记录',
    render: (note) => (
      <span className="text-[12px] leading-6 text-[#53554d] dark:text-gray-300">{note.note}</span>
    ),
  },
]

export default function OperationTasksDesk() {
  return (
    <AdminPage
      title="自动运营任务台"
      description="查看账号异常、分派巡检、登记现场操作，核对心跳与成功回执。"
    >
      <div className="grid gap-5">
        <IncidentBoard />
        {OPERATION_TASK_RECORDINGS.map((recording) => {
          const rows = recording.actions.map((action) => ({
            ...action,
            executor: recording.executor,
            task: recording.task,
            period: recording.period,
          }))
          return (
            <Section
              key={recording.id}
              title={`${recording.executor} · ${recording.task}`}
              description={`${recording.target} · ${recording.period}`}
              actions={(
                <span className="text-[12px] tabular-nums text-[#82847a] dark:text-gray-500">
                  汇报口径 {recording.reportedTotal} · {recording.actions.length} 类动作
                </span>
              )}
            >
              <div className="mb-4 space-y-1 text-[12px] leading-6 text-[#67695d] dark:text-gray-400">
                <p className="m-0">{recording.countNote}</p>
                <p className="m-0">{recording.gapNote}</p>
              </div>
              <DataTable
                columns={actionColumns}
                rows={rows}
                rowKey={(row) => row.id}
                tableClassName="w-full min-w-[46rem]"
                empty={<p className="m-0 py-6 text-center text-xs text-[#7b7d72] dark:text-gray-500">还没有操作记录。</p>}
              />
            </Section>
          )
        })}

        <Section
          title="交接复盘"
          description="由站长提供的 Grokbot 操作复盘，留在同一台账里供 T3 接手时对照。"
        >
          <DataTable
            columns={noteColumns}
            rows={OPERATION_TASK_HANDOVER_NOTES}
            rowKey={(note) => note.id}
            tableClassName="w-full min-w-[38rem]"
          />
        </Section>
      </div>
    </AdminPage>
  )
}
