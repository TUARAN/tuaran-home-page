import AdminPageGate from '../../components/AdminPageGate'
import WorkspaceHub from '../../components/WorkspaceHub'
import { getWorkspaceHubProps } from '../../../../lib/admin/adminRoutes'
import { ACCESS_PLANNED } from '../access/AccessWorkspace'

export const metadata = {
  title: '内容运营',
  description: '别人使用本站时的账号、权益、访问和经营转化。',
  robots: { index: false, follow: false },
}

export default function AdminOperationsPage() {
  return (
    <AdminPageGate label="内容运营" returnTo="/admin/operations" description="别人来读本站时的账号、权益、访问和经营转化，仅站长本人可见。">
      <WorkspaceHub {...getWorkspaceHubProps('/admin/operations')} planned={ACCESS_PLANNED} />
    </AdminPageGate>
  )
}
