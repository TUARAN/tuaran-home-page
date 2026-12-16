'use client'

import { useEffect, useState } from 'react'
import { Section, StatusPill } from '../../components/ui'

const SOURCE_LABELS = { gsc: 'Google', bing: 'Bing' }
const KIND_LABELS = { low_ctr: '高曝光低点击', index_anomaly: '索引异常' }
const STATUS_TEXT = { ok: '已更新', skipped: '未配置', failed: '失败' }

function formatTime(ms) {
  if (!ms) return '—'
  return new Date(ms).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
}

function formatCtr(ratio) {
  const value = Number(ratio)
  if (!Number.isFinite(value) || value < 0) return '0.0%'
  return `${(value * 100).toFixed(1)}%`
}

function formatPosition(position) {
  const value = Number(position)
  if (!Number.isFinite(value) || value <= 0) return '—'
  return value.toFixed(1)
}

function readError(body, status) {
  return String(body?.detail || body?.error || `HTTP ${status}`).slice(0, 180)
}

function pathOf(url) {
  try { return new URL(url).pathname || '/' } catch { return url }
}

export default function SearchFeedbackSection() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [importText, setImportText] = useState('')

  async function load() {
    const response = await fetch('/api/admin/seo/search-feedback', {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
    const body = await response.json().catch(() => null)
    if (!response.ok || !body?.ok) throw new Error(readError(body, response.status))
    return body
  }

  useEffect(() => {
    let cancelled = false
    load()
      .then((body) => {
        if (cancelled) return
        setData(body)
        setError('')
      })
      .catch((cause) => { if (!cancelled) setError(String(cause?.message || cause).slice(0, 180)) })
    return () => { cancelled = true }
  }, [])

  async function post(payload) {
    setRefreshing(true)
    setNotice('')
    try {
      const response = await fetch('/api/admin/seo/search-feedback', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok || !body?.ok) throw new Error(readError(body, response.status))
      if (body.results) {
        setNotice(body.results.map((result) => {
          const name = SOURCE_LABELS[result.source] || result.source
          if (result.status === 'ok') return `${name} 已写入 ${result.pageCount} 页`
          if (result.status === 'skipped') return `${name} 未配置`
          return `${name} 失败：${result.error || '未知错误'}`
        }).join('；'))
      }
      const next = await load()
      setData(next)
      setError('')
    } catch (cause) {
      setError(String(cause?.message || cause).slice(0, 180))
    } finally {
      setRefreshing(false)
    }
  }

  async function importJson() {
    let payload
    try { payload = JSON.parse(importText) } catch { setError('导入内容不是 JSON'); return }
    await post({ action: 'import', ...payload })
  }

  const missingTable = /no such table|SEARCH_FEEDBACK_TABLE_MISSING/i.test(error)
  const sources = ['gsc', 'bing']

  return (
    <Section
      className="mt-5"
      title="搜索效果反馈"
      description="按页面类型看 Google Search Console 与 Bing 的曝光、点击、CTR 和平均排名。曝光不少于 50 且 CTR 低于 2% 记为高曝光低点击；Bing 抓取问题里的 4xx、5xx、robots、恶意软件、DNS 和超时记为索引异常。采纳或搁置只改变任务状态，不改标题和索引策略。"
      actions={(
        <button type="button" onClick={() => post({ action: 'refresh' })} disabled={refreshing} className="rounded-lg border border-slate-300 px-3 py-1.5 text-[12px] dark:border-slate-600">
          {refreshing ? '拉取中…' : '拉取最新数据'}
        </button>
      )}
    >
      {error ? (
        <p className="mb-3 text-[12.5px] leading-6 text-amber-700 dark:text-amber-300">
          读不到搜索效果：{error}
          {missingTable ? '。需要先在线上 D1 执行 migrations/0154_search_feedback.sql。' : ''}
        </p>
      ) : null}
      {!data && !error ? <p className="mb-0 text-[12.5px] text-[#62645b] dark:text-gray-400">正在读取搜索效果。</p> : null}
      {data ? (
        <div className="space-y-4">
          {notice ? <p className="mb-0 text-[12.5px] leading-6 text-[#55574f] dark:text-gray-400">{notice}</p> : null}
          <div className="grid gap-3 md:grid-cols-2">
            {sources.map((source) => {
              const sync = (data.syncs || []).find((row) => row.source === source)
              const configured = Boolean(data.configured?.[source])
              return (
                <div key={source} className="rounded-lg border border-[#e2e3da] p-3 dark:border-[#243040]">
                  <div className="flex items-center justify-between gap-2">
                    <b className="text-[13px] text-[#15140f] dark:text-gray-100">{SOURCE_LABELS[source]}</b>
                    <StatusPill tone={configured ? 'success' : 'warning'} size="sm">{configured ? '已配置' : '未配置'}</StatusPill>
                  </div>
                  <p className="mb-0 mt-2 text-[12px] leading-5 text-[#62645b] dark:text-gray-400">
                    {sync ? `${STATUS_TEXT[sync.status] || sync.status} · ${sync.windowStart || '—'} 至 ${sync.windowEnd || '—'} · ${formatTime(sync.createdAt)}` : '还没有同步记录'}
                    {sync?.error ? ` · ${sync.error}` : ''}
                  </p>
                </div>
              )
            })}
          </div>
          {!data.configured?.gsc || !data.configured?.bing ? (
            <p className="mb-0 text-[12.5px] leading-6 text-[#62645b] dark:text-gray-400">
              Google 使用 Secret <span className="font-mono">GOOGLE_SEARCH_CONSOLE_CREDENTIALS</span>（服务账号 JSON，只读范围），并把账号
              {data.configured?.gscAccount ? ` ${data.configured.gscAccount} ` : ' '}
              加为资源 {data.configured?.gscSite || 'sc-domain:2aran.com'} 的用户。Bing 使用 Secret <span className="font-mono">BING_WEBMASTER_API_KEY</span>，站点默认 {data.configured?.bingSite || 'https://2aran.com/'}。
            </p>
          ) : null}

          {sources.map((source) => {
            const rows = (data.byType || []).filter((row) => row.source === source)
            if (!rows.length) return null
            return (
              <div key={source}>
                <h3 className="mb-2 text-[13px] font-semibold text-[#15140f] dark:text-gray-100">{SOURCE_LABELS[source]} · 按页面类型</h3>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-[12px]">
                    <thead className="text-[#6f7166] dark:text-[#8f9bad]">
                      <tr>
                        <th className="py-2 pr-3 font-medium">类型</th>
                        <th className="py-2 pr-3 font-medium">页面</th>
                        <th className="py-2 pr-3 font-medium">曝光</th>
                        <th className="py-2 pr-3 font-medium">点击</th>
                        <th className="py-2 pr-3 font-medium">CTR</th>
                        <th className="py-2 font-medium">平均排名</th>
                      </tr>
                    </thead>
                    <tbody className="text-[#35372f] dark:text-gray-300">
                      {rows.map((row) => (
                        <tr key={`${row.source}-${row.pageType}`} className="border-t border-[#e2e3da] dark:border-[#243040]">
                          <td className="py-2 pr-3">{row.label}</td>
                          <td className="py-2 pr-3 font-mono">{row.pages}</td>
                          <td className="py-2 pr-3 font-mono">{row.impressions}</td>
                          <td className="py-2 pr-3 font-mono">{row.clicks}</td>
                          <td className="py-2 pr-3 font-mono">{formatCtr(row.ctr)}</td>
                          <td className="py-2 font-mono">{formatPosition(row.position)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          })}

          <div>
            <h3 className="mb-2 text-[13px] font-semibold text-[#15140f] dark:text-gray-100">高曝光低点击</h3>
            {data.lowCtr?.length ? (
              <ul className="mb-0 space-y-1 text-[12.5px] leading-6 text-[#55574f] dark:text-gray-400">
                {data.lowCtr.map((page) => (
                  <li key={`${page.source}-${page.url}`}>{SOURCE_LABELS[page.source]} {pathOf(page.url)} · 曝光 {page.impressions} · 点击 {page.clicks} · CTR {formatCtr(page.ctr)} · 排名 {formatPosition(page.position)}</li>
                ))}
              </ul>
            ) : <p className="mb-0 text-[12.5px] text-[#62645b] dark:text-gray-400">当前窗口没有达到阈值的页面。</p>}
          </div>

          <div>
            <h3 className="mb-2 text-[13px] font-semibold text-[#15140f] dark:text-gray-100">索引异常</h3>
            {data.indexAnomalies?.length ? (
              <ul className="mb-0 space-y-1 text-[12.5px] leading-6 text-[#55574f] dark:text-gray-400">
                {data.indexAnomalies.map((issue) => (
                  <li key={issue.url}>{pathOf(issue.url)} · {(issue.reasons || []).join('、') || '抓取问题'}{issue.httpCode ? ` · HTTP ${issue.httpCode}` : ''}</li>
                ))}
              </ul>
            ) : <p className="mb-0 text-[12.5px] text-[#62645b] dark:text-gray-400">没有需要处理的抓取异常。</p>}
            {data.redirectCount ? <p className="mb-0 mt-1 text-[12px] text-[#8a8c80] dark:text-[#8f9bad]">另有 {data.redirectCount} 条仅含 301/302，不生成待审核任务。</p> : null}
          </div>

          <div>
            <h3 className="mb-2 text-[13px] font-semibold text-[#15140f] dark:text-gray-100">
              待审核任务
              <span className="ml-2 font-normal text-[12px] text-[#8a8c80] dark:text-[#8f9bad]">已采纳 {data.tasks?.accepted || 0} · 已搁置 {data.tasks?.dismissed || 0}</span>
            </h3>
            {data.tasks?.pending?.length ? (
              <div className="space-y-2">
                {data.tasks.pending.map((task) => (
                  <article key={task.id} className="rounded-lg border border-[#e2e3da] p-3 dark:border-[#243040]">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill tone={task.kind === 'index_anomaly' ? 'danger' : 'warning'} size="sm">{KIND_LABELS[task.kind] || task.kind}</StatusPill>
                      <b className="text-[13px] text-[#15140f] dark:text-gray-100">{task.title}</b>
                    </div>
                    <p className="mb-2 mt-1 text-[12.5px] leading-6 text-[#62645b] dark:text-gray-400">{task.detail}</p>
                    <div className="flex gap-2">
                      <button type="button" disabled={refreshing} onClick={() => post({ action: 'review', id: task.id, status: 'accepted' })} className="rounded-lg border border-slate-300 px-3 py-1 text-[12px] dark:border-slate-600">采纳</button>
                      <button type="button" disabled={refreshing} onClick={() => post({ action: 'review', id: task.id, status: 'dismissed' })} className="rounded-lg border border-slate-300 px-3 py-1 text-[12px] dark:border-slate-600">搁置</button>
                    </div>
                  </article>
                ))}
              </div>
            ) : <p className="mb-0 text-[12.5px] text-[#62645b] dark:text-gray-400">没有待审核任务。已采纳或已搁置的同一条不会再次进入队列。</p>}
          </div>

          <details className="text-[12.5px] text-[#62645b] dark:text-gray-400">
            <summary className="cursor-pointer">导入 JSON</summary>
            <p className="mb-2 mt-2 leading-6">同一套口径。Google 只认 rows；Bing 还可以带 issues。CTR 按点击和曝光重算。</p>
            <textarea value={importText} onChange={(event) => setImportText(event.target.value)} rows={5} spellCheck={false} placeholder={'{\n  "source": "gsc",\n  "rows": [{ "url": "https://2aran.com/articles/a", "clicks": 1, "impressions": 80, "position": 12 }]\n}'} className="w-full rounded-lg border border-[#e2e3da] bg-transparent p-2 font-mono text-[12px] dark:border-[#243040]" />
            <button type="button" onClick={importJson} disabled={refreshing || !importText.trim()} className="mt-2 rounded-lg border border-slate-300 px-3 py-1.5 text-[12px] dark:border-slate-600">导入</button>
          </details>
        </div>
      ) : null}
    </Section>
  )
}
