import AdminPageGate from '../../components/AdminPageGate'
import WorkspaceHub from '../../components/WorkspaceHub'
import { getWorkspaceHubProps } from '../../../../lib/admin/adminRoutes'

export const metadata = {
  title: '内容分发',
  description: '多平台发稿、搜索收录、短链与订阅。',
  robots: { index: false, follow: false },
}

export default function AdminDistributionPage() {
  return (
    <AdminPageGate label="内容分发" returnTo="/admin/distribution" description="建分发任务，并维护搜索、短链和订阅，仅站长本人可见。">
      <WorkspaceHub {...getWorkspaceHubProps('/admin/distribution')} />
    </AdminPageGate>
  )
}
