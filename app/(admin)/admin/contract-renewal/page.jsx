import AdminPageGate from '../../components/AdminPageGate'
import WorkBriefingHub from './WorkBriefingHub'

export const metadata = {
  title: '工作汇报',
  description: '工作汇报：材料目录。点开后在弹窗里阅读，也可以分享。分享时可以留密码，也可以不设。',
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
}

export default function AdminContractRenewalPage() {
  return (
    <AdminPageGate
      label="工作汇报"
      returnTo="/admin/contract-renewal"
      description="工作汇报仅站长本人可见。"
    >
      <WorkBriefingHub />
    </AdminPageGate>
  )
}
