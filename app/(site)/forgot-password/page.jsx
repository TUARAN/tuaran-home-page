import ForgotPasswordClient from './ForgotPasswordClient'

export const dynamic = 'force-static'

export const metadata = {
  title: '忘记密码',
  description: '通过邮箱重置 2aran.com 账号密码。',
  alternates: { canonical: '/forgot-password' },
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
}

export default function ForgotPasswordPage() {
  return <ForgotPasswordClient />
}