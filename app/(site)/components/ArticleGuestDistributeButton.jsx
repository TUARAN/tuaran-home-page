'use client'

import Link from 'next/link'
import { useCallback, useEffect, useId, useRef, useState } from 'react'

import { buildGuestDistributionTaskPrompt } from '../../../lib/distribution/taskPrompt'
import { copyPlainText } from '../../../lib/content/contentClipboard'

function GuestDistributeIcon() {
  return (
    <svg
      viewBox="0 0 14 14"
      aria-hidden="true"
      className="h-3.5 w-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="7" cy="4.5" r="2" />
      <path d="M3.5 12v-1.2c0-1.5 1.6-2.3 3.5-2.3s3.5.8 3.5 2.3V12" />
      <path d="M10.5 3.5 12 2v3.5H10.5V3.5Z" />
    </svg>
  )
}

export default function ArticleGuestDistributeButton({
  title,
  url,
  summary = '',
  tags = [],
}) {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState('idle')
  const titleId = useId()
  const panelRef = useRef(null)
  const copyButtonRef = useRef(null)

  const close = useCallback(() => {
    if (state === 'working') return
    setOpen(false)
  }, [state])

  useEffect(() => {
    if (!open) return undefined
    copyButtonRef.current?.focus()
    function onKey(event) {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [close, open])

  async function handleCopy() {
    if (state === 'working') return
    setState('working')
    const text = buildGuestDistributionTaskPrompt({ title, url, summary, tags })
    const ok = await copyPlainText(text)
    setState(ok ? 'done' : 'fail')
    if (ok) {
      window.setTimeout(() => {
        setState('idle')
        setOpen(false)
      }, 1200)
      return
    }
    window.setTimeout(() => setState('idle'), 3200)
  }

  const copyLabel = state === 'working' ? '复制中…' : state === 'done' ? '已复制' : state === 'fail' ? '复制失败，重试' : '复制任务指令'

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="article-action-button px-3 py-1 text-xs"
        aria-haspopup="dialog"
        aria-expanded={open}
        title="用自备平台账号分发本文：先看说明，再复制任务给本机 Agent"
      >
        <GuestDistributeIcon />
        <span>分发到我的号</span>
      </button>

      {open ? (
        <div className="fixed inset-0 z-[120] flex items-end justify-center p-4 sm:items-center sm:p-6">
          <button
            type="button"
            className="absolute inset-0 bg-black/40 dark:bg-black/55"
            aria-label="关闭"
            onClick={close}
          />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="relative z-[1] flex max-h-[min(88vh,42rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--site-line)] bg-[var(--site-panel-strong)] text-[var(--site-ink)] shadow-[0_24px_64px_color-mix(in_srgb,#000_22%,transparent)]"
          >
            <GuestDistributeDialogHeader id={titleId} onClose={close} disabled={state === 'working'} />
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-2 pt-1 text-[13px] leading-6 text-[var(--site-muted)]">
              <p className="m-0 text-[var(--site-ink)]">
                把本站公开文章发到<strong className="font-semibold text-[var(--site-ink)]">你自己的</strong>
                掘金、CSDN 等平台账号。登录态在你本机 ego 浏览器里，2aran 不代存密码，也不是站长后台那条带 token 的「文章分发」。
              </p>

              <h3 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-[var(--site-faint)]">
                开始前请准备好
              </h3>
              <ol className="m-0 list-decimal space-y-2 pl-5">
                <li>
                  安装 ego lite 浏览器并完成引导（
                  <a href="https://lite.ego.app/" target="_blank" rel="noreferrer" className="font-medium text-[var(--site-accent)] underline underline-offset-2">
                    lite.ego.app
                  </a>
                  ）。
                </li>
                <li>
                  在你的 Agent 里装好阿燃分发 Skill：对它说「按 https://2aran.com/tools/aran-distributor/install.md 的说明安装阿燃分发 Skill」，见{' '}
                  <Link href="/tools/aran-distributor#quick-start" className="font-medium text-[var(--site-accent)] underline underline-offset-2" onClick={close}>
                    三步上手
                  </Link>
                  。
                </li>
              </ol>

              <h3 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-[var(--site-faint)]">
                点「复制任务指令」之后
              </h3>
              <ol className="m-0 list-decimal space-y-2 pl-5">
                <li>把剪贴板里的任务全文粘贴给装好 Skill 的 Agent（Claude Code、Codex、Cursor、WorkBuddy、豆包办公）。</li>
                <li>
                  Agent 按任务打开本文链接，从页面读取正文；任务里<strong className="font-medium text-[var(--site-ink)]">不含</strong>
                  全文镜像，减少误发未授权内容。
                </li>
                <li>逐平台发布；原创 / 转载 / 翻译等权利声明由你本人在各平台勾选确认。</li>
              </ol>

              <p className="mb-0 mt-5 rounded-xl border border-[var(--site-line)] bg-[color-mix(in_srgb,var(--site-panel)_92%,transparent)] px-3 py-2.5 text-[12px] leading-5">
                未安装 Skill 时 Agent 会先按说明安装；从未登录的平台，Agent 会把浏览器交给你登录，不会使用站长任务台接口。
                {' '}
                <Link href="/tools/aran-distributor" className="font-medium text-[var(--site-accent)] underline underline-offset-2" onClick={close}>
                  查看完整说明
                </Link>
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--site-line)] px-5 py-4">
              <button
                type="button"
                onClick={close}
                disabled={state === 'working'}
                className="article-action-button px-3 py-1.5 text-xs"
              >
                取消
              </button>
              <button
                ref={copyButtonRef}
                type="button"
                onClick={handleCopy}
                disabled={state === 'working'}
                className="article-action-button px-3 py-1.5 text-xs font-semibold"
                aria-live="polite"
              >
                <GuestDistributeIcon />
                <span>{copyLabel}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

function GuestDistributeDialogHeader({ id, onClose, disabled }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-[var(--site-line)] px-5 py-4">
      <div>
        <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--site-faint)]">
          自备账号 · guest
        </p>
        <h2 id={id} className="m-0 mt-1 text-base font-semibold text-[var(--site-ink)]">
          分发到我的号
        </h2>
      </div>
      <button
        type="button"
        onClick={onClose}
        disabled={disabled}
        aria-label="关闭"
        className="article-action-button !h-8 !w-8 shrink-0 !p-0"
      >
        <span aria-hidden="true" className="text-base leading-none">
          ×
        </span>
      </button>
    </div>
  )
}