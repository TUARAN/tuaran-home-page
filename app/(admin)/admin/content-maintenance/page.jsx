import AdminPageGate from '../../components/AdminPageGate'
import ContentMaintenanceConsole from './ContentMaintenanceConsole'

export const metadata = {
  title: '内容下架',
  description: '管理维护下架的内容，支持多选下架、立即恢复与定时上架。',
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
}

export default async function AdminContentMaintenancePage() {
  return (
    <AdminPageGate
      label="内容下架"
      returnTo="/admin/content-maintenance"
      description="后台管理控制台，仅站长本人可见，用来多选下架内容、立即恢复或设置定时上架。"
    >
      <ContentMaintenanceConsole />
    </AdminPageGate>
  )
}
