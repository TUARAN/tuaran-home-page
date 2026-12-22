'use client'

import { useState } from 'react'

import { adminArticleDistributionHref, resolveDistributionContentKey } from '../../../lib/distribution/contentKey'
import { nextDistributionPlanAt } from '../../../lib/distribution/planSchedule'
import { useSessionAccount } from './SessionProvider'

function DistributeIcon() {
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
      <rect x="1.5" y="2" width="11" height="9" rx="1.5" />
      <path d="m4 5.5 1.75 1.5L4 8.5" />
      <path d="M7.5 8.5H10" />
      <path d="M9.5 3.5 12 6" />
      <path d="M9.5 6V3.5H12" />
    </svg>
  )
}

export default function ArticleDistributeButton({
  category,
  slug,
  title,
  url,
  summary = '',
  tags = [],
  markdown = '',
}) {
  const { loading, isOwner } = useSessionAccount()
  const [state, setState] = useState('idle')
  const contentKey = resolveDistributionContentKey(category, slug)
  const adminHref = adminArticleDistributionHref(contentKey)

  if (loading || !isOwner || (!contentKey && !markdown)) return null

  async function createTask() {
    try {
      const response = await fetch('/api/distribution/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          url,
          summary,
          tags,
          markdown,
          contentKey,
          invokedBy: 't3_schedule',
          plannedAt: nextDistributionPlanAt(),
        }),
      })
      if (response.ok) {
        const job = await response.json().catch(() => ({}))
        setState(job?.reused ? 'exists' : 'queued')
        setTimeout(() => setState('idle'), 3000)
        return
      }
      if (response.status === 409) {
        setState('exists')
        setTimeout(() => setState('idle'), 3000)
        return
      }
    } catch {
      // 网络失败由站长打开后台处理。
    }
    setState('failed')
    setTimeout(() => setState('idle'), 3000)
  }

  async function handleClick(event) {
    if (state === 'working') return
    /* 按住 Meta/Shift 打开后台，便于选平台和核对正文 */
    if (event.metaKey || event.shiftKey) {
      window.open(adminHref, '_blank', 'noopener,noreferrer')
      return
    }
    if (!markdown) {
      window.location.href = adminHref
      return
    }
    setState('working')
    await createTask()
  }

  const label = {
    working: '建任务…',
    queued: '已加入任务台',
    exists: '已有待发任务',
    failed: '建任务失败',
  }[state] || '文章分发'

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-live="polite"
      title="默认按下一计划时段加入分发任务台，由 T3 DeepSeek 承接；Shift/⌘ 点击打开后台分发页调整计划或平台"
      className="article-action-button owner-only-action px-3 py-1 text-xs"
    >
      <DistributeIcon />
      <span>{label}</span>
    </button>
  )
}
