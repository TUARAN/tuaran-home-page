import AdminPageGate from '../../components/AdminPageGate'
import WorkBriefingHub from './WorkBriefingHub'

export const metadata = {
  title: '工作述职',
  description: '工作述职材料库：按科创、流程、党团、人力和述职材料检索，点开后在弹窗里阅读。',
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
}

export default function AdminContractRenewalPage() {
  return (
    <AdminPageGate
      label="工作述职"
      returnTo="/admin/contract-renewal"
      description="工作述职材料仅站长本人可见。"
    >
      <WorkBriefingHub />
    </AdminPageGate>
  )
}
