'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'

import { displayNameForUserId } from '../../../lib/auth/userDisplayName.js'
import {
  readerAccountSearchHref,
  readerAccountUserId,
  readerUnlockAdminHref,
} from '../../../lib/admin/readerAccountAdmin.mjs'
import { normalizeReturnTo } from '../../../lib/site/returnTo.js'

const AUDIENCE_LABELS = { user: '登录用户', guest: '稳定游客', anonymous: '匿名访客' }

async function safeJson(res) {
  try {
    return await res.json()
  } catch {
    return null
  }
}

function number(value, digits = 0) {
  if (value == null || !Number.isFinite(Number(value))) return '—'
  const n = Number(value) || 0
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: digits }).format(n)
}

function formatDateTime(value, withDate = true) {
  if (!Number(value)) return '—'
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    ...(withDate
      ? { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }
      : { hour: '2-digit', minute: '2-digit' }),
  }).format(new Date(Number(value)))
}

function withReturnTo(href, returnTo) {
  const base = String(href || '').trim()
  const dest = normalizeReturnTo(returnTo, '')
  if (!base || !dest) return base
  const join = base.includes('?') ? '&' : '?'
  return `${base}${join}returnTo=${encodeURIComponent(dest)}`
}

function readerIdentityLinkCls(variant) {
  return variant === 'dashboard'
    ? 'font-mono text-[#59736a] hover:text-[#15140f] hover:underline dark:text-emerald-400 dark:hover:text-emerald-300'
    : 'font-mono text-[#59736a] hover:text-[#171611] hover:underline dark:text-emerald-400 dark:hover:text-emerald-300'
}

function ReaderIdentityLabel({ visitor, variant, returnTo }) {
  const accountUserId = readerAccountUserId({ key: visitor.key, type: visitor.type })
  const searchHref = readerAccountSearchHref(visitor, returnTo)
  const display = accountUserId ? displayNameForUserId(accountUserId) : null
  const titleCls =
    variant === 'dashboard'
      ? 'block truncate text-[12px] font-medium text-[#3f4039] dark:text-gray-200'
      : 'block truncate text-xs font-medium text-[#171611] dark:text-gray-100'

  if (!display || !searchHref) {
    return <span className={titleCls}>{visitor.name}</span>
  }

  const primaryLabel =
    visitor.accountName || (visitor.type === 'user' && visitor.name ? visitor.name : `${display.emoji} ${display.name}`)

  return (
    <span className={`${titleCls} flex min-w-0 items-center gap-1.5`}>
      <span className="min-w-0 truncate">{primaryLabel}</span>
      <Link
        href={searchHref}
        onClick={(event) => event.stopPropagation()}
        className={`shrink-0 text-[11px] ${readerIdentityLinkCls(variant)}`}
        title="在账号与身份里搜索"
      >
        {display.short}
      </Link>
    </span>
  )
}

function filterUnlocksForWindow(unlocks, detail, days) {
  const rows = Array.isArray(unlocks) ? unlocks : []
  if (days !== 1 || !detail?.window?.periodStart) return rows
  const start = Number(detail.window.periodStart) || 0
  return rows.filter((row) => Number(row.unlockedAt) >= start)
}

function ReaderExpandDetail({ detail, detailLoading, detailError, days, returnTo }) {
  if (detailLoading) {
    return <p className="text-[11px] text-[#9a9b92] dark:text-gray-500">正在加载阅读明细…</p>
  }
  if (detailError) {
    return <p className="text-[11px] text-rose-600 dark:text-rose-400">读取失败：{detailError}</p>
  }
  if (!detail?.reader) {
    return <p className="text-[11px] text-[#9a9b92] dark:text-gray-500">该周期没有读到内容。</p>
  }

  const reader = detail.reader
  const periodUnlocks = filterUnlocksForWindow(detail.unlocks, detail, days)
  const adminUnlockHref = withReturnTo(
    reader.unlockAdminHref || readerUnlockAdminHref(reader.accountUserId),
    returnTo,
  )

  return (
    <div className="pb-1 pt-1">
      <p className="text-[11px] text-[#77796f] dark:text-gray-500">
        该周期 {number(reader.pv)} PV · {reader.contentCount} 篇 · 首次 {formatDateTime(reader.firstSeen)} · 最近{' '}
        {formatDateTime(reader.lastSeen)}
      </p>

      <div className="mt-3">
        <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#8f9187] dark:text-gray-600">浏览内容</p>
        {detail.content?.length ? (
          <ul className="mt-1.5 space-y-1.5">
            {detail.content.map((item) => (
              <li key={item.key} className="flex items-center justify-between gap-3 text-[11px]">
                <span className="min-w-0 truncate">
                  {item.href ? (
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#59736a] hover:underline dark:text-emerald-400"
                    >
                      {item.title}
                    </a>
                  ) : (
                    <span className="text-[#171611] dark:text-gray-100">{item.title}</span>
                  )}
                </span>
                <span className="shrink-0 text-[#9a9b92] dark:text-gray-500">
                  {item.pv} PV · {formatDateTime(item.lastSeen)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 text-[11px] text-[#9a9b92] dark:text-gray-500">该周期没有内容明细。</p>
        )}
      </div>

      <div className="mt-3">
        <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#8f9187] dark:text-gray-600">解锁内容</p>
        {reader.accountUserId ? (
          <>
            <p className="mt-1.5 text-[11px] text-[#77796f] dark:text-gray-500">
              累计解锁{' '}
              <strong className="font-semibold text-[#171611] dark:text-gray-100">{number(reader.unlockCount)}</strong> 项
              {days === 1 && periodUnlocks.length ? (
                <span>
                  {' '}
                  · 今日 <strong className="font-semibold text-[#171611] dark:text-gray-100">{periodUnlocks.length}</strong>{' '}
                  项
                </span>
              ) : null}
            </p>
            {periodUnlocks.length ? (
              <ul className="mt-1.5 space-y-1.5">
                {periodUnlocks.map((item) => (
                  <li key={`${item.resourceKey}:${item.unlockedAt}`} className="flex items-center justify-between gap-3 text-[11px]">
                    <span className="min-w-0 truncate">
                      {item.href ? (
                        <a
                          href={item.href}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#59736a] hover:underline dark:text-emerald-400"
                        >
                          {item.title}
                        </a>
                      ) : (
                        <span className="text-[#171611] dark:text-gray-100">{item.title}</span>
                      )}
                    </span>
                    <span className="shrink-0 text-[#9a9b92] dark:text-gray-500">{formatDateTime(item.unlockedAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-[11px] text-[#9a9b92] dark:text-gray-500">
                {days === 1 ? '今日还没有解锁记录。' : '该周期内没有解锁记录。'}
              </p>
            )}
            {adminUnlockHref ? (
              <p className="mt-2 text-[11px]">
                <Link href={adminUnlockHref} className="text-[#59736a] hover:underline dark:text-emerald-400">
                  {reader.accountUserId.startsWith('guest:') ? '游客管理完整台账' : '燃币流水完整记录'} →
                </Link>
              </p>
            ) : null}
          </>
        ) : (
          <p className="mt-1.5 text-[11px] text-[#9a9b92] dark:text-gray-500">匿名访客仅有 visitor 指纹，暂无账号级解锁记录可对照。</p>
        )}
      </div>
    </div>
  )
}

function RankBadge({ index, variant }) {
  const top = index < 3
  const cls =
    variant === 'dashboard'
      ? `flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] ${
          top
            ? 'bg-[#25231d] text-white dark:bg-gray-100 dark:text-gray-950'
            : 'bg-[#efeee8] text-[#7d7f74] dark:bg-[#1c2531] dark:text-gray-500'
        }`
      : `flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] ${
          top
            ? 'bg-[#25231d] text-white dark:bg-gray-100 dark:text-gray-950'
            : 'bg-[#efeee8] text-[#7d7f74] dark:bg-[#1c2531] dark:text-gray-500'
        }`
  return (
    <span className={cls} aria-hidden="true">
      {index + 1}
    </span>
  )
}

export function ActiveReadersList({
  visitors = [],
  days = 7,
  variant = 'weekly',
  loading = false,
  emptyTitle = '暂无读者',
  returnTo = '',
  listClassName = '',
}) {
  const [openKey, setOpenKey] = useState(null)
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')

  useEffect(() => {
    setOpenKey(null)
    setDetail(null)
    setDetailError('')
  }, [days])

  const toggleReader = useCallback(
    async (visitor) => {
      if (openKey === visitor.key) {
        setOpenKey(null)
        setDetail(null)
        setDetailError('')
        return
      }
      setOpenKey(visitor.key)
      setDetail(null)
      setDetailError('')
      setDetailLoading(true)
      try {
        const res = await fetch(
          `/api/admin/content-weekly/reader?days=${encodeURIComponent(days)}&key=${encodeURIComponent(visitor.key)}`,
          { cache: 'no-store', credentials: 'same-origin' },
        )
        const json = await safeJson(res)
        if (!res.ok) throw new Error(json?.detail || json?.error || `HTTP_${res.status}`)
        setDetail(json)
      } catch (e) {
        setDetailError(e?.message || 'READER_DETAIL_FAILED')
      } finally {
        setDetailLoading(false)
      }
    },
    [days, openKey],
  )

  if (loading && !visitors.length) {
    return (
      <p className="px-4 py-6 text-center text-[11.5px] text-[#929487] dark:text-gray-500 md:px-5">
        加载中…
      </p>
    )
  }
  if (!visitors.length) {
    const emptyCls =
      variant === 'dashboard'
        ? 'px-4 py-6 text-center text-[11.5px] text-[#929487] dark:text-gray-500 md:px-5'
        : 'py-4 text-center text-[11px] text-[#9a9b92] dark:text-gray-500'
    return <p className={emptyCls}>{emptyTitle}</p>
  }

  const divideCls =
    variant === 'dashboard'
      ? 'divide-y divide-[#eceee6] dark:divide-[#1b2430]'
      : 'divide-y divide-[#ecece5] dark:divide-[#202a37]'
  const itemPad = variant === 'dashboard' ? 'px-4 md:px-5' : ''

  return (
    <ol className={[divideCls, listClassName].filter(Boolean).join(' ')}>
      {visitors.map((visitor, index) => {
        const expanded = openKey === visitor.key
        const metaLine = `${AUDIENCE_LABELS[visitor.type] || visitor.type} · ${visitor.contentCount} 篇${
          visitor.todayUnlockCount != null && days === 1 ? ` · 解锁 ${visitor.todayUnlockCount} 篇` : ''
        } · ${formatDateTime(visitor.lastSeen, variant === 'weekly')}`

        const rowCls =
          variant === 'dashboard'
            ? 'flex w-full cursor-pointer items-center gap-3 py-2.5 text-left transition-colors hover:bg-[#f7f7f2] dark:hover:bg-[#151d28]'
            : 'flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg py-2.5 text-left transition-colors hover:bg-[#f4f4ee] dark:hover:bg-[#182230]'

        return (
          <li key={visitor.key || `${visitor.name}-${index}`} className={itemPad}>
            <div
              role="button"
              tabIndex={0}
              onClick={() => toggleReader(visitor)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  toggleReader(visitor)
                }
              }}
              aria-expanded={expanded}
              className={rowCls}
            >
              <RankBadge index={index} variant={variant} />
              <span className="min-w-0 flex-1">
                <ReaderIdentityLabel visitor={visitor} variant={variant} returnTo={returnTo} />
                <span
                  className={
                    variant === 'dashboard'
                      ? 'mt-0.5 block truncate text-[10.5px] text-[#929487] dark:text-gray-500'
                      : 'mt-0.5 block text-[10px] text-[#9a9b92] dark:text-gray-600'
                  }
                >
                  {metaLine}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span
                  className={
                    variant === 'dashboard'
                      ? 'text-[11px] tabular-nums text-[#15140f] dark:text-gray-100'
                      : 'text-xs font-semibold text-[#171611] dark:text-gray-100'
                  }
                >
                  {visitor.pv}{' '}
                  <span className={variant === 'dashboard' ? 'font-normal text-[#b0b2a6] dark:text-gray-500' : 'font-normal text-[#9a9b92]'}>
                    PV
                  </span>
                </span>
                <span
                  className={`text-[#9a9b92] transition-transform dark:text-gray-500 ${expanded ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                >
                  ▾
                </span>
              </span>
            </div>
            {expanded ? (
              <div className={variant === 'dashboard' ? 'pb-3 pl-9 pr-4 md:pr-5' : 'pb-3 pl-9'}>
                <ReaderExpandDetail
                  detail={detail}
                  detailLoading={detailLoading}
                  detailError={detailError}
                  days={days}
                  returnTo={returnTo}
                />
              </div>
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}