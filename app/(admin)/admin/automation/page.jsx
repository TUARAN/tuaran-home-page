import AdminPageGate from '../../components/AdminPageGate'
import AutomationWorkspace from './AutomationWorkspace'

export const metadata = {
  title: '自动化中心',
  description: '采集、创作、分发、运营与运行监控。',
  robots: { index: false, follow: false },
}

export default function AdminAutomationPage() {
  return (
    <AdminPageGate label="自动化中心" returnTo="/admin/automation" description="自动化任务与运行记录，仅站长本人可见。">
      <AutomationWorkspace />
    </AdminPageGate>
  )
}
