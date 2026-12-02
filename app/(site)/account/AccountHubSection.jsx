'use client'

import { IconLogout } from '@tabler/icons-react'

import { pick } from '../../../lib/site/i18n'
import { useLocale } from '../components/LocaleProvider'
import { useSessionAccount } from '../components/SessionProvider'
import styles from './account.module.css'

export default function AccountHubSection() {
  const { locale } = useLocale()
  const { loading, user } = useSessionAccount()
  const logoutHref = `/api/auth/logout?returnTo=${encodeURIComponent('/account')}`

  if (!loading && !user) return null

  return (
    <div className={styles.rowList}>
      <a href={logoutHref} className={`${styles.bindLink} ${styles.dangerLink}`}>
        <span className="inline-flex items-center gap-2">
          <IconLogout size={17} stroke={1.65} aria-hidden="true" />
          {pick(locale, '退出登录', 'Sign out')}
        </span>
        <span>→</span>
      </a>
    </div>
  )
}