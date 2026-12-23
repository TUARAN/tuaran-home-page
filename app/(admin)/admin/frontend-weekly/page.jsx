import AdminPageGate from '../../components/AdminPageGate'
import FrontendWeeklyDesk from './FrontendWeeklyDesk'

export const metadata = {
  title: '前端周刊',
  robots: { index: false, follow: false },
}

export default function FrontendWeeklyPage() {
  return (
    <AdminPageGate label="前端周刊" returnTo="/admin/frontend-weekly" description="前端周刊管理仅站长本人可见。">
      <FrontendWeeklyDesk />
    </AdminPageGate>
  )
}
