import { IconArrowUpRight } from '@tabler/icons-react'

import { findShopItem } from '../../../lib/shop/shopCatalog'
import { T } from './LocaleProvider'
import styles from './HomeRechargeCard.module.css'
import WeChatContact from './WeChatContact'

export default function HomeRechargeCard({ site }) {
  const offer = findShopItem(site.id)
  if (offer?.status !== 'available' || !offer.href) return null

  return (
    <aside className={styles.promo} aria-labelledby="home-recharge-title">
      <div className={styles.card}>
        <div className={styles.heading}>
          <h2 id="home-recharge-title" className="font-serif">
            <T zh={site.label} en={site.labelEn} />
          </h2>
          <span className={styles.tag}><T zh="推广" en="Ad" /></span>
          <WeChatContact className={styles.contact} />
        </div>
        <div className={styles.copy}>
          <p><T zh="ChatGPT 等渠道直充，粉丝会员“折上折”，私聊领取返现红包🧧" en="Direct top-ups for ChatGPT and more. Extra discounts for fan members—message us to claim a cashback red packet 🧧" /></p>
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
        <a
        className={`${styles.action} no-external-arrow`}
        href={offer.href}
        target="_blank"
        rel="sponsored noopener noreferrer"
        data-analytics-event="shop_item_click"
        data-analytics-surface="home_recharge"
        data-analytics-destination-id={site.id}
      >
          <T zh="站长力荐、价格最优、服务最稳" en="Recommended by the site owner · Best prices · Most reliable service" />
          <IconArrowUpRight aria-hidden="true" size={17} stroke={1.8} />
        </a>
      </div>
    </aside>
  )
}
