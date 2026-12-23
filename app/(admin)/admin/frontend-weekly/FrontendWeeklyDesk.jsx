'use client'

import { useState } from 'react'
import { AdminButton, AdminPage, Section, StatusPill } from '../../components/ui'
import useDeskData from '../automation/useDeskData'

const labels = { success: '成功', failure: '失败', running: '运行中', skipped: '跳过' }
const formatTime = value => new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
const safeLink = value => /^https?:\/\//i.test(value || '')

export default function FrontendWeeklyDesk() {
  const [edition, setEdition] = useState('')
  const [refresh, setRefresh] = useState(0)
  const { data, error } = useDeskData('/api/admin/frontend-weekly?issue=' + encodeURIComponent(edition) + '&r=' + refresh)
  const issue = data?.issue
  return (
    <AdminPage title="前端周刊" description="北京时间周一 07:00 同步，周四 07:00 补检。源刊延迟时，工作流成功也可能没有新一期。"
      actions={<><AdminButton onClick={() => setRefresh(n => n + 1)}>刷新</AdminButton><AdminButton variant="primary" href="https://weekly.2aran.com/" target="_blank" rel="noreferrer">阅读周刊</AdminButton></>}>
      {!data ? <p role="status">{error || '正在读取周刊和同步记录…'}</p> : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
          <Section title={issue?.title || '周刊目录'} description={data.updatedAt ? '索引更新于 ' + formatTime(data.updatedAt) + '（北京时间）' : ''}
            actions={data.editions.length > 0 && (
              <select aria-label="选择周刊期数" className="max-w-full rounded-lg border border-stone-300 bg-transparent p-2 text-sm dark:border-slate-600" value={edition} onChange={event => setEdition(event.target.value)}>
                <option value="">最新一期</option>
                {data.editions.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
              </select>
            )}>
            {!data.available ? <p role="alert">周刊索引暂时无法读取。</p> : !issue ? <p>暂无对应期刊。</p> : (
              <>
                {safeLink(issue.source) && <AdminButton href={issue.source} target="_blank" rel="noreferrer" size="sm">查看本期源稿</AdminButton>}
                {issue.recommendation && <details className="my-4 text-sm leading-7"><summary className="cursor-pointer font-semibold">本期导读</summary><p className="mt-2 whitespace-pre-line">{issue.recommendation}</p></details>}
                {!issue.sections?.length && <p className="mt-4 text-sm">本期索引未收录分栏目录，请查阅源稿或周刊阅读页。</p>}
                {issue.sections?.map((section, index) => (
                  <div key={index} className="mt-4 border-t border-stone-200 pt-4 dark:border-slate-700">
                    <h3 className="mb-2 text-sm font-semibold">{section.title} · {section.items.length} 条</h3>
                    <ul className="space-y-2 text-sm leading-6">
                      {section.items.map((item, i) => <li key={i} className="break-words">{safeLink(item.href) ? (
                        <a className="underline decoration-stone-300 underline-offset-4" href={item.href} target="_blank" rel="noreferrer">{item.title}</a>
                      ) : item.title}
                        {item.summary && <p className="mt-1 text-[13px] text-stone-600 dark:text-slate-300">{item.summary}</p>}
                      </li>)}
                    </ul>
                  </div>
                ))}
              </>
            )}
          </Section>
          <Section title="最近同步" description="GitHub Actions 抓取源刊目录，生成中文标题和简介，提交 Markdown 后更新周刊索引。">
            {data.runs.length ? (
              <ul className="mb-4 divide-y divide-stone-200 dark:divide-slate-700">
                {data.runs.map((run, index) => (
                  <li className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm tabular-nums" key={index}>
                    {formatTime(run.at)}
                    <StatusPill tone={run.conclusion === 'failure' ? 'danger' : run.conclusion === 'success' ? 'success' : 'neutral'}>{labels[run.conclusion]}</StatusPill>
                  </li>
                ))}
              </ul>
            ) : <p className="mb-4 text-sm">暂未获取到工作流运行记录。</p>}
            <AdminButton href="https://github.com/TUARAN/frontend-weekly-digest-cn/actions/workflows/weekly-sync.yml" target="_blank" rel="noreferrer">查看日志或手动补检</AdminButton>
          </Section>
        </div>
      )}
    </AdminPage>
  )
}
