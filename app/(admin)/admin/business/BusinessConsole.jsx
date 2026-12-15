'use client'
import { useCallback, useEffect, useState } from 'react'
import { IconRefresh, IconArrowUpRight } from '@tabler/icons-react'
import { AdminPage, AdminButton, DataTable, EmptyState, Toolbar } from '../../components/ui'
import AdminSubnav from '../../components/AdminSubnav'
import { SHOP_ITEMS } from '../../../../lib/shop/shopCatalog'
import { strategy } from '../../../../lib/business/strategy.mjs'
const tabs = [{ id: 'status', label: '业务现状', href: '/admin/business/status' }, { id: 'strategy', label: '经营研判', href: '/admin/business/strategy' }, { id: 'pay', label: '支付与交付', href: '/admin/pay' }]
const money = n => `¥${(Number(n) / 100).toFixed(2)}`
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
    { id: 'agency', name: '代理推广', state: `${SHOP_ITEMS.filter(p => p.status === 'available').length} 个推广入口`, paid: '未接入', revenue: '未知', source: '小店商品目录；外部平台未回传', action: '打开代理平台', href: 'https://xiaoyaoshijie.com/join' },
    { id: 'books', name: '签名图书', state: '已接入支付与发货', paid: books?.paid ?? '未知', revenue: books ? money(books.revenue) : '未知', source: '站内订单 · signature 资源', action: '查看订单', href: '/admin/pay' },
    { id: 'digital', name: '付费文章及其他数字资源', state: '已接入支付与解锁', paid: digital?.paid ?? '未知', revenue: digital ? money(digital.revenue) : '未知', source: '站内订单 · 非签名书资源', action: '查看订单与定价', href: '/admin/pay' },
    { id: 'consulting', name: '一对一咨询', state: '收费服务 · 成交数据未接入', paid: '未接入', revenue: '未知', source: '站长确认收费方向', action: '查看合作说明', href: '/services' },
    { id: 'alliance', name: '博主联盟', state: '收费模式待验证', paid: '未接入', revenue: '未知', source: '经营规划', action: '查看研判', href: '/admin/business/strategy' },
    { id: 'community', name: '免费社群', state: '保持免费', paid: '不适用', revenue: '不适用', source: '站长确认免费', action: '查看研判', href: '/admin/business/strategy' },
  ]
  return <AdminPage title={view === 'strategy' ? '经营研判' : '业务现状'} description="经营中心 · 产品、收入与下一步">
    <div className="space-y-6">
      <AdminSubnav label="经营中心" items={tabs} activeId={view} />
      {view === 'status' ? <>
        <Toolbar left={<p className="text-sm text-[var(--admin-muted)]">累计现状 · {data ? `订单读取于 ${new Date(data.updatedAt).toLocaleString('zh-CN')}` : '站内订单待读取'}</p>} right={<AdminButton onClick={load} disabled={loading}><IconRefresh size={16} />{loading ? '读取中' : '刷新现状'}</AdminButton>} />
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <DataTable rows={rows} rowKey={r => r.id} tableClassName="min-w-[900px]" columns={[
          { key: 'name', header: '业务', render: r => <span className="font-semibold">{r.name}</span> },
          { key: 'state', header: '当前状态' }, { key: 'paid', header: '已支付订单', align: 'right' },
          { key: 'revenue', header: '累计已支付金额', align: 'right' }, { key: 'source', header: '数据来源' },
          { key: 'action', header: '查看', render: r => <AdminButton href={r.href} size="sm" variant="ghost">{r.action}<IconArrowUpRight size={14} /></AdminButton> },
        ]} />
        <p className="text-xs leading-6 text-[var(--admin-muted)]">站内金额自动读取已支付订单，未扣退款与成本。外部平台未接入的成交和佣金显示未知；免费业务显示不适用。</p>
        {!data && !error && <EmptyState title="正在读取现有订单" description="无需重复登记已有业务。" />}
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
