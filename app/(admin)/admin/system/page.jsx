import AdminPageGate from '../../components/AdminPageGate'
import SystemOperations from './SystemOperations'

export const metadata = {
  title: '站点维护',
  description: '旧站点运维入口，内容已合并到站点维护。',
  robots: { index: false, follow: false },
}

export default function AdminSystemOperationsPage() {
  return (
    <AdminPageGate label="站点维护" returnTo="/admin/projects" description="工程交付、站点运行、任务观测和站长私密数据，仅站长本人可见。">
      <SystemOperations />
    </AdminPageGate>
  )
}
