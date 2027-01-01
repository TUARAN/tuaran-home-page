import WorkbenchClient from './WorkbenchClient'

export const dynamic = 'force-static'

export const metadata = {
  icons: { icon: '/x-brand.svg' },
  metadataBase: new URL('https://x.2aran.com'),
  title: { absolute: '大互动智能体｜创作者的多平台互动插件' },
  description: '把自己的判断写成账号策略，让大互动智能体在各个平台安排互动。看看站长怎样认识新朋友、跟进已有对话，和同行一起做事。',
  alternates: { canonical: '/' },
  robots: { index: false, follow: false },
}

export default function XWorkbenchPage() {
  return <WorkbenchClient />
}
