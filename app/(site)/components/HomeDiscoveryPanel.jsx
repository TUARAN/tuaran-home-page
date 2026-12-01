import Link from 'next/link'
import { IconMap2 } from '@tabler/icons-react'

import HomeSectionCouplet from './HomeSectionCouplet'
import { HomeSectionIconGlyph, HomeSectionIconLink } from './HomeSectionIconAction'
import { T } from './LocaleProvider'

function DiscoveryLink({ item, tone }) {
  const Icon = item.icon
  const className = 'home-explore-icon-link group no-external-arrow'
  const content = (
    <>
      <span className={`home-explore-icon home-explore-icon-${tone}`} aria-hidden="true">
        <Icon size={16} stroke={1.75} />
      </span>
      <span className="home-explore-icon-tip">
        <T zh={item.title} en={item.titleEn} />
      </span>
    </>
  )

  if (item.external) {
    return (
      <a
        href={item.href}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
        aria-label={item.title}
        data-analytics-event={item.analyticsId ? 'entry_click' : undefined}
        data-analytics-surface={item.analyticsId ? `home_${item.analyticsId}` : 'explore'}
        data-analytics-destination-kind="external"
        data-analytics-destination-id={item.analyticsId || item.id}
      >
        {content}
      </a>
    )
  }

  return (
    <Link
      href={item.href}
      className={className}
      aria-label={item.title}
      data-analytics-event="entry_click"
      data-analytics-surface="start_path"
      data-analytics-destination-kind="content"
      data-analytics-destination-id={item.id}
    >
      {content}
    </Link>
  )
}

export default function HomeDiscoveryPanel({ groups }) {
  return (
    <section id="start-here" className="home-section home-discovery-panel scroll-mt-24" aria-labelledby="home-discovery-title">
      <div className="home-section-heading compact home-heading-with-couplet">
        <div>
          <p className="home-kicker">Explore</p>
          <h2 id="home-discovery-title" className="home-section-title"><T zh="探索" en="Explore" /></h2>
        </div>
        <HomeSectionCouplet section="explore" />
        <HomeSectionIconLink href="/help#site-map" tone="explore" aria-label="查看全站导航" title="全站导航">
          <HomeSectionIconGlyph icon={IconMap2} />
        </HomeSectionIconLink>
      </div>
      <nav className="home-explore-groups" aria-label="站点内容与服务入口">
        {groups.map((group) => (
          <section className="home-explore-group" aria-labelledby={`home-explore-${group.id}`} key={group.id}>
            <h3 id={`home-explore-${group.id}`}><T zh={group.label} en={group.labelEn} /></h3>
            <div className="home-explore-icon-grid">
              {group.items.map((item) => <DiscoveryLink key={item.href} item={item} tone={group.tone} />)}
            </div>
          </section>
        ))}
      </nav>
    </section>
  )
}