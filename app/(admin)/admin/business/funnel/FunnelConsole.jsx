'use client'
import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { AdminPage, AdminButton, Toolbar, DataTable, EmptyState } from '../../../components/ui'
import AdminSubnav from '../../../components/AdminSubnav'
import { BUSINESS_TABS } from '../../../../../lib/business/navigation.mjs'
const OrderFunnelChart = dynamic(() => import('./OrderFunnelChart'), { ssr: false, loading: () => <p role="status" className="py-12 text-sm">正在加载漏斗图…</p> })
const pct = n => n == null ? '—' : `${(n * 100).toFixed(1)}%`
const yuan = n => `¥${(Number(n || 0) / 100).toFixed(2)}`
const sourceLabel = r => r.recorded ? `${r.source}${r.medium ? ` · ${r.medium}` : ''}` : '未记录来源'
function AttributionSection({ attribution }) {
  if (!attribution || attribution.status !== 'connected') {
    return <EmptyState title="首次来源：未接入" description="订单来源字段尚未启用（迁移 0171 未执行）。启用后，新订单在 7 天观察期结束后出现在这里。" />
  }
  return <section className="space-y-3" aria-label="按首次来源拆分">
    <h2 className="text-base font-semibold">按首次来源拆分</h2>
    <p className="text-xs leading-6 text-[var(--admin-muted)]">同一批成熟订单按访客首次进站来源（utm 或 referrer，30 天第一方 cookie）分组。本批 {attribution.recordedOrders} 笔记录了来源；「未记录来源」是归因上线前的订单或访客禁用了 cookie，不等于直接访问。</p>
    <DataTable rows={attribution.sources} rowKey={r => `${r.source}|${r.medium}`} empty={<EmptyState title="这批订单群暂无数据" />} columns={[
      { key: 'source', header: '首次来源', render: sourceLabel }, { key: 'total', header: '创建订单' }, { key: 'paid', header: '7 天内付款' }, { key: 'rate', header: '付款率', render: r => pct(r.rate) }, { key: 'revenue', header: '已付金额', render: r => yuan(r.revenue) },
    ]} />
    {attribution.paths.length ? <DataTable rows={attribution.paths} rowKey={r => r.path} columns={[
      { key: 'path', header: '落地页（入口内容）' }, { key: 'total', header: '创建订单' }, { key: 'paid', header: '7 天内付款' }, { key: 'revenue', header: '已付金额', render: r => yuan(r.revenue) },
    ]} /> : null}
  </section>
}
const date = n => new Date(n).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' })
export default function FunnelConsole() {
  const [days, setDays] = useState(30), [data, setData] = useState(null), [error, setError] = useState(''), [refresh, setRefresh] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setData(null); setError('')
    fetch(`/api/admin/business/funnel?days=${days}`, { cache: 'no-store', signal: controller.signal }).then(async response => {
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      setData(result)
    }).catch(e => { if (e.name !== 'AbortError') setError(e.message) })
    return () => controller.abort()
  }, [days, refresh])
  const summary = data?.summary
  return <AdminPage title="转化漏斗" description="内容运营 · 从阅读到购买，先看有证据的转化">
    <div className="space-y-5">
      <AdminSubnav variant="underline" label="内容运营" items={BUSINESS_TABS} activeId="funnel" />
      <Toolbar left={<label className="text-sm">订单入组跨度 <select className="ml-2 rounded-lg border bg-[var(--admin-surface)] p-2" value={days} onChange={e => setDays(Number(e.target.value))}>{[7, 30, 90].map(d => <option key={d} value={d}>{d} 天</option>)}</select></label>} right={<AdminButton onClick={() => setRefresh(n => n + 1)}>刷新</AdminButton>} />
      <p className="text-xs leading-6 text-[var(--admin-muted)]">{data ? `创建日期：${date(data.window.start)} 至 ${date(data.window.end)}（不含结束日），北京时间。` : '正在读取订单群。'}每笔订单观察创建后 7 天，最近 7 天的新订单不参与，避免尚未观察完就判定未转化。</p>
      {error ? <p role="alert" className="text-red-600">{error}</p> : !data ? <EmptyState title="正在读取真实订单" /> : <>
        {summary.total === 0 ? <EmptyState title="这批订单群暂无数据" description="可以扩大入组跨度；无订单不代表付款率为零。" /> : <section className="rounded-xl border border-[var(--admin-line)] bg-[var(--admin-surface)] p-4 sm:p-6" aria-label="七日订单付款漏斗">
          <h2 className="text-base font-semibold">从下单到付款</h2>
          <p className="mt-1 text-xs text-[var(--admin-muted)]">同一批订单 · 创建后 7 天内的付款结果</p>
          <div className="grid items-center gap-6 lg:grid-cols-[2fr_1fr]">
            <figure className="min-w-0">
              <OrderFunnelChart total={summary.total} paid={summary.paid} />
              <figcaption className="text-xs leading-6 text-[var(--admin-muted)]">各阶段入口宽度对应订单数量；按订单计数，非去重用户数。</figcaption>
            </figure>
            <dl className="space-y-5 border-t border-[var(--admin-line)] pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div><dt className="text-sm text-[var(--admin-muted)]">七日付款率</dt><dd className="mt-2 text-4xl font-semibold tabular-nums">{pct(summary.rate)}</dd><dd className="mt-2 text-sm">创建 {summary.total} 笔 → 付款 {summary.paid} 笔</dd></div>
              <div><dt className="text-sm text-[var(--admin-muted)]">七日未转化</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{summary.unpaid} 笔</dd><dd className="mt-1 text-xs text-[var(--admin-muted)]">可能后续付款，不等于永久流失</dd></div>
              <div><dt className="text-sm text-[var(--admin-muted)]">观察内已付金额</dt><dd className="mt-1 text-xl font-semibold tabular-nums">¥{(summary.revenue / 100).toFixed(2)}</dd></div>
            </dl>
          </div>
        </section>}
        <DataTable rows={data.products} rowKey={r => r.resourceKey} empty={<EmptyState title="这批订单群暂无数据" description="可以扩大入组跨度；无订单不代表付款率为零。" />} columns={[
          { key: 'resourceKey', header: '商品 / 资源标识' }, { key: 'total', header: '创建订单' }, { key: 'paid', header: '7 天内付款' }, { key: 'unpaid', header: '7 天未转化' }, { key: 'rate', header: '付款率', render: r => pct(r.rate) }, { key: 'invalidPaid', header: '付款时间异常' },
        ]} />
        <AttributionSection attribution={data.attribution} />
        <div className="border-l-2 border-[var(--admin-ink)] pl-4 text-sm leading-7"><strong>当前研判</strong><p>{summary.total === 0 ? '当前订单群没有样本，先扩大时间范围，不能据此判断产品无需求。' : summary.unpaid > 0 ? `这批订单中有 ${summary.unpaid} 笔未在 7 天内完成付款。先核对未付订单是否为测试、重复尝试或支付失败，再检查价格说明与购买理由；现有记录不能直接证明价格过高。` : '当前订单群均在观察期内付款。仍需结合样本量和后续订单验证，不能直接推断流量扩大后表现不变。'}</p></div>
      </>}
      <DataTable rowKey={r => r.stage} rows={[
        { stage: '访问 → 有效阅读', state: '已有阅读统计', gap: '未与订单按同一访客串联', action: '查看内容统计', href: '/admin/content-weekly' },
        { stage: '首次来源 → 创建订单', state: data?.attribution?.status === 'connected' ? '已接入 · 订单级' : '未接入', gap: '首次触达口径，不合并匿名与登录身份', action: '分发任务台', href: '/admin/distribution' },
        { stage: '有效阅读 → 商品查看 / 咨询', state: '尚未接通', gap: '需要商品曝光与入口点击事件', action: '查看业务现状', href: '/admin/business/status' },
        { stage: '创建订单 → 支付成功', state: '已接入 · 订单级', gap: '按订单号计数，非去重购买人数', action: '查看订单', href: '/admin/pay' },
        { stage: '支付 → 交付 → 复购', state: '未形成统一漏斗', gap: '需统一履约及稳定买家身份', action: '查看支付与交付', href: '/admin/pay' },
        { stage: '代理外跳 → 平台成交', state: '未接入成交回传', gap: '外跳不能视为付款', action: '代理平台', href: 'https://xiaoyaoshijie.com/join' },
      ]} columns={[{ key: 'stage', header: '完整链路' }, { key: 'state', header: '覆盖情况' }, { key: 'gap', header: '数据缺口' }, { key: 'action', header: '查看', render: r => <AdminButton size="sm" href={r.href}>{r.action}</AdminButton> }]} />
      <details className="text-xs leading-6 text-[var(--admin-muted)]"><summary className="cursor-pointer">统计口径</summary><p>读取 paid_orders，按唯一订单计数；status=paid 且付款时间在创建后 7 天内视为转化。七日未转化可包含稍后付款，不等于永久流失。尚未可靠识别站长测试或同一买家的重复下单，因此不能当作真实用户转化率。首次来源取访客第一次进站时的 utm 参数或 referrer，30 天内不覆盖；分发回链带 utm_source=平台 id。金额未扣退款；付款时间异常不计入分子。注册、签到、燃币和免费社群不是购买必经阶段。</p></details>
    </div>
  </AdminPage>
}
