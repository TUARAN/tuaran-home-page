import AdminPageGate from '../../../components/AdminPageGate'
import PayrollTrend from './PayrollTrend'

export const metadata = {
  title: '薪资走势',
  description: '站长本人的工资单走势。数字从私有存储读取。',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}

export default function PayrollTrendPage() {
  return (
    <AdminPageGate
      label="薪资走势"
      returnTo="/admin/contract-renewal/payroll"
      description="薪资走势仅站长本人可见。"
    >
      <PayrollTrend />
    </AdminPageGate>
  )
}
