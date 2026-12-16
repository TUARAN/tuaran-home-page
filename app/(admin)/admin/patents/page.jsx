import AdminPageGate from '../../components/AdminPageGate'
import PatentWorkspace from './PatentWorkspace'

export const metadata = {
  title: '专利管理',
  description: '站长个人专利、技术交底书与优质专利参考库。',
  robots: { index: false, follow: false },
}

export default function AdminPatentsPage() {
  return (
    <AdminPageGate
      label="专利管理"
      returnTo="/admin/patents"
      description="站长个人专利、技术交底书与优质专利参考库，仅站长本人可见。"
    >
      <PatentWorkspace />
    </AdminPageGate>
  )
}
