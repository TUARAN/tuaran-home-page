import ResetPasswordClient from './ResetPasswordClient'

export const dynamic = 'force-static'

export const metadata = {
  title: '重置密码',
  description: '为 2aran.com 邮箱账号设置新密码。',
  alternates: { canonical: '/reset-password' },
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
}

export default function ResetPasswordPage() {
  return <ResetPasswordClient />
}