import AdminPage from '../../components/ui/AdminPage'
import OperationRecordsBoard from './OperationRecordsBoard'

export default function OperationTasksDesk() {
  return (
    <AdminPage
      title="自动运营任务台"
      description="查看账号巡检与历史交接记录；只读展示，不再人工填表。"
    >
      <div className="grid gap-5">
        <OperationRecordsBoard />
      </div>
    </AdminPage>
  )
}
