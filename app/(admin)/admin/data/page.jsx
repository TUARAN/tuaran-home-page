import { redirect } from 'next/navigation'

export const metadata = {
  title: '内容运营',
  robots: { index: false, follow: false },
}

export default function AdminDataPage() {
  redirect('/admin/operations')
}
