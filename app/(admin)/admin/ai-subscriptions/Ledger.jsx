'use client'

import { useEffect, useState } from 'react'
import { AdminPage, Section, StatCard } from '../../components/ui'
import { cnyOf, kinds, monthlyTotals, renewalWindow } from '../../../../lib/admin/aiSubscriptions'

const endpoint = '/api/admin/ai-subscriptions'
const localDate = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date())

async function request() {
  const response = await fetch(endpoint, { cache: 'no-store' })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || '请重新登录后台。')
  return result
}

function cnyText(value) {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? `¥${Math.round(numeric)}` : ''
}

export default function Ledger() {
  const [data, setData] = useState(null)
  const [error, fail] = useState('')
  useEffect(() => {
    request().then(setData).catch(err => fail(err.message))
  }, [])

  const [today, setToday] = useState(localDate)
  useEffect(() => {
    const update = () => setToday(localDate())
    const timer = setInterval(update, 60000)
    window.addEventListener('focus', update)
    return () => { clearInterval(timer); window.removeEventListener('focus', update) }
  }, [])
  const rows = data?.rows || []
  const subscriptions = rows.filter(r => !['balance', 'history'].includes(r.kind))
    .sort((a, b) => (a.end || '9999').localeCompare(b.end || '9999'))
  const balances = rows.filter(r => r.kind === 'balance')
  const history = rows.filter(r => r.kind === 'history').sort((a, b) => b.checked.localeCompare(a.checked))
  const pending = subscriptions.filter(r => !r.end || !r.amount || !cnyOf(r) || r.kind === 'unknown')
  const renewals = renewalWindow(rows, today)
  const totals = monthlyTotals(rows, today)
  function list(items) {
    if (!items.length) return <p className="py-4 text-sm">暂无记录</p>
    return items.map(row => {
      const days = (Date.parse(row.end) - Date.parse(today)) / 86400000
      const cny = cnyOf(row)
      const original = row.amount ? `${row.currency} ${row.amount}` : ''
      return (
        <article key={rows.indexOf(row)} className="grid gap-3 border-b border-[var(--admin-line)] py-4 last:border-0 md:grid-cols-[1fr_auto] md:items-center">
          <div className="min-w-0 break-words">
            <h3 className="font-semibold">{row.name}</h3>
            <p className="mt-1 text-sm">{row.kind === 'history' ? '历史记录' : row.kind === 'balance' ? '预付余额' : kinds[row.kind] + ' · ' + (!row.start && !row.end ? '账期待核' : (row.start || '起日待核') + ' 至 ' + (row.end || '结束日待核'))}</p>
            <p className="mt-1 text-xs leading-5 opacity-75">{[row.checked && row.checked + ' 记录', row.note].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="md:text-right">
            <strong className="tabular-nums">{cny ? (row.currency === 'CNY' ? '' : '约 ') + cnyText(cny) : row.amount ? '折合人民币待核' : '金额待核'}</strong>
            {original && row.currency !== 'CNY' && <p className="mt-1 text-xs opacity-70">原币记录 {original}</p>}
            {row.kind !== 'history' && days <= 7 && <p className="text-sm text-amber-700 dark:text-amber-400">
              {days < 0 ? '账期已过，请核对' : days === 0 ? '今天到期' : days + ' 天后到期'}
            </p>}
          </div>
        </article>
      )
    })
  }

  return (
    <AdminPage title="大模型订阅" description="外币按 2026 年 12 月 22 日欧洲央行参考汇率估算，人民币四舍五入到元。年付按 12 个月分摊，联合套餐只计一次。">
      {error && <p role="alert" className="mb-4 text-rose-600">{error}</p>}
      {!data && !error && <p>正在读取台账…</p>}
      {data && <>
        <div className="mb-5 grid gap-3 md:grid-cols-3">
          <StatCard
            label="已知月费（折合人民币）"
            value={totals.count ? cnyText(totals.cny) : '—'}
            sub={totals.missing ? `另有 ${totals.missing} 条有效订阅待折合人民币` : '不含已过期订阅、预付余额和历史记录'}
          />
          <StatCard label="最近账期结束" value={subscriptions.find(r => r.end >= today)?.end || '—'} sub="按北京时间核对" />
          <StatCard label="待核订阅" value={pending.length} sub="缺少金额、折合人民币、计费周期或结束日" />
        </div>
        {renewals.length > 0 && (
          <Section title="七天内到期" description="按北京时间列出今日至第七天结束的月付和年付账期。请核对是否续费，账期结束不代表一定扣款。" className="mb-5">
            {renewals.map(({ row, days, index }) => (
              <div key={index} className="flex flex-wrap justify-between gap-2 border-b py-2 text-sm">
                <strong>{row.name}</strong>
                <span>{row.end} · {days === 0 ? '今天到期' : days + ' 天后到期'}</span>
              </div>
            ))}
          </Section>
        )}
        <Section title="订阅账期" className="mb-5">{list(subscriptions)}</Section>
        <Section title="预付余额" description="充值记录不代表可用余额；折合人民币为主，原币保留在记录里。">{list(balances)}</Section>
        <Section title="历史记录" className="mt-5" description="按记录日期倒序排列，历史价格不计入当前月费。">{list(history)}</Section>
      </>}
    </AdminPage>
  )
}
