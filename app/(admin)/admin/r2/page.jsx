import AdminPageGate from '../../components/AdminPageGate'
import R2Console from './R2Console'

export const metadata = {
  title: '对象存储',
  description: '查看 R2 桶是否绑定，以及桶里的对象键。',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}

export default function AdminR2Page() {
  return (
    <AdminPageGate label="对象存储" returnTo="/admin/r2" description="R2 桶状态仅站长本人可见。">
      <R2Console />
    </AdminPageGate>
  )
}
