import Link from 'next/link'
import { IconArrowUpRight, IconChartDots } from '@tabler/icons-react'

import { findShopItem } from '../../../lib/shop/shopCatalog'
import { TRANSIT_OVERVIEW_PATH } from '../../../lib/transit/transitSource'
import { T } from './LocaleProvider'
import styles from './HomeRechargeCard.module.css'
import WeChatContact from './WeChatContact'

export default function HomeRechargeCard({ site, mobile = false }) {
  const offer = findShopItem(site.id)
  if (offer?.status !== 'available' || !offer.href) return null

  const action = (
    <a
      className={`${mobile ? 'home-alliance-h5-cta' : styles.action} no-external-arrow`}
      href={offer.href}
      aria-label={mobile ? undefined : site.label}
      target="_blank"
      rel="sponsored noopener noreferrer"
      data-analytics-event="shop_item_click"
      data-analytics-surface="home_recharge"
      data-analytics-destination-id={site.id}
    >
      {mobile ? <T zh="查看套餐和价格" en="View plans" /> : <T zh="站长力荐、价格更优、服务更稳" en="Recommended by the site owner · Better prices · More reliable service" />}
      <IconArrowUpRight aria-hidden="true" size={17} stroke={1.8} />
    </a>
  )

  if (mobile) {
    return (
      <>
        <p className="home-alliance-h5-desc">
          <T zh="ChatGPT 等直充，全网价格最优、不烧心，" en="ChatGPT top-ups and more at the best prices online, hassle-free." />
        </p>
        <div className="home-alliance-h5-chip home-recharge-contact">
          <T zh="私聊领返现最高10%🧧" en="Message us for up to 10% cashback 🧧" />
          <WeChatContact />
        </div>
        <div className="home-alliance-h5-actions">
          <Link href={TRANSIT_OVERVIEW_PATH} className="home-alliance-h5-site">
            <T zh="中转总览" en="Overview" />
          </Link>
          {action}
        </div>
      </>
    )
  }

  return (
    <aside className={styles.promo} aria-labelledby="home-recharge-title">
      <div className={styles.card}>
        <div className={styles.heading}>
          <h2 id="home-recharge-title" className="font-serif">
            <T zh={site.label} en={site.labelEn} />
          </h2>
          <span className={styles.tag}><T zh="推广" en="Ad" /></span>
          <Link
            className={styles.overview}
            href={TRANSIT_OVERVIEW_PATH}
            aria-label="中转服务总览"
            title="中转服务总览"
          >
            <IconChartDots size={13} aria-hidden="true" />
            <T zh="中转总览" en="Overview" />
          </Link>
        </div>
        <div className={styles.copy}>
          <p><T zh="ChatGPT 等直充，全网价格最优、不烧心，私聊领返现最高10%🧧" en="ChatGPT top-ups and more at the best prices online, hassle-free. Message us for up to 10% cashback 🧧" />{' '}<WeChatContact className={styles.contact} /></p>
        </div>
        <svg className={styles.orbit} aria-hidden="true" viewBox="0 0 144 108" fill="none" stroke="currentColor">
          <circle cx="72" cy="54" r="49" strokeDasharray="1 5.41" strokeWidth="3" />
          <circle cx="72" cy="54" r="40" />
          <ellipse cx="72" cy="54" rx="74" ry="17" transform="rotate(-26 72 54)" />
          <circle cx="72" cy="54" r="31" fill="var(--sem-warn-bg)" />
          <path d="M77 32 56 57h14l-4 19 22-26H74z" fill="currentColor" strokeLinejoin="round" />
          <path d="M116 12q0 9 9 9-9 0-9 9 0-9-9-9 9 0 9-9Z" fill="currentColor" />
          <circle cx="17" cy="92" r="3" fill="currentColor" />
        </svg>
        {action}
      </div>
    </aside>
  )
}
