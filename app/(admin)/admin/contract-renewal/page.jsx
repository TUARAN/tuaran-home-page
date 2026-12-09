import AdminPageGate from '../../components/AdminPageGate'
import WorkBriefingHub from './WorkBriefingHub'

export const metadata = {
  title: '工作述职',
  description: '工作述职时间线：续签对稿、季度与年度、周报，以及本机个人述职和进度备忘。',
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
