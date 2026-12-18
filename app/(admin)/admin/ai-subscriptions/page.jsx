import AdminPageGate from '../../components/AdminPageGate'
import Ledger from './Ledger'

export const metadata = { title: '大模型订阅', robots: { index: false, follow: false } }

export default function Page() {
  return (
    <AdminPageGate label="大模型订阅" returnTo="/admin/ai-subscriptions" description="订阅与余额仅站长可见。">
      <Ledger />
    </AdminPageGate>
  )
}
