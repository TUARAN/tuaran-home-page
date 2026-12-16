import AdminPageGate from '../../components/AdminPageGate'
import WorkspaceHub from '../../components/WorkspaceHub'
import { getWorkspaceHubProps } from '../../../../lib/admin/adminRoutes'

export const metadata = {
  title: '内容消费',
  description: '抓取外部内容，并在其他平台点赞、回复和使用智能体。',
  robots: { index: false, follow: false },
}

export default function AdminConsumptionPage() {
  return (
    <AdminPageGate label="内容消费" returnTo="/admin/consumption" description="抓取外部订阅，并在其他平台点赞、回复和使用智能体，仅站长本人可见。">
      <WorkspaceHub {...getWorkspaceHubProps('/admin/consumption')} />
    </AdminPageGate>
  )
}
