import AdminPageGate from '../../components/AdminPageGate'
import ContentCenter from './ContentCenter'

export const metadata = {
  title: '内容生产',
  description: '稿件入库与自动研究。',
  robots: { index: false, follow: false },
}

export default function AdminContentCenterPage() {
  return (
    <AdminPageGate label="内容生产" returnTo="/admin/content" description="管理稿件和自动研究，仅站长本人可见。">
      <ContentCenter />
    </AdminPageGate>
  )
}
