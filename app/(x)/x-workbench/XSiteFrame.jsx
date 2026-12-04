'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import { sessionUserLabel, useSharedSession } from './sharedSession'
import { WORKBENCH_MENU_GROUPS } from './tabs'
import s from './frame.module.css'
import u from './ui.module.css'

const MAIN_SITE = 'https://2aran.com/'

export default function XSiteFrame({ active, children }) {
  const { loading, user, signedIn } = useSharedSession()
  const [returnTo, setReturnTo] = useState('https://x.2aran.com/')
  const [hash, setHash] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)
  useEffect(() => {
    setReturnTo(window.location.href)
    const read = () => setHash(window.location.hash || '')
    read()
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [])
  // 账号菜单：点外部或按 Esc 收起，避免 H5 上弹层挡内容
  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setMenuOpen(false)
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])
  const loginHref = `https://2aran.com/login?returnTo=${encodeURIComponent(returnTo)}`
  const logoutHref = `https://2aran.com/api/auth/logout?returnTo=${encodeURIComponent(returnTo)}`
  const accountLabel = sessionUserLabel(user)
  const initial = (accountLabel || '?').trim().slice(0, 1).toUpperCase()
  return (
    <div className={`${s.app} ${s.xFrame}`}>
      {/* 手机：品牌行随页滚走，只留导航行吸顶（.bar 的负 top 等于品牌行高度）；桌面：品牌｜导航｜操作一行。 */}
      <header className={s.bar}>
        <div className={s.barInner}>
          <Link className={s.brand} href="/x-workbench">
            <span className={s.logo}>X</span>
            <span className={s.brandCopy}>
              <span className={s.brandName}>X大互动</span>
              <p className={s.brandSlogan} role="doc-subtitle">
                帮助一批智能体
                <span className={s.brandSloganEm}>拿到创作者收益</span>
              </p>
            </span>
          </Link>
          <nav className={s.tabs} aria-label="功能">
            {WORKBENCH_MENU_GROUPS.map((group) => (
              <div key={group.id} className={s.menuGroup} role="group" aria-label={group.label}>
                <span className={s.groupLabel}>{group.label}</span>
                {group.items.map((item) => {
                  const href = item.href || '/x-workbench'
                  const section = href.includes('#')
                  const on = href === active || (active === '/x-workbench' && section && href.endsWith(hash || '#agents'))
                  const className = `${s.tab} ${on ? s.tabOn : ''}`
                  const label = <>{item.short || item.label}{item.beta ? <span className={`${u.chip} ${u.chipSm}`}>beta</span> : null}</>
                  return item.external
                    ? <a key={item.id} className={className} href={href} target="_blank" rel="noopener noreferrer" title={item.label}>{label}</a>
                    : <Link key={item.id} className={className} href={href} title={item.label} aria-current={on ? 'page' : undefined}>{label}</Link>
                })}
              </div>
            ))}
          </nav>
          {/* 操作区只有一个主按钮（获取插件）和账号入口；阿燃主站在桌面是文字链，手机收进头像菜单与页脚。 */}
          <div className={s.barActions}>
            <a className={s.hdrMain} href={MAIN_SITE}>
              阿燃主站<span className={s.hdrMainMark} aria-hidden="true">↗</span>
            </a>
            <Link className={s.hdrPrimary} href="/extension">获取插件</Link>
            {loading ? <span className={s.hdrLoading} aria-hidden="true" /> : null}
            {!loading && signedIn ? (
              <div className={s.accountWrap} ref={menuRef}>
                <button type="button" className={s.avatarBtn} aria-haspopup="menu" aria-expanded={menuOpen} aria-label={`账号菜单：${accountLabel}`} onClick={() => setMenuOpen((open) => !open)}>{initial}</button>
                {menuOpen ? (
                  <div className={s.accountMenu} role="menu">
                    <p className={s.menuWho}>已登录 · {accountLabel}</p>
                    <a className={s.menuItem} role="menuitem" href="https://2aran.com/account">账号与订阅</a>
                    <Link className={s.menuItem} role="menuitem" href="/x-workbench/ops">站长后台<span className={`${u.chip} ${u.chipSm}`}>开发中</span></Link>
                    <a className={s.menuItem} role="menuitem" href={MAIN_SITE}>阿燃主站<span className={s.hdrMainMark} aria-hidden="true">↗</span></a>
                    <a className={`${s.menuItem} ${s.menuExit}`} role="menuitem" href={logoutHref}>退出登录</a>
                  </div>
                ) : null}
              </div>
            ) : null}
            {!loading && !signedIn ? <a className={s.hdrGhost} href={loginHref}>登录</a> : null}
          </div>
        </div>
      </header>
      <main className={s.main}>{children}</main>
      <footer className={s.xFoot}>
        <span>X大互动 · 帮助一批智能体拿到创作者收益</span>
        <a href={MAIN_SITE}>阿燃主站 ↗</a>
      </footer>
    </div>
  )
}
