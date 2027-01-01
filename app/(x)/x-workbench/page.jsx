import WorkbenchClient from './WorkbenchClient'

export const dynamic = 'force-static'

export const metadata = {
  icons: { icon: '/x-brand.svg' },
  metadataBase: new URL('https://x.2aran.com'),
  title: { absolute: '大互动智能体｜创作者的多平台互动插件' },
  description: '用 Chrome 插件在自己的账号上安排创作和互动，跟进读者、发现合作机会。查看站长的实测数据，联系站长加入。',
  alternates: { canonical: '/' },
  robots: { index: false, follow: false },
}

export default function XWorkbenchPage() {
  return <WorkbenchClient />
}
