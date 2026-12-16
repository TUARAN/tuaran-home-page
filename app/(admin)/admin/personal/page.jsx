import AdminPageGate from '../../components/AdminPageGate'
import PrivateDataWorkspace from '../private-data/PrivateDataWorkspace'

export const metadata = {
  title: '个人空间',
  description: '个人画像、工作汇报、私密分析与私有资产。',
  robots: { index: false, follow: false },
}

export default function AdminPersonalPage() {
  return (
    <AdminPageGate label="个人空间" returnTo="/admin/personal" description="个人画像、工作汇报、私密分析和私有资产，仅站长本人可见。">
      <PrivateDataWorkspace />
    </AdminPageGate>
  )
}
