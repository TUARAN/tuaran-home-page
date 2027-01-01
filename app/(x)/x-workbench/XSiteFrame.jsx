'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

import { IconBook2, IconPuzzle, IconRobot } from '@tabler/icons-react'

import AccountMenu, { MAIN_SITE } from './AccountMenu'
import XBrandMark from './XBrandMark'
import { WORKBENCH_MENU_GROUPS } from './tabs'
import { X_SITE_BRAND, X_SITE_TAGLINE, X_SITE_TAGLINE_PARTS } from '../../../lib/x/workbench/siteBrand.mjs'
import s from './frame.module.css'
import u from './ui.module.css'

const TAB_ICONS = {
  agents: IconRobot,
  theory: IconBook2,
}

export default function XSiteFrame({ active, children }) {
  const [returnTo, setReturnTo] = useState('https://x.2aran.com/')
  useEffect(() => {
    setReturnTo(window.location.href)
  }, [])
  return (
    <div className={`${s.app} ${s.xFrame}`}>
      {/* 手机：品牌行随页滚走，只留导航行吸顶（.bar 的负 top 等于品牌行高度）；桌面：品牌｜导航｜操作一行。 */}
      <header className={s.bar}>
        <div className={s.barInner}>
          <Link className={s.brand} href="/x-workbench">
            <XBrandMark className={s.logo} />
            <span className={s.brandCopy}>
              <span className={s.brandName}>{X_SITE_BRAND}</span>
              <p className={s.brandSlogan} role="doc-subtitle">
                {X_SITE_TAGLINE_PARTS[0]}
                <span className={s.brandSloganEm}>{X_SITE_TAGLINE_PARTS[1]}</span>
              </p>
            </span>
          </Link>
          <nav className={s.tabs} aria-label="功能">
            {WORKBENCH_MENU_GROUPS.map((group) => (
              <div key={group.id} className={s.menuGroup} role="group" aria-label={group.label}>
                <span className={s.groupLabel}>{group.label}</span>
                {group.items.map((item) => {
                  const href = item.href || '/x-workbench'
                  const roundtablePage = active === '/roundtable' || active === '/calendar'
                  const matches = (entry) => {
                    const entryHref = entry.href || '/x-workbench'
                    if (entryHref === active) return true
                    if (entry.id === 'agents') return active === '/x-workbench' || roundtablePage
                    return false
                  }
                  const on = matches(item)
                  const Icon = TAB_ICONS[item.id]
                  const className = `${s.tab} ${on ? s.tabOn : ''}`
                  const label = (
                    <>
                      {Icon ? <Icon size={15} stroke={1.9} aria-hidden="true" /> : null}
                      <span>{item.short || item.label}</span>
                      {item.beta ? <span className={`${u.chip} ${u.chipSm}`}>beta</span> : null}
                    </>
                  )
                  return item.external
                    ? <a key={item.id} className={className} href={href} target="_blank" rel="noopener noreferrer" title={item.label}>{label}</a>
                    : <Link key={item.id} className={className} href={href} title={item.label} aria-current={on ? 'page' : undefined}>{label}</Link>
                })}
              </div>
            ))}
          </nav>
          {/* 操作区只有一个主按钮（插件介绍）和账号入口；阿燃主站在桌面是文字链，手机收进头像菜单与页脚。 */}
          <div className={s.barActions}>
            <a className={s.hdrMain} href={MAIN_SITE}>
              阿燃主站<span className={s.hdrMainMark} aria-hidden="true">↗</span>
            </a>
            <Link className={s.hdrPrimary} href="/extension">
              <IconPuzzle size={15} stroke={2} aria-hidden="true" />
              插件介绍
            </Link>
            <AccountMenu returnTo={returnTo} />
          </div>
        </div>
      </header>
      <main className={s.main}>{children}</main>
      <footer className={s.xFoot}>
        <span>{X_SITE_BRAND} · {X_SITE_TAGLINE}</span>
        <a href={MAIN_SITE}>阿燃主站 ↗</a>
      </footer>
    </div>
  )
}
