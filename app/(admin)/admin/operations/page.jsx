import AdminPageGate from '../../components/AdminPageGate'
import WorkspaceHub from '../../components/WorkspaceHub'
import { getWorkspaceHubProps } from '../../../../lib/admin/adminRoutes'
import { ACCESS_PLANNED } from '../access/AccessWorkspace'

export const metadata = {
  title: '内容运营',
  description: '用户权限、访问数据、内容治理与站内互动。',
  robots: { index: false, follow: false },
}

export default function AdminOperationsPage() {
  return (
    <AdminPageGate label="内容运营" returnTo="/admin/operations" description="账号、权益、数据和内容治理，仅站长本人可见。">
      <WorkspaceHub {...getWorkspaceHubProps('/admin/operations')} planned={ACCESS_PLANNED} />
    </AdminPageGate>
  )
}
