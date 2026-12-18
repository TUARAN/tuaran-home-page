'use client'

import { useEffect, useState } from 'react'
import { AdminButton, AdminPage, Section, StatCard } from '../../components/ui'
import { blank, cnyOf, currencies, kinds, monthlyTotals } from '../../../../lib/admin/aiSubscriptions'

const endpoint = '/api/admin/ai-subscriptions'
const input = 'mt-1 block w-full min-w-0 rounded-lg border border-[var(--admin-line)] bg-transparent px-3 py-2 text-sm'
const localDate = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date())

async function request(options) {
  const response = await fetch(endpoint, { cache: 'no-store', ...options })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || '请重新登录后台。')
  return result
}

function cnyText(value) {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? `¥${numeric.toFixed(2)}` : ''
}

export default function Ledger() {
  const [data, setData] = useState(null)
  const [draft, edit] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const [notice, notify] = useState('')
  useEffect(() => {
    request().then(setData).catch(err => fail(err.message))
  }, [])

  const today = localDate()
  const rows = data?.rows || []
  const subscriptions = rows.filter(r => !['balance', 'history'].includes(r.kind))
    .sort((a, b) => (a.end || '9999').localeCompare(b.end || '9999'))
  const balances = rows.filter(r => r.kind === 'balance')
  const history = rows.filter(r => r.kind === 'history').sort((a, b) => b.checked.localeCompare(a.checked))
  const pending = subscriptions.filter(r => !r.end || !r.amount || !cnyOf(r) || r.kind === 'unknown')
  const totals = monthlyTotals(rows, today)
  const originalCurrencies = [...new Set(rows.map(r => r.currency).filter(c => c !== 'CNY'))]

  async function save(next) {
    setBusy(true)
    fail('')
    notify('')
    try {
      setData(await request({
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision: data.revision, rows: next }),
      }))
      edit(null)
      notify('台账已保存')
    } catch (err) {
      fail(err.message)
    } finally {
      setBusy(false)
    }
  }

  function open(row) {
    notify('')
    fail('')
    const source = row || { ...blank, checked: today }
    edit({ index: rows.indexOf(row), row: { ...blank, ...source, checked: source.checked || today } })
  }

  function update(patch) {
    edit(current => ({ ...current, row: { ...current.row, ...patch } }))
  }

  function field(key) {
    return {
      className: input,
      value: draft.row[key] ?? '',
      onChange: e => {
        const value = e.target.value
        if (key === 'amount' && draft.row.currency === 'CNY') update({ amount: value, cny: value })
        else update({ [key]: value })
      },
    }
  }

  function submit(event) {
    event.preventDefault()
    const next = [...rows]
    const row = { ...draft.row }
    if (row.currency === 'CNY' && !row.cny && row.amount) row.cny = row.amount
    next[draft.index < 0 ? next.length : draft.index] = row
    save(next)
  }

  function list(items) {
    if (!items.length) return <p className="py-4 text-sm">暂无记录</p>
    return items.map(row => {
      const days = (Date.parse(row.end) - Date.parse(today)) / 86400000
      const cny = cnyOf(row)
      const original = row.amount ? `${row.currency} ${row.amount}` : ''
      return (
        <article key={rows.indexOf(row)} className="grid gap-3 border-b border-[var(--admin-line)] py-4 last:border-0 md:grid-cols-[1fr_auto_auto] md:items-center">
          <div className="min-w-0 break-words">
            <h3 className="font-semibold">{row.name}</h3>
            <p className="mt-1 text-sm">{row.kind === 'history' ? '历史记录' : row.kind === 'balance' ? '预付余额' : kinds[row.kind] + ' · ' + (row.start || '起日待核') + ' 至 ' + (row.end || '结束日待核')}</p>
            <p className="mt-1 text-xs leading-5 opacity-75">{row.checked && row.checked + ' 记录 · '}{row.note}</p>
          </div>
          <div className="md:text-right">
            <strong className="tabular-nums">{cny ? cnyText(cny) : '折合人民币待核'}</strong>
            {original && row.currency !== 'CNY' && <p className="mt-1 text-xs opacity-70">原币记录 {original}</p>}
            {row.kind !== 'history' && days <= 7 && <p className="text-sm text-amber-700 dark:text-amber-400">
              {days < 0 ? '账期已过，请核对' : days === 0 ? '今天到期' : days + ' 天后到期'}
            </p>}
          </div>
          <AdminButton disabled={!!draft} onClick={() => open(row)} aria-label={'编辑 ' + row.name}>编辑</AdminButton>
        </article>
      )
    })
  }

  return (
    <AdminPage title="大模型订阅" description="联合套餐只记一笔。核心月费按折合人民币统计，其他币种原币金额只作记录保留；年付按 12 个月折算，余额、过期账单和未核实金额单列。"
      actions={<AdminButton variant="primary" disabled={!data || !!draft} onClick={() => open()}>新增记录</AdminButton>}>
      {error && <p role="alert" className="mb-4 text-rose-600">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!data && !error && <p>正在读取台账…</p>}
      {data && <>
        <div className="mb-5 grid gap-3 md:grid-cols-3">
          <StatCard
            label="已知月费（折合人民币）"
            value={totals.count ? cnyText(totals.cny) : '—'}
            sub={totals.missing ? `另有 ${totals.missing} 条有效订阅待折合人民币` : originalCurrencies.length ? `核心按人民币统计 · 原币留档 ${originalCurrencies.join(' / ')}` : '核心按人民币统计'}
          />
          <StatCard label="最近账期结束" value={subscriptions.find(r => r.end >= today)?.end || '—'} sub="按北京时间核对" />
          <StatCard label="待核订阅" value={pending.length} sub="缺少金额、折合人民币、计费周期或结束日" />
        </div>
        {draft && <Section title={draft.index < 0 ? '新增记录' : '编辑记录'} className="mb-5">
          <form onSubmit={submit}>
            <fieldset disabled={busy} className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <label>服务与套餐<input required maxLength={100} {...field('name')} /></label>
              <label>类型<select {...field('kind')}>{Object.entries(kinds).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label>币种<select value={draft.row.currency} onChange={e => update({ currency: e.target.value, ...(e.target.value === 'CNY' && draft.row.amount ? { cny: draft.row.amount } : {}) })} className={input}>{currencies.map(c => <option key={c}>{c}</option>)}</select></label>
              <label>{draft.row.kind === 'balance' ? '准确余额（原币）' : '每期金额（原币）'}<input type="number" min="0" max="99999999.99" step="0.01" placeholder="未知留空" {...field('amount')} /></label>
              <label>折合人民币<input type="number" min="0" max="99999999.99" step="0.01" placeholder={draft.row.currency === 'CNY' ? '留空同原币金额' : '按兑换后金额填写'} {...field('cny')} /></label>
              {draft.row.kind !== 'history' && <>
              <label>账期开始<input type="date" {...field('start')} /></label>
              <label>续费或到期<input type="date" min={draft.row.start} {...field('end')} /></label>
              </>}
              <label>记录日期<input type="date" {...field('checked')} /></label>
              <label className="col-span-full">来源与备注<textarea maxLength={600} placeholder="估算余额可写在这里，请勿填写密钥或密码。" {...field('note')} /></label>
              <p className="col-span-full text-xs leading-5 opacity-70">核心合计只看折合人民币；美元、港币、比索等原币金额只作记录保留。人民币记录可把折合人民币留空。</p>
              <div className="col-span-full flex gap-2">
                <AdminButton type="submit" variant="primary">保存</AdminButton>
                <AdminButton type="button" onClick={() => { edit(null); fail('') }}>取消</AdminButton>
                {draft.index >= 0 && <AdminButton type="button" variant="danger" onClick={() => {
                  if (window.confirm('确定移除这条记录？')) save(rows.filter((_, i) => i !== draft.index))
                }}>移除</AdminButton>}
              </div>
            </fieldset>
          </form>
        </Section>}
        <Section title="订阅账期" className="mb-5">{list(subscriptions)}</Section>
        <Section title="预付余额" description="充值记录不代表可用余额；折合人民币为主，原币保留在记录里。">{list(balances)}</Section>
        <Section title="历史记录" className="mt-5" description="按记录日期倒序排列，历史价格不计入当前月费。">{list(history)}</Section>
      </>}
    </AdminPage>
  )
}
