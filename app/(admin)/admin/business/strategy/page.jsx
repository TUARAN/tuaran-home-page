import AdminPageGate from '../../../components/AdminPageGate'
import BusinessConsole from '../BusinessConsole'
export const metadata = { title: '经营研判', robots: { index: false, follow: false } }
export default function Page() { return <AdminPageGate label="经营研判" returnTo="/admin/business/strategy"><BusinessConsole view="strategy" /></AdminPageGate> }
