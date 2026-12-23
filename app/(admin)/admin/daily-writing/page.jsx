import AdminPageGate from '../../components/AdminPageGate'
import DailyWritingDesk from './DailyWritingDesk'

export const metadata = {
  title: '每日生文',
  robots: { index: false, follow: false },
}

export default function DailyWritingPage() {
  return (
    <AdminPageGate label="每日生文" returnTo="/admin/daily-writing" description="每日生文管理仅站长本人可见。">
      <DailyWritingDesk />
    </AdminPageGate>
  )
}
