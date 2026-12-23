'use client'

import { useState } from 'react'
import { AdminButton, AdminPage, Section, StatusPill } from '../../components/ui'
import useDeskData from '../automation/useDeskData'

const topics = [
  ['转译', '从当天舆情选尚未转译、有完整外文原文的条目。'],
  ['人物', '取今日热度人物前两名，已有稿件的顺延。'],
  ['公司观察', '选当天舆情中讨论的公司，独立于「每天一家 A 股」系列。'],
  ['社会观察', '从当天热榜选社会民生或公共议题，排除纯娱乐花边。'],
  ['资源整理或推荐', '优先选当天舆情中的工具、仓库或教程，缺少合适条目再选站内未推荐的资源。'],
]
const labels = { new: '待审批', updated: '正文已改', draft: '草稿', retired: '已撤回', published: '已发布' }

export default function DailyWritingDesk() {
  const [day, setDay] = useState('')
  const [refresh, setRefresh] = useState(0)
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' })
  const date = day || today
  const { data, error } = useDeskData('/api/admin/research-documents?queue=1&writingDate=' + date + (refresh ? '&refresh=1&r=' + refresh : ''))
  return (
    <AdminPage title="每日生文" description="Grokbot 云端执行 · 每天北京时间 10:00 · 含周末，无需 Mac 在线"
      actions={<AdminButton href="/admin/articles/research-import" variant="primary">审批调研</AdminButton>}>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <Section title="每日计划 · 10 篇" description="多模态译文助手按五类选题开 PR，合入主分支后进入审批。">
          <ul className="divide-y divide-stone-200 dark:divide-slate-700">
            {topics.map(([title, rule]) => (
              <li key={title} className="py-3 first:pt-0">
                <div className="flex items-center justify-between gap-2 text-sm font-semibold">{title}<StatusPill tone="neutral">2 篇</StatusPill></div>
                <p className="mt-1 text-sm leading-6 text-stone-600 dark:text-slate-300">{rule}</p>
              </li>
            ))}
          </ul>
          <AdminButton href="https://2aran.com/public-opinion" target="_blank" rel="noreferrer">查看当天舆情</AdminButton>
        </Section>
        <Section title="主分支稿件" description="按文件名日期列出所有来源的调研稿。Grokbot 尚未回传执行结果，稿件数不能用来计算完成率。"
          actions={<AdminButton size="sm" onClick={() => setRefresh(n => n + 1)}>刷新</AdminButton>}>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <input type="date" aria-label="稿件日期（北京时间）" value={date} max={today} onChange={event => { setDay(event.target.value); setRefresh(0) }}
              className="min-w-0 rounded-lg border border-stone-300 bg-transparent px-3 py-1.5 text-sm dark:border-slate-600" />
            <AdminButton size="sm" onClick={() => { setDay(''); setRefresh(0) }}>今天</AdminButton>
            {data && <span className="ml-auto text-sm">共 {data.items.length} 篇</span>}
          </div>
          {!data ? <p role="status">{error ? '暂时无法读取稿件，请检查审批服务或刷新重试。' : '正在读取稿件…'}</p> : !data.items.length ? (
            <p className="py-6 text-sm">主分支中没有这个日期的稿件。</p>
          ) : (
            <ul className="divide-y divide-stone-200 dark:divide-slate-700">
              {data.items.map(item => (
                <li key={item.sourcePath}>
                  <a className="flex items-start justify-between gap-3 py-3 text-sm leading-6 hover:underline" href={'/admin/articles/research-import?path=' + encodeURIComponent(item.sourcePath)}>
                    <span className="min-w-0 break-words">{item.title}</span>
                    <span className="shrink-0"><StatusPill tone={item.reason === 'published' ? 'success' : 'neutral'}>{labels[item.reason] || item.reason}</StatusPill></span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </AdminPage>
  )
}
