'use client'
import { useCallback, useEffect, useState } from 'react'
import { IconRefresh, IconArrowUpRight } from '@tabler/icons-react'
import { AdminPage, AdminButton, DataTable, StatCard, StatusPill } from '../../components/ui'
import AdminSubnav from '../../components/AdminSubnav'
import { SHOP_ITEMS } from '../../../../lib/shop/shopCatalog'
import { strategy } from '../../../../lib/business/strategy.mjs'
import { BUSINESS_TABS as tabs } from '../../../../lib/business/navigation.mjs'
const money = n => `¥${(Number(n) / 100).toFixed(2)}`
// 非数字的占位值（未接入 / 未知 / 不适用）弱化显示，避免与真实成交数读成同一权重。
const Metric = ({ value }) => typeof value === 'number' || /^¥/.test(String(value))
  ? <span className={`font-mono tabular-nums ${Number(String(value).replace('¥', '')) === 0 ? 'text-[var(--admin-muted)]' : 'font-medium text-[var(--admin-ink)]'}`}>{value}</span>
  : <span className="text-[12px] text-[var(--admin-muted)]">{value}</span>
export default function BusinessConsole({ view = 'status' }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const load = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/admin/business/overview', { cache: 'no-store' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      setData(result); setError('')
    } catch (e) { setError(e.message); setData(null) } finally { setLoading(false) }
  }, [])
  useEffect(() => { if (view === 'status') load() }, [load, view])
  const payment = id => data ? data.payments.find(p => p.business === id) || { paid: 0, revenue: 0 } : null
  const books = payment('books'), digital = payment('digital')
  const rows = [
    { id: 'agency', tone: 'neutral', name: '代理推广', state: `${SHOP_ITEMS.filter(p => p.status === 'available').length} 个推广入口`, paid: '未接入', revenue: '未知', source: '小店商品目录；外部平台未回传', action: '打开代理平台', href: 'https://xiaoyaoshijie.com/join' },
    { id: 'books', tone: 'success', name: '签名图书', state: '已接入支付与发货', paid: books?.paid ?? '未知', revenue: books ? money(books.revenue) : '未知', source: '站内订单 · signature 资源', action: '查看订单', href: '/admin/pay' },
    { id: 'digital', tone: 'success', name: '付费文章及其他数字资源', state: '已接入支付与解锁', paid: digital?.paid ?? '未知', revenue: digital ? money(digital.revenue) : '未知', source: '站内订单 · 非签名书资源', action: '查看订单与定价', href: '/admin/pay' },
    { id: 'consulting', tone: 'warning', name: '一对一咨询', state: '收费服务 · 成交数据未接入', paid: '未接入', revenue: '未知', source: '站长确认收费方向', action: '查看合作说明', href: '/services' },
    { id: 'alliance', tone: 'warning', name: '博主联盟', state: '收费模式待验证', paid: '未接入', revenue: '未知', source: '经营规划', action: '查看研判', href: '/admin/business/strategy' },
    { id: 'community', tone: 'neutral', name: '免费社群', state: '保持免费', paid: '不适用', revenue: '不适用', source: '站长确认免费', action: '查看研判', href: '/admin/business/strategy' },
  ]
  return <AdminPage title={view === 'strategy' ? '经营研判' : '业务现状'} description="内容运营 · 产品、收入与下一步" actions={view === 'status' ? <AdminButton onClick={load} disabled={loading}><IconRefresh size={16} />{loading ? '读取中' : '刷新现状'}</AdminButton> : undefined}>
    <div className="space-y-5">
      <AdminSubnav variant="underline" label="内容运营" items={tabs} activeId={view} />
      {view === 'status' ? <>
        {(() => {
          const live = rows.filter(r => typeof r.paid === 'number')
          const paid = live.reduce((sum, r) => sum + r.paid, 0)
          const revenue = data ? data.payments.filter(p => p.business === 'books' || p.business === 'digital').reduce((sum, p) => sum + Number(p.revenue || 0), 0) : null
          return <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="站内已支付订单" value={data ? <span className="font-mono tabular-nums">{paid}</span> : '—'} sub={data ? '签名图书与数字资源合计' : '站内订单待读取'} />
            <StatCard label="站内累计已支付" value={data ? <span className="font-mono tabular-nums">{money(revenue)}</span> : '—'} sub="未扣退款与成本" />
            <StatCard label="已接入数据的业务" value={<span className="font-mono tabular-nums">{rows.filter(r => r.tone === 'success').length} / {rows.length}</span>} sub="其余为外部未回传、待验证或免费" />
          </div>
        })()}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[var(--admin-muted)]">
          <p className="mb-0">累计现状 · {loading ? '正在读取站内订单' : data ? `订单读取于 ${new Date(data.updatedAt).toLocaleString('zh-CN')}` : '站内订单待读取'}</p>
        </div>
        {error && <p role="alert" className="mb-0 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">{error}</p>}
        <div className="admin-section overflow-hidden rounded-xl border">
          <DataTable rows={rows} rowKey={r => r.id} tableClassName="min-w-[760px] !w-full" columns={[
            { key: 'name', header: '业务', minWidth: 220, render: r => <div className="py-0.5"><p className="mb-0 font-semibold text-[var(--admin-ink)]">{r.name}</p><p className="mb-0 mt-0.5 text-[12px] text-[var(--admin-muted)]">{r.source}</p></div> },
            { key: 'state', header: '当前状态', render: r => <StatusPill tone={r.tone} size="sm">{r.state}</StatusPill> },
            { key: 'paid', header: '已支付订单', align: 'right', render: r => <Metric value={r.paid} /> },
            { key: 'revenue', header: '累计已支付金额', align: 'right', render: r => <Metric value={r.revenue} /> },
            { key: 'action', header: '查看', align: 'right', render: r => <AdminButton href={r.href} size="sm" variant="ghost">{r.action}<IconArrowUpRight size={14} /></AdminButton> },
          ]} />
        </div>
        <p className="text-xs leading-6 text-[var(--admin-muted)]">站内金额自动读取已支付订单，未扣退款与成本。外部平台未接入的成交和佣金显示未知；免费业务显示不适用。</p>
      </> : <>
        <div className="border-l-2 border-[var(--admin-ink)] pl-4"><p className="text-xs text-[var(--admin-muted)]">2026-12-15 · 阶段研判，非实时生成</p><h2 className="mt-2 text-lg font-semibold">2027 年先验证咨询和自有产品，代理推广保持小规模观察。</h2><p className="mt-2 max-w-4xl text-sm leading-7 text-[var(--admin-muted)]">当前已具备站内收款和内容交付能力，尚缺少各业务的稳定成交、成本与复购证据。先把一个咨询服务和一个自有产品做清楚，再按实际收益分配投入。免费社群与联盟负责积累需求和合作，不提前承诺收入规模。</p></div>
        <DataTable rows={strategy} rowKey={r => r.business} tableClassName="min-w-[1000px]" columns={[
          { key: 'business', header: '业务', render: r => <span className="font-semibold">{r.business}</span> }, { key: 'priority', header: '投入建议' },
          ...[['judgment', '当前判断'], ['evidence', '依据与缺口'], ['action', '下一步'], ['signal', '何时调整判断']].map(([key, header]) => ({ key, header, render: r => <p className="min-w-[180px] max-w-xs whitespace-normal leading-6">{r[key]}</p> })),
        ]} />
        <p className="text-xs text-[var(--admin-muted)]">依据：现有支付实现、小店商品目录及站长确认的经营方向。未验证外部平台收益，不据此自动改价或扩大推广。</p>
      </>}
    </div>
  </AdminPage>
}
