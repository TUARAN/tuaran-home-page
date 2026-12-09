import AdminPageGate from '../../components/AdminPageGate'
import WorkBriefingHub from './WorkBriefingHub'

export const metadata = {
  title: '工作汇报',
  description: '工作汇报：汇报材料、进度备忘、私密 PDF 和密码分享。材料点开后在弹窗里阅读。',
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
