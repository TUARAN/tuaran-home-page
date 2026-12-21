'use client'

import { useEffect, useState } from 'react'
import { AdminButton, AdminPage, DataTable, EmptyState, Section, StatCard } from '../../components/ui'

const metrics = { pv: '阅读次数', uv: '独立访客', likes: '点赞', comments: '评论', subscribers: '新订阅者' }
const views = { key: 'pv', header: '阅读次数', align: 'right' }
const visitors = { key: 'uv', header: '访客', align: 'right' }
const dailyColumns = [{ key: 'date', header: '日期' }, views, visitors]
const contentColumns = [
  { key: 'title', header: '内容', render: row => row.href
    ? <a href={row.href} className="underline underline-offset-4">{row.title}</a> : row.title },
  views, visitors,
]
const readerColumns = [
  { key: 'name', header: '读者' }, views, { key: 'contentCount', header: '篇数', align: 'right' },
]

export default function WeeklyReport({ week }) {
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const res = await fetch(`/api/admin/content-weekly?week=${encodeURIComponent(week)}`, {
          cache: 'no-store', signal: controller.signal,
        })
        if (res.status === 400) return setError('请选择已结束的一周，日期应为周一。')
        const data = await res.json()
        if (!res.ok || !data.metrics || data.days?.length !== 7) throw new Error()
        setReport(data)
      } catch {
        if (!controller.signal.aborted) setError('周报加载失败，请刷新重试。')
      }
    }
    load()
    return () => controller.abort()
  }, [week])

  return (
    <AdminPage
      title="站点周报"
      description={report ? `${week} 至 ${report.days[6].date} · 北京时间` : week}
      actions={<AdminButton href="/admin/content-weekly">查看数据统计</AdminButton>}
      notificationTargetReady={Boolean(report)}
    >
      {error ? <p role="alert">{error}</p> : !report ? <p role="status">正在加载周报…</p> : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {Object.entries(metrics).map(([key, label]) => (
              <StatCard key={key} label={label} value={report.metrics[key].toLocaleString('zh-CN')} />
            ))}
          </div>
          <Section title="每日阅读" description="按全部阅读记录统计。访客按周去重，每日访客数相加可能高于全周。点赞和评论已排除站内互动机器人。">
            <DataTable compact columns={dailyColumns} rows={report.days} rowKey={row => row.date} />
          </Section>
          <div className="grid gap-5 xl:grid-cols-2">
            <Section title="热门内容" description="按本周阅读次数排列，最多显示 10 篇。">
              <DataTable columns={contentColumns} rows={report.content} rowKey={(_, i) => i}
                empty={<EmptyState title="本周暂无阅读记录" />} />
            </Section>
            <Section title="活跃读者" description="按本周阅读次数排列，最多显示 10 位。已绑定的游客显示账号名称，访问记录仍分开统计。">
              <DataTable columns={readerColumns} rows={report.readers} rowKey={(_, i) => i}
                empty={<EmptyState title="本周暂无读者" />} />
            </Section>
          </div>
        </div>
      )}
    </AdminPage>
  )
}
