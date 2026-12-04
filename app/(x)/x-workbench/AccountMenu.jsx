'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import { sessionUserLabel, useSharedSession } from './sharedSession'
import s from './frame.module.css'

export const MAIN_SITE = 'https://2aran.com/'

// 顶栏右侧的头像菜单。公开页和站长后台共用，菜单项只多一条「回 X大互动 / 进后台」的差别。
export default function AccountMenu({ returnTo, inOps = false }) {
  const { loading, user, signedIn, isOwner } = useSharedSession()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  // 点外部或按 Esc 收起，避免 H5 上弹层挡内容
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event) => {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false)
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (loading) return <span className={s.hdrLoading} aria-hidden="true" />
  if (!signedIn) return <a className={s.hdrGhost} href={`https://2aran.com/login?returnTo=${encodeURIComponent(returnTo)}`}>登录</a>

  const label = sessionUserLabel(user)
  const initial = (label || '?').trim().slice(0, 1).toUpperCase()
  const logoutHref = `https://2aran.com/api/auth/logout?returnTo=${encodeURIComponent(returnTo)}`
  return (
    <div className={s.accountWrap} ref={ref}>
      <button type="button" className={s.avatarBtn} aria-haspopup="menu" aria-expanded={open} aria-label={`账号菜单：${label}`} onClick={() => setOpen((value) => !value)}>{initial}</button>
      {open ? (
        <div className={s.accountMenu} role="menu">
          <p className={s.menuWho}>已登录 · {label}</p>
          <a className={s.menuItem} role="menuitem" href="https://2aran.com/account">账号与订阅</a>
          {inOps
            ? <Link className={s.menuItem} role="menuitem" href="/x-workbench">回到 X大互动</Link>
            : <Link className={s.menuItem} role="menuitem" href="/x-workbench/ops">{isOwner ? '站长后台' : '账号与插件'}</Link>}
          <a className={s.menuItem} role="menuitem" href={MAIN_SITE}>阿燃主站<span className={s.hdrMainMark} aria-hidden="true">↗</span></a>
          <a className={`${s.menuItem} ${s.menuExit}`} role="menuitem" href={logoutHref}>退出登录</a>
        </div>
      ) : null}
    </div>
  )
}
