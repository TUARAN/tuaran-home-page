import AdminPageGate from '../../components/AdminPageGate'
import OperationTasksDesk from './OperationTasksDesk'

export const metadata = {
  title: '自动运营任务台',
  description: '记录智能体现场运营动作、次数、结果与交接复盘。',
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
