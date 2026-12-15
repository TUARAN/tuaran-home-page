'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AdminPage, Section, StatCard } from '../../components/ui'
import { BUSINESSES, STATUSES, summarize } from '../../../../lib/business/ledger.mjs'
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)
const blank = () => ({ business: 'agency', title: '', reference: '', date: today(), status: 'pending', delivery: 'todo', revenue: '0', cost: '0', hours: '0', notes: '' })
const money = n => `¥${(n / 100).toFixed(2)}`
const inputClass = 'w-full rounded-lg border border-gray-300 bg-transparent p-2 dark:border-gray-600'
export default function BusinessConsole() {
  const [records, setRecords] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState(blank)
  const [month, setMonth] = useState(today().slice(0, 7))
  const [tab, setTab] = useState('overview')
  const [paid, setPaid] = useState(null)
  async function load() {
    try {
      const response = await fetch('/api/admin/business', { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      setRecords(data.records); setError('')
    } catch (e) { setError(e.message) }
  }
  useEffect(() => {
    load()
    fetch('/api/admin/pay/orders?limit=1', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(data => setPaid(data?.summary ?? null)).catch(() => setPaid(null))
  }, [])
  async function save(e) {
    e.preventDefault(); setBusy(true); setMessage('')
    try {
      const response = await fetch('/api/admin/business', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      setForm(blank()); setMessage('已保存'); await load()
    } catch (e) { setMessage(e.message) } finally { setBusy(false) }
  }
  const stats = summarize(records || [], month)
  const edit = row => { setForm({ ...row, revenue: String(row.revenue / 100), cost: String(row.cost / 100), hours: String(row.hours / 100) }); setTab('ledger') }
  const rows = (records || []).filter(r => tab === 'todo' ? r.delivery === 'todo' && r.status !== 'cancelled' : r.date.startsWith(month))
  return <AdminPage title="经营中心" description="2027 · 管好每笔收入、结算与交付">
    <nav className="flex flex-wrap gap-3 py-4" aria-label="经营导航">
      {[['overview', '经营概览'], ['ledger', '业务台账'], ['todo', '交付待办'], ['guide', '市场化分析与迭代']].map(([id, label]) => <button key={id} onClick={() => setTab(id)} className={`rounded-lg border px-4 py-2 ${tab === id ? 'bg-gray-900 text-white' : ''}`} aria-pressed={tab === id}>{label}</button>)}
      <Link className="p-2 underline" href="/admin/pay">支付、内容定价与图书发货 →</Link>
    </nav>
    {error && <p role="alert" className="p-3 text-red-600">{error} <button onClick={load} className="underline">重试</button></p>}
    <label className="block py-3">统计月份 <input aria-label="统计月份" type="month" value={month} onChange={e => setMonth(e.target.value)} className="rounded border bg-transparent p-2" /></label>
    {tab === 'overview' && <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[['已确认收入', money(stats.revenue)], ['直接成本', money(stats.cost)], ['待结算', money(stats.outstanding)], ['待交付（全部月份）', stats.todo]].map(([label, value]) => <StatCard key={label} label={label} value={records ? value : '未知'} />)}</div>
      <Section title="经营口径"><p>以上为所选月份手工台账，仅计待结算和已结算记录；待确认、取消记录不计收益。日期为业务归属日，已结算代表整笔到账。金额统一为人民币。</p><p className="mt-3">贡献收益：{records ? money(stats.revenue - stats.cost) : '未知'}；每小时贡献收益：{records && stats.hours > 0 ? money((stats.revenue - stats.cost) / (stats.hours / 100)) : '工时不足，暂不计算'}。未计固定费用与税费，不代表净利润。</p></Section>
      <Section title="站内支付 · 独立口径"><p>累计已支付金额：{paid ? money(paid.revenueFen) : '未知'}；累计已支付订单：{paid?.paid ?? '未知'}。来自现有支付系统，未扣退款与成本，不与手工台账相加。</p><Link className="underline" href="/admin/pay">查看订单、文章定价与签名书交付</Link></Section>
      <Section title="产品与渠道"><div className="grid gap-3 sm:grid-cols-2">{['代理推广：登记确认佣金或销售差价及售后成本', '图书与付费文章：使用已有支付管理', '一对一咨询：记录报价、交付和全部服务工时', '博主联盟：先登记合作项目，再确定收费产品', '免费社群：记录维护成本，收入保持为零'].map(text => <p key={text} className="rounded-lg border p-4">{text}</p>)}</div><a href="https://xiaoyaoshijie.com/" target="_blank" rel="noreferrer" className="mt-4 inline-block underline">打开代理平台 ↗</a></Section>
    </>}
    {tab === 'ledger' && <Section title={form.id ? '编辑业务记录' : '登记业务记录'}><p className="mb-4">只登记外部业务；站内支付订单在支付管理中维护。代理收入填写确认佣金；差价模式填写扣除采购后的差价，避免重复扣成本。待确认时可填估算金额。</p><form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
      <label>业务<select className={inputClass} value={form.business} onChange={e => setForm({ ...form, business: e.target.value })}>{Object.entries(BUSINESSES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label>结算状态<select className={inputClass} value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>{Object.entries(STATUSES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      {[['title', '业务 / 客户简称', 'text'], ['reference', '唯一凭据号（订单 / 结算单号）', 'text'], ['date', '业务归属日期', 'date'], ['revenue', '收入 / 佣金（元）', 'number'], ['cost', '其他直接成本（元）', 'number'], ['hours', '售前、交付、售后合计工时', 'number']].map(([key, label, type]) => <label key={key}>{label}<input required className={inputClass} type={type} min={type === 'number' ? 0 : undefined} step={type === 'number' ? '0.01' : undefined} value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} /></label>)}
      <label>交付状态<select className={inputClass} value={form.delivery} onChange={e => setForm({ ...form, delivery: e.target.value })}><option value="todo">待处理</option><option value="done">已完成 / 无需交付</option></select></label>
      <label>需求、下一步、结算依据<textarea maxLength={2000} className={inputClass} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></label>
      <div className="flex gap-4"><button disabled={busy || !records} className="rounded bg-gray-900 px-4 py-2 text-white">{busy ? '保存中…' : '保存'}</button><button type="button" onClick={() => setForm(blank())}>取消编辑</button></div><p role="status">{message}</p>
    </form></Section>}
    {['ledger', 'todo'].includes(tab) && <Section title={tab === 'todo' ? '全部未完成交付' : '当月记录'}>{records === null ? <p>数据未加载。</p> : rows.length === 0 ? <p>暂无记录。</p> : <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr>{['日期 / 业务', '事项 / 凭据', '收入 / 成本', '结算 / 交付', '操作'].map(h => <th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{rows.map(row => <tr key={row.id} className="border-t"><td className="p-3">{row.date}<br />{BUSINESSES[row.business]}</td><td className="p-3">{row.title}<br />{row.reference}<p className="max-w-sm whitespace-pre-wrap text-sm">{row.notes}</p></td><td className="p-3">{money(row.revenue)} / {money(row.cost)}</td><td className="p-3">{STATUSES[row.status]} / {row.delivery === 'todo' ? '待处理' : '完成'}</td><td className="p-3"><button className="underline" onClick={() => edit(row)}>编辑</button></td></tr>)}</tbody></table></div>}</Section>}
    {tab === 'guide' && <Section title="每周一次经营复盘"><ol className="list-inside list-decimal space-y-3"><li>核对外部结算凭据、收入、成本和未完成交付。</li><li>找出一项可改善的问题：结算慢、售后多或交付工时过高。</li><li>记录假设、修改内容、基线、观察周期和判断标准。</li><li>结合成交证据与样本量决定保留、调整或撤回。</li></ol><p className="mt-4">当前尚未接入平台成交回传和渠道归因，转化率、复购率均为未知。下一阶段接入来源追踪及经营实验记录；不根据点击量自动判定成交或调整价格。</p></Section>}
  </AdminPage>
}
