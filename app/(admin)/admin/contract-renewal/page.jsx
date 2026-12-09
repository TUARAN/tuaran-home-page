import AdminPageGate from '../../components/AdminPageGate'
import WorkBriefingHub from './WorkBriefingHub'

export const metadata = {
  title: '工作述职',
  description: '工作述职材料库：按时间检索续签对稿、季度与年度、周报和进度备忘，并在页内阅读。',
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
