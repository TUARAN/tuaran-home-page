import AdminPageGate from '../../components/AdminPageGate'
import WorkspaceHub from '../../components/WorkspaceHub'
import { getWorkspaceHubProps } from '../../../../lib/admin/adminRoutes'

export const metadata = {
  title: '站点手册',
  description: '写作、分支、设计和站点规则的阅读入口。',
  robots: { index: false, follow: false },
}

export default function AdminBooksPage() {
  return (
    <AdminPageGate label="站点手册" returnTo="/admin/books" description="后台书籍式手册只在这里阅读，仅站长本人可见。">
      <WorkspaceHub {...getWorkspaceHubProps('/admin/books')} />
    </AdminPageGate>
  )
}
