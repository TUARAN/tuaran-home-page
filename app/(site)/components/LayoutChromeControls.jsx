'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

import BackToTopButton from './BackToTopButton'
import CommunityLoginPrompt from './CommunityLoginPrompt'
import PwaInstallGuide from './PwaInstallGuide'
import SiteFooter from './SiteFooter'
import SiteHeader from './SiteHeader'
import SiteMobileTabBar from './SiteMobileTabBar'
import { getRichPageByPath, getRichPagePresentation } from '../../../lib/site/engineeringWorks'
import { X_CHROME_FREE_PATHS } from '../../../lib/site/xSiteRoutes'

// X大互动页面自带 XSiteFrame 导航；短路径与改写目标都从 xSiteRoutes 派生，新增页面不必在这里再登记。
const HIDE_CHROME_PATHS = new Set([
  '/about', '/about/resume', '/about/resume/agent', '/about/resume/general', '/web-llm', '/web-llm/embed', '/archives/agent-world-cup',
  ...X_CHROME_FREE_PATHS,
])
const HIDE_HEADER_PATHS = new Set(['/spacex', '/tools/workbuddy-acp-bridge'])

function isOnchainBlogPath(pathname) {
  return pathname === '/onchain-blog' || pathname.startsWith('/onchain-blog/')
}

function useChromeVisibility() {
  const pathname = usePathname()
  const richPage = getRichPageByPath(pathname)
  const isInteractivePage = pathname === '/rich-pages' || (richPage && (richPage.primaryDirectory || 'interactive') === 'interactive')
  const isFeaturePage = getRichPagePresentation(richPage).id === 'feature'
  const hideChrome = HIDE_CHROME_PATHS.has(pathname) || (isFeaturePage && !isInteractivePage)
  const hideHeader = HIDE_HEADER_PATHS.has(pathname) || isOnchainBlogPath(pathname)
  const showHomeButton = (isFeaturePage && !isInteractivePage) || pathname === '/archives/agent-world-cup' || pathname === '/spacex'

  return { hideChrome, hideHeader, isInteractivePage, showHomeButton, pathname }
}

function RichPageHomeButton() {
  return (
    <Link
      href="/"
      aria-label="返回 2aran.com 首页"
      className="fixed right-4 top-4 z-[150] inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/55 text-[15px] font-black text-white shadow-[0_12px_40px_rgba(0,0,0,0.28)] backdrop-blur transition hover:border-white/30 hover:bg-black/75 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:right-6 md:top-6"
    >
      T
    </Link>
  )
}

export default function LayoutChromeControls() {
  const { hideChrome, hideHeader, showHomeButton } = useChromeVisibility()

  if (hideChrome) return showHomeButton ? <RichPageHomeButton /> : null

  return (
    <PwaInstallGuide>
      {hideHeader ? (showHomeButton ? <RichPageHomeButton /> : null) : <SiteHeader />}
      <CommunityLoginPrompt />
      <BackToTopButton />
      <SiteMobileTabBar />
    </PwaInstallGuide>
  )
}

export function LayoutChromeFooter() {
  const { hideChrome, isInteractivePage, pathname } = useChromeVisibility()

  if (hideChrome || isInteractivePage || pathname === '/') return null

  return <SiteFooter className="mt-12" />
}
