import { redirect } from 'next/navigation'

export const metadata = {
  title: '个人空间',
  robots: { index: false, follow: false },
}

export default function AdminPrivateDataPage() {
  redirect('/admin/personal')
}