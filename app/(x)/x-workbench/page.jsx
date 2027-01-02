import WorkbenchClient from './WorkbenchClient'
import { PROMO_COVER } from './promoFilms.mjs'

export const dynamic = 'force-static'

export const metadata = {
  icons: { icon: '/x-brand.svg' },
  metadataBase: new URL('https://x.2aran.com'),
  title: { absolute: '大互动智能体｜互动获客、推广自己与平台创作者收益' },
  description: '一位摄影师如何从评论区走到客户询价？看大互动智能体怎样按账号策略安排跨平台互动，学会用作品推广自己、跟进客户咨询，了解平台创作者收益的参与条件与结算方式。',
  alternates: { canonical: '/' },
  openGraph: { images: [PROMO_COVER] },
  twitter: { card: 'summary_large_image', images: [PROMO_COVER] },
  robots: { index: false, follow: false },
}

export default function XWorkbenchPage() {
  return <WorkbenchClient />
}
