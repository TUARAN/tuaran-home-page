import AdminPageGate from '../../components/AdminPageGate'
import OperationTasksDesk from './OperationTasksDesk'

export const metadata = {
  title: '自动运营任务台',
  description: '按执行者查看现场操作、处理结果和历史交接。',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}

export default function OperationTasksPage() {
  return (
    <AdminPageGate
      label="自动运营任务台"
      returnTo="/admin/operation-tasks"
      description="运营任务台账仅站长本人可见。"
    >
      <OperationTasksDesk />
    </AdminPageGate>
  )
}
