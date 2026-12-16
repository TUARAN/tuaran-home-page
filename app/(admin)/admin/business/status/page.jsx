import AdminPageGate from '../../../components/AdminPageGate'
import BusinessConsole from '../BusinessConsole'
export const metadata = { title: '业务现状', robots: { index: false, follow: false } }
export default function Page() { return <AdminPageGate label="业务现状" returnTo="/admin/business/status"><BusinessConsole /></AdminPageGate> }
