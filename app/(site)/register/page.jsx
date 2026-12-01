import { redirect } from 'next/navigation'

export const dynamic = 'force-static'

export const metadata = {
  title: '登录',
  description: '使用邮箱登录或注册 2aran.com 账号。',
  alternates: { canonical: '/login' },
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
}

export default async function RegisterPage({ searchParams }) {
  const params = await searchParams
  const qs = new URLSearchParams()
  const returnTo = params?.returnTo
  if (typeof returnTo === 'string' && returnTo.trim()) {
    qs.set('returnTo', returnTo.trim())
  }
  redirect(qs.size > 0 ? `/login?${qs.toString()}` : '/login')
}