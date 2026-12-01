import LoginClient from './LoginClient'

export const dynamic = 'force-static'

export const metadata = {
  title: '登录/注册',
  description: '登录或注册 2aran.com 账号。',
  alternates: { canonical: '/login' },
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
}

export default function LoginPage() {
  return <LoginClient />
}
