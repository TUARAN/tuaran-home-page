'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTheme } from 'next-themes'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  IconAdjustmentsHorizontal,
  IconBell,
  IconCalendarCheck,
  IconCheck,
  IconChevronRight,
  IconDeviceDesktop,
  IconDeviceMobile,
  IconLanguage,
  IconLayoutDashboard,
  IconLogout,
  IconMessageCircle,
  IconRobot,
  IconRss,
  IconUser,
} from '@tabler/icons-react'

import SettingsButton from './SettingsButton'
import { bindDrawer } from '../../../lib/site/mobileDrawer.mjs'
import SiteSearch from './SiteSearch'
import SiteSettingsControls from './SiteSettingsControls'
import UserAvatar from './UserAvatar'
import WeChatContact from './WeChatContact'
import { useLocale } from './LocaleProvider'
import { usePwaInstall } from './PwaInstallGuide'
import { useSessionAccount } from './SessionProvider'
import { pick } from '../../../lib/site/i18n'
import { getOwnerAdminHref } from '../../../lib/admin/adminRoutes'
import {
  SITE_ADMIN_NAV_LINK,
  SITE_AUTHORITY_LINKS,
  SITE_AUTHORITY_SUMMARY,
  SITE_CHANNELS,
  SITE_CONTENT_SHORTCUTS,
  getActiveNavHref,
  getChannelNavSections,
  isAdminNavVisible,
  navDesc,
  navLabel,
  navSectionTitle,
} from '../../../lib/site/siteNav'
import { getTagToneClass } from '../../../lib/site/tagTone'
import { trackSiteEvent } from '../../../lib/site/siteAnalytics'

const NAV_GROUPS = [
  { key: 'content-product', channels: SITE_CHANNELS.filter((channel) => ['content', 'systems'].includes(channel.key)) },
  { key: 'browse', shortcuts: SITE_CONTENT_SHORTCUTS, channels: SITE_CHANNELS.filter((channel) => channel.key === 'tools') },
  { key: 'other', channels: SITE_CHANNELS.filter((channel) => !['content', 'systems', 'tools'].includes(channel.key)) },
]

const HEADER_RECOMMENDATIONS = [
  { href: '/books/llm-underlying-logic', label: '新书出版发售', labelEn: 'New book on sale', tone: 'book', kind: 'page' },
  { href: 'https://x.2aran.com/', label: '大互动智能体', labelEn: 'Big Interaction Agents', tone: 'green', kind: 'page' },
  { href: '/shop', label: '甄选小店', labelEn: 'Shop', tone: 'shop', kind: 'page', icon: 'shop' },
]

const RECOMMENDATION_ICONS = {
  shop: (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6.2 8h11.6l1.1 11.2a1 1 0 0 1-1 1.1H6.1a1 1 0 0 1-1-1.1L6.2 8Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M9 10.5V6.5a3 3 0 0 1 6 0v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ),
}

const MOBILE_PRIMARY_CHANNELS = SITE_CHANNELS.filter((channel) => ['systems', 'community', 'ranbi', 'about'].includes(channel.key))

function MobileDrawerChevron({ className = '' }) {
  return (
    <IconChevronRight
      size={16}
      stroke={1.75}
      className={['site-mobile-drawer-chevron shrink-0', className].filter(Boolean).join(' ')}
      aria-hidden="true"
    />
  )
}

function MobileDrawerBlock({ title, children, className = '', ariaLabel }) {
  return (
    <section
      className={['site-mobile-card site-mobile-drawer-block overflow-hidden rounded-2xl border', className].filter(Boolean).join(' ')}
      aria-label={ariaLabel}
    >
      {title ? (
        <p className="site-mobile-drawer-block-title border-b border-[var(--site-line)] px-3.5 py-2.5">
          {title}
        </p>
      ) : null}
      {children}
    </section>
  )
}

function RecommendationLink({ item, onNavigate, variant }) {
  const { locale } = useLocale()
  const toneClass = item.tone === 'book' ? 'site-header-pick-book' : item.tone === 'shop' ? 'site-header-pick-shop' : 'site-header-pick-green'
  const icon = item.icon ? RECOMMENDATION_ICONS[item.icon] : null
  const label = pick(locale, item.label, item.labelEn)
  if (variant === 'drawer') {
    return (
      <Link
        href={item.href}
        onClick={onNavigate}
        className={`site-mobile-drawer-row site-mobile-drawer-pick site-mobile-drawer-pick-${item.tone || 'green'}`}
        data-analytics-event="entry_click"
        data-analytics-surface="global_nav_recommendation"
        data-analytics-destination-kind={item.kind}
        data-analytics-destination-id={item.href}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          {icon ? <span className="site-mobile-drawer-pick-icon" aria-hidden="true">{icon}</span> : <span className="site-mobile-drawer-pick-dot" aria-hidden="true" />}
          <span className="truncate">{label}</span>
        </span>
        <MobileDrawerChevron />
      </Link>
    )
  }
  return <Link
    href={item.href}
    onClick={onNavigate}
    className={`site-header-pick ${icon ? 'site-header-pick-icon ' : ''}${toneClass}`}
    data-analytics-event="entry_click"
    data-analytics-surface="global_nav_recommendation"
    data-analytics-destination-kind={item.kind}
    data-analytics-destination-id={item.href}
  >
    {icon ? <span className="site-header-pick-badge" aria-hidden="true">{icon}</span> : null}
    <span>{label}</span>
  </Link>
}

function ContentShortcutLink({ item, isActive, onNavigate }) {
  const { locale } = useLocale()
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={isActive ? 'page' : undefined}
      className={`site-nav-trigger ${isActive ? 'site-nav-trigger-active' : ''}`}
      data-analytics-event="entry_click"
      data-analytics-surface="global_nav"
      data-analytics-destination-kind={item.key === 'resources' ? 'resource' : 'page'}
      data-analytics-destination-id={item.href}
    >
      {navLabel(item, locale)}
    </Link>
  )
}

function ChevronDown() {
  return (
    <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true" className="opacity-60">
      <path
        d="M3 4.5L6 7.5L9 4.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function MenuItem({ item, onNavigate, active = false }) {
  const { locale } = useLocale()
  const label = navLabel(item, locale)
  const desc = navDesc(item, locale)
  const base = `site-menu-item${active ? ' site-menu-item-active' : ''}`
  const destinationKind = item.href.startsWith('/articles')
    ? 'content'
    : item.href.startsWith('/resources')
      ? 'resource'
      : item.href.startsWith('/tools')
        ? 'tool'
        : 'page'
  const analyticsProps = {
    'data-analytics-event': 'entry_click',
    'data-analytics-surface': 'global_nav',
    'data-analytics-destination-kind': destinationKind,
    'data-analytics-destination-id': item.href.slice(0, 120),
  }
  const inner = (
    <>
      <span className="site-menu-dot mt-1 h-1.5 w-1.5 shrink-0 rounded-full transition-colors" />
      <span className="min-w-0 flex-1">
        <span className="site-menu-title flex items-center gap-1.5 text-[13.5px] font-medium leading-tight">
          {label}
          {item.tag ? (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-1.5 py-px font-mono text-[9px] uppercase tracking-[0.1em] ${getTagToneClass(item.tag)}`}
            >
              {String(item.tag).toLowerCase() === 'auto' ? <IconRobot size={10} stroke={1.8} aria-hidden="true" /> : null}
              {item.tag}
            </span>
          ) : null}
        </span>
        {desc ? (
          <span className="site-menu-desc mt-0.5 block text-[11.5px] leading-snug">
            {desc}
          </span>
        ) : null}
      </span>
    </>
  )

  if (item.external) {
    return (
      <a
        href={item.href}
        target="_blank"
        rel="noreferrer"
        className={`${base} no-external-arrow`}
        onClick={onNavigate}
        {...analyticsProps}
      >
        {inner}
      </a>
    )
  }
  return (
    <Link href={item.href} className={base} aria-current={active ? 'page' : undefined} onClick={onNavigate} {...analyticsProps}>
      {inner}
    </Link>
  )
}

const TIER_SECTION_STYLES = {
  '入口': {
    wrap: 'site-tier-section site-tier-column',
    title: 'site-tier-title site-tier-title-column',
  },
  '内容主题': {
    wrap: 'site-tier-section site-tier-column',
    title: 'site-tier-title site-tier-title-column',
  },
  '更多观察': {
    wrap: 'site-tier-section site-tier-archive',
    title: 'site-tier-title site-tier-title-archive',
  },
  '内容类型': {
    wrap: 'site-tier-section site-tier-research',
    title: 'site-tier-title site-tier-title-research',
  },
  '按体裁': {
    wrap: 'site-tier-section site-tier-research',
    title: 'site-tier-title site-tier-title-research',
  },
  '按时间': {
    wrap: 'site-tier-section site-tier-column',
    title: 'site-tier-title site-tier-title-column',
  },
  '按主题': {
    wrap: 'site-tier-section site-tier-archive',
    title: 'site-tier-title site-tier-title-archive',
  },
  '创作': {
    wrap: 'site-tier-section site-tier-column',
    title: 'site-tier-title site-tier-title-column',
  },
  '专栏': {
    wrap: 'site-tier-section site-tier-column',
    title: 'site-tier-title site-tier-title-column',
  },
  '调研': {
    wrap: 'site-tier-section site-tier-research',
    title: 'site-tier-title site-tier-title-research',
  },
  '分析': {
    wrap: 'site-tier-section site-tier-research',
    title: 'site-tier-title site-tier-title-research',
  },
  '资源': {
    wrap: 'site-tier-section site-tier-archive',
    title: 'site-tier-title site-tier-title-archive',
  },
  '互动专题': {
    wrap: 'site-tier-section site-tier-column',
    title: 'site-tier-title site-tier-title-column',
  },
}

function getTierStyle(title) {
  return TIER_SECTION_STYLES[title] || { wrap: 'site-tier-section', title: 'site-tier-title' }
}

function ChannelTrigger({ channel, isOpen, isActive, pathname, searchParams, onToggle, onClose, triggerRef, align = 'center', account, navOverrides }) {
  const { locale } = useLocale()
  const closeTimerRef = useRef(null)
  const sections = getChannelNavSections(channel, account, navOverrides)
  const activeHref = isActive ? getActiveNavHref(sections, pathname, searchParams) : null
  const landingItem = sections[0]?.items[0]
  const landingHref = landingItem?.href || channel.href
  const positionClass =
    align === 'right'
      ? 'right-0'
      : align === 'left'
      ? 'left-0'
      : 'left-1/2 -translate-x-1/2'

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    }
  }, [])

  function clearCloseTimer() {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }

  function handleMouseEnter() {
    clearCloseTimer()
    onToggle.open()
  }

  function handleMouseLeave() {
    clearCloseTimer()
    // Keep a small grace window so moving into the panel never flashes closed.
    closeTimerRef.current = setTimeout(() => onToggle.close(), 120)
  }

  function handleTriggerFocus() {
    clearCloseTimer()
    if (!isOpen) {
      trackSiteEvent('menu_open', {
        surface: 'global_nav',
        destination_id: channel.key,
      })
    }
    onToggle.open()
  }

  return (
    <div
      className="relative shrink-0"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <Link
        href={landingHref}
        ref={triggerRef}
        onClick={onClose}
        onFocus={handleTriggerFocus}
        aria-haspopup="true"
        aria-expanded={isOpen}
        aria-current={isActive ? 'page' : undefined}
        className={[
          'site-nav-trigger',
          isActive ? 'site-nav-trigger-active' : '',
        ].join(' ')}
        data-analytics-event="entry_click"
        data-analytics-surface="global_nav"
        data-analytics-destination-kind="page"
        data-analytics-destination-id={landingHref}
      >
        <span className="relative">
          {navLabel(channel, locale)}
          {channel.key === 'community' ? <span className="site-nav-vip-badge">VIP</span> : null}
          {channel.key === 'ranbi' ? (
            <span className="site-nav-checkin-badge" title={pick(locale, '每日签到', 'Daily check-in')}>
              <IconCalendarCheck size={11} stroke={2.2} aria-hidden="true" />
            </span>
          ) : null}
        </span>
        <ChevronDown />
      </Link>

      {isOpen ? (
        <div
          role="menu"
          className={`site-nav-dropdown absolute top-full w-[min(calc(100vw-1rem),440px)] pt-2 before:absolute before:-top-2 before:left-0 before:right-0 before:h-2 before:content-[''] ${positionClass}`}
        >
          <div className="site-dropdown-panel rounded-2xl border p-3">
            {sections.map((section) => {
              const tier = getTierStyle(section.title)
              return (
                <div
                  key={section.title}
                  className={`mb-2 rounded-xl px-2 pb-1.5 pt-2 last:mb-0 ${tier.wrap}`}
                >
                  <p className={`mb-1 px-2 font-mono text-[10px] uppercase tracking-[0.18em] ${tier.title}`}>
                    {navSectionTitle(section, locale)}
                  </p>
                  <div className="grid grid-cols-2 gap-1">
                    {section.items.map((item) => (
                      <MenuItem
                        key={item.href + item.label}
                        item={item}
                        active={
                          item.authorityHub
                            ? SITE_AUTHORITY_LINKS.some((link) => isAuthorityLinkActive(link, pathname))
                            : item.href === activeHref
                        }
                        onNavigate={onClose}
                      />
                    ))}
                  </div>
                </div>
              )
            })}
            {channel.key === 'content' ? (
              <div className="mt-1 border-t border-[#332d26] px-1 pt-2">
                <WeChatContact tone="panel" />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function isAuthorityLinkActive(item, pathname) {
  if (!pathname || !item?.href || item.href.includes('#')) return false
  const path = item.href.split('?')[0].replace(/\/+$/, '') || '/'
  const current = pathname.replace(/\/+$/, '') || '/'
  return current === path || current.startsWith(`${path}/`)
}

function AuthorityDrawerLinks({ pathname, onNavigate }) {
  const { locale } = useLocale()
  const hubHref = SITE_AUTHORITY_SUMMARY.href || SITE_AUTHORITY_LINKS[0]?.href || '/topics/ai-agents'
  const isActive = SITE_AUTHORITY_LINKS.some((item) => isAuthorityLinkActive(item, pathname))
  return (
    <MobileDrawerBlock title={navLabel(SITE_AUTHORITY_SUMMARY, locale)} ariaLabel={pick(locale, '主线专题', 'Core topics')}>
      <Link
        href={hubHref}
        onClick={onNavigate}
        aria-current={isActive ? 'page' : undefined}
        className={[
          'site-mobile-drawer-row site-mobile-drawer-feature site-mobile-authority-hub',
          isActive ? 'is-active' : '',
        ].join(' ')}
        data-analytics-event="entry_click"
        data-analytics-surface="global_nav"
        data-analytics-destination-kind="page"
        data-analytics-destination-id={hubHref}
      >
        <span className="min-w-0 flex-1">
          <span className="site-mobile-drawer-row-primary block leading-snug">
            {pick(locale, '浏览主线专题目录', 'Browse core topic hubs')}
          </span>
          <span className="site-mobile-drawer-muted mt-0.5 block text-[12px] leading-5">
            {navDesc(SITE_AUTHORITY_SUMMARY, locale)}
          </span>
        </span>
        <MobileDrawerChevron />
      </Link>
    </MobileDrawerBlock>
  )
}

function DirectChannelLink({ channel, isActive, onNavigate }) {
  const { locale } = useLocale()
  return (
    <Link
      href={channel.href}
      onClick={onNavigate}
      aria-current={isActive ? 'page' : undefined}
      className={`site-nav-trigger ${isActive ? 'site-nav-trigger-active' : ''}`}
      data-analytics-event="entry_click"
      data-analytics-surface="global_nav"
      data-analytics-destination-kind="page"
      data-analytics-destination-id={channel.href}
    >
      <span className="relative">
        {navLabel(channel, locale)}
      </span>
    </Link>
  )
}

function getAccountDisplayName(user) {
  const name = String(user?.name || '').trim()
  if (name) return name
  const login = String(user?.login || '').trim()
  if (login) return login
  const email = String(user?.email || '').trim()
  if (email) return email
  const id = String(user?.id || '').trim()
  if (id) return id
  return '已登录'
}

function getReturnPath(pathname) {
  return pathname || '/'
}

function AccountIdentity({ user, isOwner, loading, size = 'sm' }) {
  const { locale } = useLocale()
  const isLg = size === 'lg'
  return (
    <div className={`flex min-w-0 items-center ${isLg ? 'gap-3' : 'gap-2.5'}`}>
      <UserAvatar user={user} size={size} isOwner={isOwner} loading={loading} />
      <div className="flex min-w-0 flex-1 items-center">
        <p
          className={[
            'site-menu-title truncate font-semibold',
            isLg ? 'text-[15px]' : 'text-[13.5px]',
          ].join(' ')}
        >
          {loading ? pick(locale, '检查登录状态…', 'Checking sign-in…') : getAccountDisplayName(user)}
        </p>
      </div>
    </div>
  )
}

function NotificationBadge({ count }) {
  const n = Number(count) || 0
  if (n <= 0) return null
  return (
    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-none text-white shadow-sm">
      {n > 99 ? '99+' : n}
    </span>
  )
}

function formatNotificationTime(ts) {
  const n = Number(ts)
  if (!n) return ''
  try {
    return new Date(n).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })
  } catch {
    return ''
  }
}

function NotificationList({ notifications, onNavigate, onRead, emptyLabel }) {
  const items = Array.isArray(notifications?.items) ? notifications.items.filter((item) => !item.readAt).slice(0, 2) : []
  if (!items.length) {
    return <p className="site-notification-empty">{emptyLabel}</p>
  }

  return (
    <div className="space-y-1">
      {items.map((item) => {
        const unread = !item.readAt
        return (
          <Link
            key={item.id}
            href={item.href || '/messages'}
            onClick={() => {
              onRead?.(item.id)
              onNavigate?.()
            }}
            className={`site-notification-item ${unread ? 'site-notification-item-unread' : ''}`}
          >
            {unread ? <span className="site-notification-unread-dot" aria-label="未读" /> : null}
            <span className="min-w-0 flex-1">
              <span className="site-notification-title">
                {item.title || '新的站内通知'}
              </span>
              <span className="site-notification-body">
                {item.messageExcerpt || item.destinationLabel || '查看详情'}
              </span>
            </span>
            <span className="site-notification-time">{formatNotificationTime(item.createdAt)}</span>
          </Link>
        )
      })}
    </div>
  )
}

function AccountMenu({ account, isOpen, onAvatarToggle, onClose, pathname, accountRef }) {
  const { locale, setLocale } = useLocale()
  const { resolvedTheme, setTheme } = useTheme()
  const [languageOpen, setLanguageOpen] = useState(false)
  const returnTo = getReturnPath(pathname)
  const loginHref = `/login?returnTo=${encodeURIComponent(returnTo)}`
  const logoutHref = `/api/auth/logout?returnTo=${encodeURIComponent(returnTo)}`
  const { loading, user, isOwner, notifications } = account
  const unread = Number(notifications?.unread) || 0
  const showAdminLink = isAdminNavVisible(account, account?.navOverrides)

  useEffect(() => {
    if (!isOpen) setLanguageOpen(false)
  }, [isOpen])

  if (!loading && !user) {
    return (
      <Link
        href={loginHref}
        rel="nofollow"
        className="site-account-button"
      >
        <UserAvatar loading={false} />
        {pick(locale, '登录', 'Sign in')}
      </Link>
    )
  }

  return (
    <div className="relative flex items-center gap-1.5" ref={accountRef}>
      <Link
        href="/messages"
        onClick={onClose}
        aria-label={pick(locale, '查看消息', 'View messages')}
        className="site-account-notification-button no-underline"
      >
        <IconBell size={19} stroke={1.7} aria-hidden="true" />
        <NotificationBadge count={unread} />
      </Link>
      <button
        type="button"
        onClick={onAvatarToggle}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={pick(locale, '打开个人菜单', 'Open account menu')}
        className="site-account-avatar-button"
      >
        <UserAvatar user={user} isOwner={isOwner} loading={loading} size="md" />
      </button>

      {isOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="site-account-popover site-account-popover-panel absolute right-0 top-full z-[130] mt-2 w-[min(92vw,320px)] overflow-hidden rounded-[14px] border"
        >
          <div className="site-account-name px-4 py-3">
            {loading
              ? pick(locale, '检查登录状态…', 'Checking sign-in…')
              : getAccountDisplayName(user)}
          </div>
          <div className="site-account-section">
            <AccountPopoverLink href="/account" onClick={onClose} icon={IconUser}>
              {pick(locale, '个人资料', 'Profile')}
            </AccountPopoverLink>
            <AccountPopoverLink href="/community" onClick={onClose} icon={IconMessageCircle}>
              {pick(locale, '交流广场', 'Community')}
            </AccountPopoverLink>
            <AccountPopoverLink href="/messages" onClick={onClose} icon={IconBell}>
              {pick(locale, '消息', 'Messages')}
            </AccountPopoverLink>
          </div>
          <div className="site-account-section px-3 py-3">
            <div className="mb-1 flex items-center justify-between px-2">
              <p className="m-0 text-xs text-[var(--site-faint)]">
                {pick(locale, '最近互动', 'Recent activity')}
              </p>
              <NotificationBadge count={unread} />
            </div>
            <NotificationList
              notifications={notifications}
              onNavigate={onClose}
              onRead={(id) => { void account.markNotificationsRead({ id }) }}
              emptyLabel={pick(locale, '暂无新互动', 'No new activity.')}
            />
            <Link
              href="/messages"
              onClick={onClose}
              className="mt-1 flex items-center justify-between rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--site-faint)] transition-colors hover:bg-[color-mix(in_srgb,var(--site-line)_52%,transparent)] hover:text-[var(--site-ink)]"
            >
              <span>{pick(locale, '查看全部消息', 'View all messages')}</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>
          <div className="site-account-section">
            <button
              type="button"
              className="site-account-menu-item"
              onClick={() => setLanguageOpen((value) => !value)}
              aria-expanded={languageOpen}
              aria-controls="site-account-language-options"
            >
              <IconLanguage size={20} stroke={1.65} aria-hidden="true" />
              <span>{pick(locale, '语言', 'Language')}</span>
              <span className="ml-auto flex items-center gap-1.5 text-xs text-[var(--site-faint)]">
                {locale === 'en' ? 'English' : '中文'}
                <IconChevronRight
                  size={16}
                  stroke={1.7}
                  className={`transition-transform ${languageOpen ? 'rotate-90' : ''}`}
                  aria-hidden="true"
                />
              </span>
            </button>
            {languageOpen ? (
              <div id="site-account-language-options" className="mx-2 mb-1 grid grid-cols-2 gap-1 rounded-lg bg-[var(--site-panel)] p-1">
                {[
                  { id: 'zh', label: '中文' },
                  { id: 'en', label: 'English' },
                ].map((option) => {
                  const selected = locale === option.id
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => {
                        setLocale(option.id)
                        setLanguageOpen(false)
                      }}
                      aria-pressed={selected}
                      className={[
                        'flex items-center justify-between rounded-md px-2.5 py-2 text-left text-[12px] transition',
                        selected
                          ? 'bg-[var(--site-panel-strong)] font-semibold text-[var(--site-ink)] shadow-sm'
                          : 'text-[var(--site-muted)] hover:bg-[var(--site-panel-strong)] hover:text-[var(--site-ink)]',
                      ].join(' ')}
                    >
                      {option.label}
                      {selected ? <IconCheck size={14} stroke={2} aria-hidden="true" /> : null}
                    </button>
                  )
                })}
              </div>
            ) : null}
            <button
              type="button"
              className="site-account-menu-item"
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
            >
              <IconDeviceDesktop size={20} stroke={1.65} aria-hidden="true" />
              <span>{pick(locale, '主题', 'Theme')}</span>
              <span className="ml-auto flex items-center gap-1.5 text-xs text-[var(--site-faint)]">
                {resolvedTheme === 'dark' ? pick(locale, '深色', 'Dark') : pick(locale, '浅色', 'Light')}
                <IconChevronRight size={16} stroke={1.7} aria-hidden="true" />
              </span>
            </button>
          </div>
          <div className="site-account-section">
            {showAdminLink ? (
              <AccountPopoverLink
                href={getOwnerAdminHref('/admin')}
                onClick={onClose}
                icon={IconLayoutDashboard}
              >
                {navLabel(SITE_ADMIN_NAV_LINK, locale)}
              </AccountPopoverLink>
            ) : null}
            <a
              href={logoutHref}
              className="site-account-menu-item site-account-menu-item-danger"
            >
              <IconLogout size={20} stroke={1.65} aria-hidden="true" />
              <span>{pick(locale, '退出登录', 'Sign out')}</span>
            </a>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function AccountPopoverLink({ href, onClick, icon: Icon, children, indicator = false }) {
  const className = 'site-account-menu-item'
  const body = (
    <>
      <Icon size={20} stroke={1.65} aria-hidden="true" />
      <span>{children}</span>
      {indicator ? <span className="ml-auto h-2 w-2 rounded-full bg-rose-600" aria-label="有新内容" /> : null}
    </>
  )
  if (/^https?:\/\//.test(href)) {
    return (
      <a href={href} onClick={onClick} className={className}>
        {body}
      </a>
    )
  }
  return (
    <Link href={href} onClick={onClick} className={className}>
      {body}
    </Link>
  )
}

function MobileAccountPanel({ account, pathname, onNavigate, embedded = false }) {
  const { locale } = useLocale()
  const returnTo = getReturnPath(pathname)
  const loginHref = `/login?returnTo=${encodeURIComponent(returnTo)}`
  const logoutHref = `/api/auth/logout?returnTo=${encodeURIComponent(returnTo)}`
  const { loading, user, isOwner, notifications } = account
  const unread = Number(notifications?.unread) || 0
  const showAdminLink = isAdminNavVisible(account, account?.navOverrides)
  const shell = embedded
    ? ''
    : 'site-mobile-card mb-4 overflow-hidden rounded-2xl border'

  if (!loading && !user) {
    return (
      <div className={`${embedded ? '' : 'site-mobile-card mb-4 rounded-2xl border'} flex items-center justify-between gap-3 px-3.5 py-3`}>
        <div className="flex items-center gap-3">
          <UserAvatar loading={false} />
          <div>
            <p className="site-menu-title text-[13.5px] font-semibold">{pick(locale, '未登录', 'Not signed in')}</p>
            <p className="site-menu-desc mt-0.5 text-[11.5px]">{pick(locale, '登录后可评论 / 私域', 'Sign in to comment / private area')}</p>
          </div>
        </div>
        <Link
          href={loginHref}
          rel="nofollow"
          onClick={onNavigate}
          className="site-account-button shrink-0 px-3 py-1.5 text-[12px]"
        >
          {pick(locale, '登录', 'Sign in')}
        </Link>
      </div>
    )
  }

  const accountBlock = (
    <>
      <div className="site-mobile-drawer-account-head border-b border-[var(--site-line)] px-3.5 py-3">
        <div className="flex items-center justify-between gap-3">
          <AccountIdentity user={user} isOwner={isOwner} loading={loading} size="lg" />
          <NotificationBadge count={unread} />
        </div>
      </div>
      {!loading && user ? (
        <div>
          <div className="site-mobile-drawer-account-links border-b border-[var(--site-line)]">
            <Link href="/account" onClick={onNavigate} className="site-mobile-drawer-row">
              <span className="flex items-center gap-2.5">
                <IconUser size={18} stroke={1.65} aria-hidden="true" />
                <span>{pick(locale, '个人资料', 'Profile')}</span>
              </span>
              <MobileDrawerChevron />
            </Link>
            <Link href="/community" onClick={onNavigate} className="site-mobile-drawer-row">
              <span className="flex items-center gap-2.5">
                <IconMessageCircle size={18} stroke={1.65} aria-hidden="true" />
                <span>{pick(locale, '交流广场', 'Community')}</span>
              </span>
              <MobileDrawerChevron />
            </Link>
            <Link href="/messages" onClick={onNavigate} className="site-mobile-drawer-row">
              <span className="flex items-center gap-2.5">
                <IconBell size={18} stroke={1.65} aria-hidden="true" />
                <span>{pick(locale, '消息', 'Messages')}</span>
              </span>
              <MobileDrawerChevron />
            </Link>
          </div>
          <div className="border-b border-[var(--site-line)] px-2.5 py-2.5">
            <div className="mb-1.5 flex items-center justify-between px-1">
              <p className="site-mobile-drawer-block-title mb-0 normal-case tracking-[0.08em]">
                {pick(locale, '最近互动', 'Recent activity')}
              </p>
              <NotificationBadge count={unread} />
            </div>
            <NotificationList
              notifications={notifications}
              onNavigate={onNavigate}
              onRead={(id) => { void account.markNotificationsRead({ id }) }}
              emptyLabel={pick(locale, '暂无新互动', 'No new activity.')}
            />
            <Link
              href="/messages"
              onClick={onNavigate}
              className="mt-1 flex items-center justify-between rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--site-faint)] transition-colors hover:bg-[color-mix(in_srgb,var(--site-line)_52%,transparent)] hover:text-[var(--site-ink)]"
            >
              <span>{pick(locale, '查看全部消息', 'View all messages')}</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>
          <div className="site-mobile-drawer-account-links">
            {showAdminLink ? (
              <a
                href={getOwnerAdminHref('/admin')}
                onClick={onNavigate}
                className="site-mobile-drawer-row"
              >
                <span className="flex items-center gap-2.5">
                  <IconLayoutDashboard size={18} stroke={1.65} aria-hidden="true" />
                  <span>{navLabel(SITE_ADMIN_NAV_LINK, locale)}</span>
                </span>
                <MobileDrawerChevron />
              </a>
            ) : null}
            <a href={logoutHref} className="site-mobile-drawer-row site-mobile-drawer-row-muted">
              <span className="flex items-center gap-2.5">
                <IconLogout size={17} stroke={1.65} aria-hidden="true" />
                <span>{pick(locale, '退出登录', 'Sign out')}</span>
              </span>
            </a>
          </div>
        </div>
      ) : null}
    </>
  )

  if (embedded) {
    return accountBlock
  }

  return (
    <div className={shell}>
      {accountBlock}
    </div>
  )
}

function MobileDrawerDisplaySettings() {
  const { locale } = useLocale()
  return (
    <details
      className="site-mobile-drawer-settings border-t border-[var(--site-line)]"
      aria-label={pick(locale, '显示设置', 'Display settings')}
    >
      <summary className="site-mobile-drawer-row site-mobile-drawer-summary cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2.5">
          <IconAdjustmentsHorizontal size={18} stroke={1.7} aria-hidden="true" />
          <span>{pick(locale, '显示设置', 'Display settings')}</span>
        </span>
        <MobileDrawerChevron className="site-mobile-drawer-settings-chevron" />
      </summary>
      <div className="border-t border-[var(--site-line)] px-3.5 pb-3.5 pt-3">
        <SiteSettingsControls />
      </div>
    </details>
  )
}

function MobileDrawerRssRow({ account, onNavigate }) {
  const { locale } = useLocale()
  const hasRssUpdates = Number(account?.rssUpdates?.unread) > 0
  return (
    <Link href="/resources/rss" onClick={onNavigate} className="site-mobile-drawer-row border-t border-[var(--site-line)]">
      <span className="flex min-w-0 items-center gap-2.5">
        <IconRss size={18} stroke={1.65} aria-hidden="true" />
        <span>{pick(locale, 'RSS 阅读', 'RSS reader')}</span>
        {hasRssUpdates ? <span className="h-2 w-2 shrink-0 rounded-full bg-rose-600" aria-label="有新内容" /> : null}
      </span>
      <MobileDrawerChevron />
    </Link>
  )
}

export default function SiteHeader() {
  const { locale } = useLocale()
  const pathname = usePathname()
  const [searchString, setSearchString] = useState('')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [openChannel, setOpenChannel] = useState(null)
  const [accountOpen, setAccountOpen] = useState(false)
  const account = useSessionAccount()
  const { installed, openGuide: openInstallGuide } = usePwaInstall()
  const drawerRef = useRef(null)
  const openerRef = useRef(null)
  useEffect(() => {
    if (mobileMenuOpen && drawerRef.current) {
      return bindDrawer(drawerRef.current, openerRef.current, () => setMobileMenuOpen(false))
    }
  }, [mobileMenuOpen])
  const navWrapRef = useRef(null)
  const accountRef = useRef(null)
  const searchParams = useMemo(() => new URLSearchParams(searchString), [searchString])

  useEffect(() => {
    setMobileMenuOpen(false)
    setOpenChannel(null)
    setAccountOpen(false)
  }, [pathname])

  useEffect(() => {
    function syncSearch() {
      setSearchString(window.location.search || '')
    }

    syncSearch()
    const originalPushState = window.history.pushState
    const originalReplaceState = window.history.replaceState

    window.history.pushState = function pushState(...args) {
      const result = originalPushState.apply(this, args)
      queueMicrotask(syncSearch)
      return result
    }
    window.history.replaceState = function replaceState(...args) {
      const result = originalReplaceState.apply(this, args)
      queueMicrotask(syncSearch)
      return result
    }
    window.addEventListener('popstate', syncSearch)
    return () => {
      window.history.pushState = originalPushState
      window.history.replaceState = originalReplaceState
      window.removeEventListener('popstate', syncSearch)
    }
  }, [])

  useEffect(() => {
    if (!openChannel) return
    function onDocClick(e) {
      if (navWrapRef.current && !navWrapRef.current.contains(e.target)) setOpenChannel(null)
    }
    function onKey(e) {
      if (e.key === 'Escape') setOpenChannel(null)
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [openChannel])

  useEffect(() => {
    if (!accountOpen) return
    function onDocClick(e) {
      if (accountRef.current && !accountRef.current.contains(e.target)) setAccountOpen(false)
    }
    function onKey(e) {
      if (e.key === 'Escape') setAccountOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [accountOpen])

  if (pathname?.startsWith('/people/elon-musk')) return null

  const activeContentShortcut = SITE_CONTENT_SHORTCUTS.find((item) => item.match(pathname, searchParams))

  return (
    <>
      <header className="site-header fixed left-0 right-0 top-0 z-[120] w-full border-b backdrop-blur">
        <div className="mx-auto flex h-[var(--site-header-height)] w-full max-w-[1880px] items-center justify-between gap-2 px-3 py-1 sm:px-6 sm:gap-4 lg:px-10">
          <div className="site-brand-lockup relative min-w-0 shrink-0">
            <Link href="/" className="group flex min-w-0 items-center gap-2.5 no-underline hover:no-underline" aria-label={pick(locale, '返回首页：涂阿燃的网络日志', "Back to home: TUARAN's Weblog")}>
              <span className="site-brand-mark" aria-hidden="true">T</span>
              <span className="site-brand-h5-title min-w-0 truncate md:hidden">
                {pick(locale, '涂阿燃的网络日志', "TUARAN's Weblog")}
              </span>
              <div className="hidden min-w-0 flex-col leading-tight md:inline-flex">
                <span className="site-brand-text font-serif text-base font-semibold tracking-wide sm:text-lg">
                  TUARAN
                </span>
                <span className="site-brand-subtitle hidden w-full text-[11px] font-medium [text-align-last:justify] sm:block">
                  {pick(locale, '涂阿燃 · 网络日志', 'Weblog')}
                </span>
              </div>
            </Link>
          </div>

          <div className="hidden min-w-0 flex-1 md:block xl:hidden">
            <SiteSearch mobile />
          </div>

          <div className="hidden min-w-0 flex-1 items-center gap-2 xl:flex">
            <nav ref={navWrapRef} aria-label={pick(locale, '主导航', 'Main navigation')} className="site-header-nav flex shrink-0 items-center gap-2">
              {NAV_GROUPS.map((group) => (
                <div key={group.key} className="site-nav-cluster">
                  {group.shortcuts?.map((item) => (
                    <ContentShortcutLink
                      key={item.key}
                      item={item}
                      isActive={activeContentShortcut?.key === item.key}
                      onNavigate={() => setOpenChannel(null)}
                    />
                  ))}
                  {group.channels.map((channel) => {
                    const isActive = channel.match(pathname, searchParams) && !(channel.key === 'content' && activeContentShortcut)
                    if (channel.direct) {
                      return (
                        <DirectChannelLink
                          key={channel.key}
                          channel={channel}
                          isActive={isActive}
                          onNavigate={() => setOpenChannel(null)}
                        />
                      )
                    }
                    const isOpen = openChannel === channel.key
                    const align =
                      channel.key === 'content'
                        ? 'left'
                        : channel.key === 'community' || channel.key === 'about'
                        ? 'right'
                        : 'center'
                    return (
                      <ChannelTrigger
                        key={channel.key}
                        channel={channel}
                        isOpen={isOpen}
                        isActive={isActive}
                        pathname={pathname}
                        searchParams={searchParams}
                        onToggle={{
                          open: () => setOpenChannel(channel.key),
                          close: () => setOpenChannel((cur) => (cur === channel.key ? null : cur)),
                          toggle: () => setOpenChannel((cur) => (cur === channel.key ? null : channel.key)),
                        }}
                        onClose={() => setOpenChannel(null)}
                        align={align}
                        account={account}
                        navOverrides={account?.navOverrides}
                      />
                    )
                  })}
                </div>
              ))}
            </nav>
            <SiteSearch />
            <div className="site-header-recommendations flex shrink-0 items-center gap-1 border-l border-[var(--site-line)] pl-2 2xl:gap-1.5 2xl:pl-3" aria-label={pick(locale, '推荐', 'Picks')}>
              <span className="mr-0.5 hidden text-[10px] font-semibold tracking-[0.12em] text-[var(--site-faint)] 2xl:inline">{pick(locale, '推荐', 'PICKS')}</span>
              {HEADER_RECOMMENDATIONS.map((item) => <RecommendationLink key={item.href} item={item} onNavigate={() => setOpenChannel(null)} />)}
            </div>
            {!account.loading && !account.user ? <SettingsButton /> : null}
          </div>

          <div className="hidden shrink-0 items-center gap-1 border-l border-[var(--site-line)] pl-2 md:flex xl:hidden" aria-label={pick(locale, '推荐', 'Picks')}>
            {HEADER_RECOMMENDATIONS.map((item) => <RecommendationLink key={item.href} item={item} />)}
          </div>

          <div className="site-header-trailing flex shrink-0 items-center gap-1">
            <div className="hidden md:contents">
              <AccountMenu
                account={account}
                isOpen={accountOpen}
                onAvatarToggle={() => {
                  setMobileMenuOpen(false)
                  setAccountOpen((cur) => !cur)
                }}
                onClose={() => setAccountOpen(false)}
                pathname={pathname}
                accountRef={accountRef}
              />
            </div>

            <button
              type="button"
              aria-label={mobileMenuOpen ? pick(locale, '关闭导航菜单', 'Close menu') : pick(locale, '打开导航菜单', 'Open menu')}
              ref={openerRef}
              aria-controls="site-nav-drawer"
              aria-expanded={mobileMenuOpen}
              onClick={() => {
                setMobileMenuOpen((prev) => {
                  const next = !prev
                  if (next) setAccountOpen(false)
                  return next
                })
              }}
              className="header-icon-link xl:hidden"
            >
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="h-[18px] w-[18px]">
                {mobileMenuOpen ? (
                  <path
                    d="M5 5l10 10M15 5L5 15"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : (
                  <path
                    d="M4 6h12M4 10h12M4 14h12"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </svg>
            </button>
          </div>
        </div>
      </header>

      {accountOpen ? (
        <button
          type="button"
          className="site-account-popover-scrim fixed inset-0 z-[110] hidden bg-black/30 md:block xl:hidden"
          aria-label={pick(locale, '关闭个人菜单', 'Close account menu')}
          onClick={() => setAccountOpen(false)}
        />
      ) : null}

      <div
        className={[
          'fixed inset-0 z-[115] bg-[color-mix(in_srgb,var(--site-accent-strong)_18%,transparent)] transition-opacity duration-200 xl:hidden',
          mobileMenuOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0',
        ].join(' ')}
        onClick={() => setMobileMenuOpen(false)}
        aria-hidden="true"
      />

      <div
        id="site-nav-drawer"
        ref={drawerRef}
        role="dialog"
        aria-label={pick(locale, '导航菜单', 'Navigation menu')}
        aria-hidden={!mobileMenuOpen}
        inert={!mobileMenuOpen}
        tabIndex={-1}
        className={[
          'site-mobile-drawer fixed right-0 top-[calc(var(--site-header-height)+env(safe-area-inset-top,0px))] z-[120] max-h-[calc(100dvh-var(--site-header-height)-var(--site-tabbar-height)-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] w-[min(88vw,340px)] overflow-y-auto border-l px-3.5 py-4 transition-transform duration-200 xl:hidden',
          mobileMenuOpen ? 'translate-x-0' : 'translate-x-full',
        ].join(' ')}
      >
        <div className="site-mobile-drawer-stack">
          <button type="button" className="sr-only focus:not-sr-only" onClick={() => setMobileMenuOpen(false)}>{pick(locale, '关闭菜单', 'Close menu')}</button>
          <MobileDrawerBlock ariaLabel={pick(locale, '搜索', 'Search')}>
            <div className="site-mobile-drawer-search-field px-2.5 py-2.5">
              <SiteSearch mobile />
            </div>
          </MobileDrawerBlock>
          <div className="hidden md:block">
            <MobileDrawerBlock ariaLabel={pick(locale, '账户', 'Account')}>
              {!account.loading && !account.user ? (
                <MobileAccountPanel
                  account={account}
                  pathname={pathname}
                  embedded
                  onNavigate={() => setMobileMenuOpen(false)}
                />
              ) : null}
              {!installed ? (
                <button
                  type="button"
                  className="site-mobile-drawer-row border-t border-[var(--site-line)]"
                  onClick={() => {
                    setMobileMenuOpen(false)
                    openInstallGuide()
                  }}
                >
                  <span className="flex items-center gap-2.5">
                    <IconDeviceMobile size={18} stroke={1.7} aria-hidden="true" />
                    <span>{pick(locale, '添加到桌面', 'Add to Home Screen')}</span>
                  </span>
                  <MobileDrawerChevron />
                </button>
              ) : null}
              <MobileDrawerDisplaySettings />
              <MobileDrawerRssRow account={account} onNavigate={() => setMobileMenuOpen(false)} />
            </MobileDrawerBlock>
          </div>
          <MobileDrawerBlock title={pick(locale, '推荐', 'Picks')} ariaLabel={pick(locale, '推荐', 'Picks')}>
            <div className="site-mobile-picks">
              {HEADER_RECOMMENDATIONS.map((item) => (
                <RecommendationLink
                  key={item.href}
                  item={item}
                  variant="drawer"
                  onNavigate={() => setMobileMenuOpen(false)}
                />
              ))}
            </div>
          </MobileDrawerBlock>
          <MobileDrawerBlock title={pick(locale, '频道', 'Channels')} ariaLabel={pick(locale, '频道入口', 'Channels')}>
            <nav aria-label={pick(locale, '频道入口', 'Channels')} className="site-mobile-quick-nav">
              {MOBILE_PRIMARY_CHANNELS.map((channel) => (
                <Link
                  key={channel.key}
                  href={channel.href}
                  onClick={() => setMobileMenuOpen(false)}
                  aria-current={channel.match(pathname, searchParams) ? 'page' : undefined}
                  className={`site-mobile-quick-link site-mobile-drawer-row ${channel.match(pathname, searchParams) ? 'is-active' : ''}`}
                  data-analytics-event="entry_click"
                  data-analytics-surface="global_nav"
                  data-analytics-destination-kind="page"
                  data-analytics-destination-id={channel.href}
                >
                  <span>{navLabel(channel, locale)}</span>
                  <MobileDrawerChevron />
                </Link>
              ))}
            </nav>
            <div className="site-mobile-shortcut-row border-t border-[var(--site-line)]">
              {SITE_CONTENT_SHORTCUTS.map((item) => (
                <Link
                  key={item.key}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  aria-current={item.match(pathname, searchParams) ? 'page' : undefined}
                  className={`site-mobile-shortcut-chip site-mobile-drawer-row ${item.match(pathname, searchParams) ? 'is-active' : ''}`}
                  data-analytics-event="entry_click"
                  data-analytics-surface="global_nav"
                  data-analytics-destination-kind={item.key === 'resources' ? 'resource' : 'page'}
                  data-analytics-destination-id={item.href}
                >
                  <span>{navLabel(item, locale)}</span>
                  <MobileDrawerChevron />
                </Link>
              ))}
            </div>
          </MobileDrawerBlock>
          <AuthorityDrawerLinks pathname={pathname} onNavigate={() => setMobileMenuOpen(false)} />
        </div>
      </div>
    </>
  )
}
