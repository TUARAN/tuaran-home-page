'use client'

import Link from 'next/link'
import {
  IconBell,
  IconDeviceMobile,
  IconLayoutDashboard,
  IconLogout,
  IconMessageCircle,
  IconRss,
} from '@tabler/icons-react'

import { getOwnerAdminHref } from '../../../lib/admin/adminRoutes'
import { pick } from '../../../lib/site/i18n'
import { isAdminNavVisible, navLabel, SITE_ADMIN_NAV_LINK } from '../../../lib/site/siteNav'
import { useLocale } from '../components/LocaleProvider'
import { usePwaInstall } from '../components/PwaInstallGuide'
import { useSessionAccount } from '../components/SessionProvider'
import SiteSettingsControls from '../components/SiteSettingsControls'
import styles from './account.module.css'

export default function AccountHubSection() {
  const { locale } = useLocale()
  const account = useSessionAccount()
  const { loading, user, navOverrides } = account
  const { installed, openGuide } = usePwaInstall()
  const showAdminLink = isAdminNavVisible(account, navOverrides)
  const logoutHref = `/api/auth/logout?returnTo=${encodeURIComponent('/account')}`

  if (!loading && !user) return null

  return (
  <>
    <section className={styles.card} aria-label={pick(locale, '常用入口', 'Shortcuts')}>
      <h2 className={styles.cardTitle}>{pick(locale, '常用入口', 'Shortcuts')}</h2>
      <p className={styles.cardDesc}>
        {pick(locale, '消息、后台与其它站点入口集中在此。', 'Messages, owner console, and other site links.')}
      </p>
      <div className={styles.rowList}>
        <Link href="/messages" className={styles.bindLink}>
          <span className="inline-flex items-center gap-2">
            <IconBell size={17} stroke={1.65} aria-hidden="true" />
            {pick(locale, '消息', 'Messages')}
          </span>
          <span>→</span>
        </Link>
        <Link href="/community" className={styles.bindLink}>
          <span className="inline-flex items-center gap-2">
            <IconMessageCircle size={17} stroke={1.65} aria-hidden="true" />
            {pick(locale, '交流广场', 'Community')}
          </span>
          <span>→</span>
        </Link>
        <Link href="/resources/rss" className={styles.bindLink}>
          <span className="inline-flex items-center gap-2">
            <IconRss size={17} stroke={1.65} aria-hidden="true" />
            {pick(locale, 'RSS 阅读', 'RSS reader')}
          </span>
          <span>→</span>
        </Link>
        {showAdminLink ? (
          <a href={getOwnerAdminHref('/admin')} className={styles.bindLink}>
            <span className="inline-flex items-center gap-2">
              <IconLayoutDashboard size={17} stroke={1.65} aria-hidden="true" />
              {navLabel(SITE_ADMIN_NAV_LINK, locale)}
            </span>
            <span>→</span>
          </a>
        ) : null}
        {!installed ? (
          <button type="button" onClick={openGuide} className={styles.bindLink}>
            <span className="inline-flex items-center gap-2">
              <IconDeviceMobile size={17} stroke={1.65} aria-hidden="true" />
              {pick(locale, '添加到桌面', 'Add to Home Screen')}
            </span>
            <span>→</span>
          </button>
        ) : null}
      </div>
    </section>

    <section className={styles.card}>
      <h2 className={styles.cardTitle}>{pick(locale, '显示与阅读', 'Display & reading')}</h2>
      <p className={styles.cardDesc}>
        {pick(locale, '语言、主题与阅读样式；与桌面设置面板共用同一套偏好。', 'Language, theme, and reading preferences.')}
      </p>
      <div className="mt-3 rounded-xl border border-[var(--site-line)] bg-[var(--site-panel)] p-3.5">
        <SiteSettingsControls />
      </div>
    </section>

    <div className={styles.rowList}>
      <a href={logoutHref} className={`${styles.bindLink} ${styles.dangerLink}`}>
        <span className="inline-flex items-center gap-2">
          <IconLogout size={17} stroke={1.65} aria-hidden="true" />
          {pick(locale, '退出登录', 'Sign out')}
        </span>
        <span>→</span>
      </a>
    </div>
  </>
  )
}