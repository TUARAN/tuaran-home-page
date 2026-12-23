import AdminPageGate from '../../components/AdminPageGate'
import ProjectWorkspace from './ProjectWorkspace'

export const metadata = {
  title: '站点维护',
  description: '规划交付、现场运行与检查验证。',
  robots: { index: false, follow: false },
}

export default function AdminProjectWorkspacePage() {
  return (
    <AdminPageGate label="站点维护" returnTo="/admin/projects" description="工程交付、站点运行和检查记录，仅站长本人可见。">
      <ProjectWorkspace />
    </AdminPageGate>
  )
}
