'use client'

import { useEffect, useState } from 'react'
import { Section, StatusPill } from '../../components/ui'

const RUN_META = {
  submitted: { label: '已提交', tone: 'success' },
  no_changes: { label: '无变化', tone: 'neutral' },
  failed: { label: '失败', tone: 'danger' },
  dry_run: { label: '演练', tone: 'info' },
}

const TRIGGER_LABELS = { deploy: '部署后', schedule: '定时', workflow_dispatch: '手动', manual: '手动' }

function formatTime(ms) {
  if (!ms) return '—'
  return new Date(ms).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
}

function readError(body, status) {
  return String(body?.detail || body?.error || `HTTP ${status}`).slice(0, 160)
}

export default function IndexNowRunsSection() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const workflowUrl = 'https://github.com/TUARAN/tuaran-home-page/actions/workflows/indexnow.yml'

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const response = await fetch('/api/admin/indexnow', {
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        })
        const body = await response.json().catch(() => null)
        if (!response.ok || !body?.ok) throw new Error(readError(body, response.status))
        if (!cancelled) {
          setData(body)
          setError('')
        }
      } catch (cause) {
        if (!cancelled) setError(String(cause?.message || cause).slice(0, 160))
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  const missingTable = /no such table|INDEXNOW_TABLE_MISSING/i.test(error)

  return (
    <Section
      className="mt-5"
      title="IndexNow 推送记录"
      description="公开站部署成功后和每 6 小时，把 sitemap 里新增或 lastmod 变化的 URL 通知 Bing 等 IndexNow 引擎。HTTP 200/202 只表示对方已接收，不代表已收录；收录情况以 Bing Webmaster Tools 为准。"
      actions={<a href={workflowUrl} target="_blank" rel="noreferrer" className="text-[12px] text-[#9a7a3c] underline dark:text-[#c8a35c]">运行记录</a>}
    >
      {error ? (
        <p className="mb-0 text-[12.5px] leading-6 text-amber-700 dark:text-amber-300">
          读不到 IndexNow 记录：{error}
          {missingTable ? '。需要先在线上 D1 执行 migrations/0153_indexnow.sql。' : ''}
        </p>
      ) : !data ? (
        <p className="mb-0 text-[12.5px] leading-6 text-[#62645b] dark:text-gray-400">正在读取 IndexNow 记录。</p>
      ) : (
        <>
          <p className="mt-0 text-[12.5px] leading-6 text-[#55574f] dark:text-gray-400">
            已跟踪 {data.trackedUrls} 个 URL · 最近一次成功提交 {formatTime(data.lastSubmittedAt)}
          </p>
          {data.runs.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-[12px]">
                <thead className="text-[#6f7166] dark:text-[#8f9bad]">
                  <tr>
                    <th className="py-2 pr-3 font-medium">时间</th>
                    <th className="py-2 pr-3 font-medium">触发</th>
                    <th className="py-2 pr-3 font-medium">结果</th>
                    <th className="py-2 pr-3 font-medium">sitemap / 候选 / 跳过 / 提交</th>
                    <th className="py-2 pr-3 font-medium">HTTP</th>
                    <th className="py-2 font-medium">说明</th>
                  </tr>
                </thead>
                <tbody className="text-[#35372f] dark:text-gray-300">
                  {data.runs.map((run) => {
                    const meta = RUN_META[run.status] || RUN_META.no_changes
                    return (
                      <tr key={run.id} className="border-t border-[#e2e3da] align-top dark:border-[#243040]">
                        <td className="py-2 pr-3 whitespace-nowrap">{formatTime(run.createdAt)}</td>
                        <td className="py-2 pr-3">{TRIGGER_LABELS[run.trigger] || run.trigger || '—'}</td>
                        <td className="py-2 pr-3"><StatusPill tone={meta.tone} size="sm">{meta.label}</StatusPill></td>
                        <td className="py-2 pr-3 font-mono">{run.sitemapCount} / {run.candidateCount} / {run.unreachableCount} / {run.submittedCount}</td>
                        <td className="py-2 pr-3 font-mono">{run.httpStatus || '—'}{run.attempts > 1 ? ` ×${run.attempts}` : ''}</td>
                        <td className="py-2 text-[#62645b] dark:text-gray-400">
                          {run.error || (run.sampleUrls[0] ? `例：${run.sampleUrls[0].replace('https://2aran.com', '') || '/'}` : '—')}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mb-0 text-[12.5px] text-[#62645b] dark:text-gray-400">还没有运行记录。可以在 GitHub Actions 手动运行一次 IndexNow 工作流。</p>
          )}
        </>
      )}
    </Section>
  )
}
