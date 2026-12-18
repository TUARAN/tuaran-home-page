'use client'

import Link from 'next/link'

import AccountMenu from '../AccountMenu'
import XBrandMark from '../XBrandMark'
import f from '../frame.module.css'
import s from '../ops.module.css'

// 站长后台自己的外框：不挂公开导航，左侧回 X大互动，中间是后台分区，右侧账号。
// 版式沿用公开顶栏的栅格，手机上标题行随页滚走、分区行吸顶，--stickTop 跟着生效。
export default function OpsFrame({ title, tabs = [], current, onTab, returnTo, children }) {
  return (
    <div className={`${f.app} ${f.xFrame}`}>
      <header className={f.bar}>
        <div className={f.barInner}>
          <div className={`${f.brand} ${s.opsBrand}`}>
            <Link className={s.opsBack} href="/x-workbench" aria-label="回到大互动">
              <XBrandMark className={`${f.logo} ${s.opsLogo}`} />
              <span className={s.opsBackText}>大互动</span>
            </Link>
            <span className={s.opsDivider} aria-hidden="true" />
            <span className={s.opsTitle}>{title}</span>
          </div>
          {tabs.length > 1 ? (
            <nav className={f.tabs} aria-label={`${title}分区`}>
              <div className={f.menuGroup} role="tablist">
                {tabs.map((tab) => {
                  const on = tab.id === current
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      className={`${f.tab} ${on ? f.tabOn : ''}`}
                      onClick={() => onTab(tab.id)}
                    >
                      {tab.label}
                    </button>
                  )
                })}
              </div>
            </nav>
          ) : <span className={s.opsNavGap} aria-hidden="true" />}
          <div className={f.barActions}>
            <span className={s.opsPlatformBadge}><span aria-hidden="true">X</span><span aria-hidden="true">掘</span> 共用插件</span>
            <AccountMenu returnTo={returnTo} inOps />
          </div>
        </div>
      </header>
      <main className={f.main}>{children}</main>
    </div>
  )
}
