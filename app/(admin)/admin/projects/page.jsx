import AdminPageGate from '../../components/AdminPageGate'
import ProjectWorkspace from './ProjectWorkspace'

export const metadata = {
  title: '站点维护',
  description: '规划交付、现场运行、任务调度与私密数据。',
  robots: { index: false, follow: false },
}

export default function AdminProjectWorkspacePage() {
  return (
    <AdminPageGate label="站点维护" returnTo="/admin/projects" description="工程交付、站点运行、任务观测和站长私密数据，仅站长本人可见。">
      <ProjectWorkspace />
    </AdminPageGate>
  )
}
