import AdminPageGate from '../../components/AdminPageGate'
import BusinessConsole from './BusinessConsole'
export const metadata = { title: '经营中心', robots: { index: false, follow: false } }
export default function BusinessPage() {
  return <AdminPageGate label="经营中心" returnTo="/admin/business" description="业务、结算与交付，仅站长可见。"><BusinessConsole /></AdminPageGate>
}
