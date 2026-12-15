import AdminPageGate from '../../../components/AdminPageGate'
import FunnelConsole from './FunnelConsole'
export const metadata = { title: '转化漏斗', robots: { index: false, follow: false } }
export default function Page() { return <AdminPageGate label="转化漏斗" returnTo="/admin/business/funnel"><FunnelConsole /></AdminPageGate> }
