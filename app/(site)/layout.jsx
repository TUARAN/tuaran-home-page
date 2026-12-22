import Script from 'next/script'

import LayoutChrome from './components/LayoutChrome'
import NavigationProgress from './components/NavigationProgress'
import { listContactSameAs } from '../../lib/site/contactChannels'
import { LocaleProvider } from './components/LocaleProvider'
import { SessionProvider } from './components/SessionProvider'
import { ThemeProvider } from './components/ThemeProvider'
import MermaidRenderer from './components/MermaidRenderer'
import SiteBehaviorAnalytics from './components/SiteBehaviorAnalytics'
import SiteStatusBanner from './components/SiteStatusBanner'
import JsonLd from './components/JsonLd'
import { buildSiteEntityGraph } from '../../lib/site/siteEntity'

const SITE_TITLE = '涂阿燃的网络日志'
const SITE_DESCRIPTION = 'AI Agent 落地、社会观察、技术情报与知识库。'

const structuredData = buildSiteEntityGraph({
  headline: SITE_TITLE,
  description: SITE_DESCRIPTION,
  sameAs: listContactSameAs(),
})

export default function SiteLayout({ children }) {
  return (
    <>
      <JsonLd id="tuaran-structured-data" data={structuredData} />
      <Script
        src="https://cloud.umami.is/script.js"
        data-website-id="8bb48b09-3e10-4ec1-9bbe-c55c87418fa9"
        data-auto-track="true"
        strategy="afterInteractive"
      />
      <ThemeProvider>
        <LocaleProvider>
          <SessionProvider pointsEndpoint="/api/points/me">
            <NavigationProgress />
            <SiteBehaviorAnalytics />
            <MermaidRenderer />
            <SiteStatusBanner />
            <LayoutChrome>{children}</LayoutChrome>
          </SessionProvider>
        </LocaleProvider>
      </ThemeProvider>
    </>
  )
}
