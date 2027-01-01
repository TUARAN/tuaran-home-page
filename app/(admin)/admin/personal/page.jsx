import AdminPageGate from '../../components/AdminPageGate'
import PrivateDataWorkspace from '../private-data/PrivateDataWorkspace'
import { getAdminWorkspace } from '../../../../lib/admin/adminRoutes'

const personal = getAdminWorkspace('/admin/personal')

export const metadata = {
  title: personal.label,
  description: personal.desc,
  robots: { index: false, follow: false },
}

export default function AdminPersonalPage() {
  return (
    <AdminPageGate label={personal.label} returnTo={personal.href} description={personal.desc}>
      <PrivateDataWorkspace />
    </AdminPageGate>
  )
}
