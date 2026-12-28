'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { durations, sessionEnd } from '../../../../lib/ai/resetTasks.mjs'

const panel = 'rounded-2xl border border-stone-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900'
const input = 'mt-2 block w-full rounded-xl border border-stone-300 bg-transparent p-3 text-base dark:border-gray-600 dark:bg-gray-900'
const button = 'rounded-xl bg-[#224737] px-4 py-2 text-sm font-semibold text-white hover:bg-[#305d49] disabled:opacity-50 dark:bg-lime-200 dark:text-gray-950'
const muted = 'text-sm text-stone-600 dark:text-gray-400'
const login = '/login?returnTo=/codex-reset/market'
const labels = { open: '待接单', claimed: '进行中', submitted: '待验收', accepted: '已验收', cancelled: '已撤销', expired: '已超时' }
const tabs = ['任务大厅', '我的订单', '发布任务']
const time = ms => new Date(ms).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const state = (task, now) => ['open', 'claimed'].includes(task.status) && task.deadline <= now ? 'expired' : task.status

async function request(data) {
  const res = await fetch('/api/reset-tasks', data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } : { cache: 'no-store' })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error)
  return body
}

function Publish({ send, busy }) {
  return <form className={panel + ' grid gap-5'} onSubmit={event => {
    event.preventDefault()
    const { title, criteria, budget, hours } = Object.fromEntries(new FormData(event.currentTarget))
    send({ action: 'create', title, criteria, budget: Number(budget), hours: Number(hours) })
  }}>
    <label>任务标题<input className={input} name="title" required maxLength={60} placeholder="给开源项目的日期函数补测试" /></label>
    <label>任务说明与验收标准<textarea className={input} name="criteria" required maxLength={1200} rows={5} placeholder="写清公开资料地址、交付格式和通过条件，例如覆盖闰年和跨时区场景，附测试结果。" /></label>
    <div className="grid grid-cols-2 gap-4">
      <label>预算（元）<input className={input} name="budget" type="number" min="1" max="99999" required /></label>
      <label>发布后截止<select name="hours" defaultValue="24" className={input}>{durations.map(h => <option key={h} value={h}>{h} 小时</option>)}</select></label>
    </div>
    <p className={muted}>标题和说明将公开。仅发布有权分享的材料，请勿填写密钥、个人信息，或交易账号与调用额度。有人接单后无法撤销。</p>
    <button className={button} disabled={busy}>公开发布</button>
  </form>
}

function Order({ task, now, signedIn, send, busy }) {
  const status = state(task, now)
  const { id, mine } = task
  function action(name, label) {
    return <button type="button" disabled={busy} className={button} onClick={() => {
      if (window.confirm('确认' + label + '「' + task.title + '」？')) send({ action: name, id })
    }}>{label}</button>
  }
  return <article className={panel + ' space-y-3 break-words'}>
    <div className="flex items-start justify-between gap-3">
      <h2 className="min-w-0 text-lg font-semibold">{task.title}</h2>
      <strong className="shrink-0 text-xl tabular-nums text-emerald-800 dark:text-lime-200">¥{task.budget}</strong>
    </div>
    <p className="whitespace-pre-wrap text-sm leading-6">{task.criteria}</p>
    <div className={muted}>{mine ? '我发布的 · ' : ''}{labels[status]} · {time(task.deadline)} 截止（北京时间）</div>
    {task.delivery && <div className="whitespace-pre-wrap rounded-xl bg-stone-100 p-4 text-sm dark:bg-gray-800"><b className="mb-2 block">交付成果 · 仅双方可见</b>{task.delivery}</div>}
    {status === 'open' && (!signedIn ? <Link className="inline-block underline" href={login}>登录接单</Link> : mine ? action('cancel', '撤销任务') : action('claim', '接单'))}
    {status === 'claimed' && !mine && <form onSubmit={e => {
      e.preventDefault()
      send({ id, action: 'submit', delivery: new FormData(e.currentTarget).get('delivery') })
    }}>
      <label>交付说明或成果链接<textarea required name="delivery" className={input} maxLength={4000} rows={4} placeholder="请核对成果和链接访问权限，提交后不可修改。" /></label>
      <div className="mt-3 flex justify-between"><button disabled={busy} className={button}>提交验收</button>{action('release', '退回大厅')}</div>
    </form>}
    {status === 'submitted' && !!mine && action('accept', '验收通过')}
  </article>
}

export default function Market() {
  const [data, setData] = useState(null)
  const [tab, setTab] = useState(0)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [now, setNow] = useState(0)
  const [events, setEvents] = useState(null)
  const [minimum, setMinimum] = useState('')
  const [urgent, setUrgent] = useState(false)
  const [until, setUntil] = useState(0)
  const [preferenceNote, setPreferenceNote] = useState('')
  const [query, setQuery] = useState('')

  async function send(change) {
    setBusy(true)
    setError('')
    try {
      if (change) {
        await request(change)
        setTab(change.action === 'release' ? 0 : 1)
        setData(null)
      }
      setData(await request())
      setNow(Date.now())
    } catch (err) {
      setError(err.message || '加载失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    send()
    try {
      const prefs = JSON.parse(localStorage.getItem('reset-market-prefs') || '{}')
      if (Number.isFinite(prefs.until)) setUntil(prefs.until)
      if (typeof prefs.minimum === 'string') setMinimum(prefs.minimum)
      if (typeof prefs.query === 'string') setQuery(prefs.query)
    } catch { /* Storage may be disabled. */ }
    function sync() {
      fetch('/api/codex-resets').then(r => r.json()).then(body =>
        setEvents(body.source === 'live' ? body.snapshot.events : null)
      ).catch(() => setEvents(null))
    }
    sync()
    setNow(Date.now())
    const clock = setInterval(() => setNow(Date.now()), 30000)
    const refresh = setInterval(sync, 600000)
    return () => { clearInterval(clock); clearInterval(refresh) }
  }, [])

  function savePreferences(hours) {
    const finish = hours ? Date.now() + hours * 3600000 : 0
    setUntil(finish)
    try {
      localStorage.setItem('reset-market-prefs', JSON.stringify({ until: finish, minimum, query }))
      setPreferenceNote('已在本机保存本次空闲时间、关键词和最低预算。')
    } catch {
      setPreferenceNote('浏览器未允许保存，仅本次生效。')
    }
  }

  const end = sessionEnd(events || [], now)
  const cutoff = end || now + 86400000
  const tasks = tab === 1 ? data?.orders : data?.board.filter(t =>
    t.deadline > now && (until <= now || t.deadline <= until) && (!urgent || t.deadline <= cutoff) && t.budget >= Number(minimum) &&
    (t.title + ' ' + t.criteria).toLowerCase().includes(query.trim().toLowerCase()))
  const accepted = data?.orders.filter(t => !t.mine && t.status === 'accepted') || []

  return <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 text-stone-900 dark:text-gray-100 sm:py-10">
    <Link className={muted} href="/codex-reset">← Codex 重置日历</Link>
    <header className="rounded-3xl bg-[#193c30] p-6 text-white sm:p-9">
      <div className="text-sm font-medium text-[#daf99e]">{end ? '重置专场 · 北京时间 ' + time(end) + ' 结束' : events ? '日常接单 · 可提前发布任务' : '日常接单 · 暂未获取实时重置记录'}</div>
      <h1 className="my-3 font-serif text-3xl font-bold sm:text-4xl">帮我用重置</h1>
      <p>有项目要赶，就把任务发出来。有空闲时间，就挑一单做。</p>
      <div className="mt-6 flex gap-3">
        <button className="rounded-xl bg-[#daf99e] px-5 py-3 font-semibold text-[#193c30]" onClick={() => setTab(2)}>我要发单</button>
        <button className="rounded-xl border border-white/40 px-5 py-3" onClick={() => { setTab(0); document.getElementById('board').scrollIntoView() }}>我要接单 ↓</button>
      </div>
    </header>
    <p className={muted}>公开确认直接重置后开场 24 小时，个人额度以账号为准。预算仅供双方协商，平台不收付款、不托管资金。</p>
    <details className={panel}>
      <summary className="cursor-pointer font-medium">用本地 Codex 挑任务 · 下载 Skill</summary>
      <p className="my-3 break-all text-sm leading-6">将 <a className="underline" href="/skills/reset-market/SKILL.md" download>SKILL.md</a> 保存到 ~/.codex/skills/reset-market/SKILL.md，重启 Codex 后输入「用 $reset-market 找两小时内能完成的文档任务」。接单和交付在网页确认。请勿运行陌生脚本或提供登录凭证。</p>
    </details>
    <nav id="board" className="flex scroll-mt-24 items-center gap-3 border-b border-stone-300 text-sm sm:gap-6">
      {tabs.map((name, i) => <button key={name} aria-pressed={tab === i} className={'py-3 ' + (tab === i ? 'border-b-2 border-current font-bold' : muted)} onClick={() => setTab(i)}>{name}</button>)}
      <button disabled={busy} className="ml-auto" onClick={() => send()}>{busy ? '同步中' : '刷新 ↻'}</button>
    </nav>
    {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
    {data && (tab !== 0 && !data.signedIn ? <Link className={button + ' inline-block'} href={login}>登录后{tabs[tab]}</Link> :
      tab === 2 ? <Publish send={send} busy={busy} /> : <>
        {tab === 0 ? <div className="grid grid-cols-2 items-center gap-3 sm:grid-cols-3">
          <input aria-label="搜索任务" className={input} placeholder="搜索任务" value={query} onChange={e => setQuery(e.target.value)} />
          <input aria-label="最低预算" className={input} placeholder="最低预算 ¥" type="number" min="0" value={minimum} onChange={e => setMinimum(e.target.value)} />
          <label className="col-span-2 text-sm sm:col-span-1"><input type="checkbox" checked={urgent} onChange={e => setUrgent(e.target.checked)} /> {end ? '本场结束前截止' : '24 小时内截止'}</label>
        </div> : <p className={muted}>优先显示进行中的订单，最多 200 单 · 列表内接单已验收 {accepted.length} 单，预算合计 ¥{accepted.reduce((sum, t) => sum + t.budget, 0)}，不代表实收。</p>}
        {tab === 0 && <details className={panel}>
          <summary className="cursor-pointer text-sm font-semibold">{until > now ? '空闲至 ' + time(until) + '（北京时间）· 调整偏好' : '保存接单偏好与空闲时间'}</summary>
          <p className={muted + ' my-3'}>仅在本机记录，设置时长后只显示时段内到期的任务，时间到后恢复全部。请自行评估工作量，系统不会自动接单。</p>
          <div className="flex flex-wrap gap-2">{[1, 2, 4, 8, 0].map(h => <button key={h} className={button} onClick={() => savePreferences(h)}>{h ? h + ' 小时' : '不限时'}</button>)}</div>
          <p className={muted + ' mt-2'} role="status">{preferenceNote}</p>
        </details>}
        {tab === 0 && <p className={muted}>按截止时间排列，最多展示前 100 单 · 当前匹配 {tasks.length} 单</p>}
        {!tasks.length && <div className={panel}>{tab ? '暂无订单。接单或发单后可在这里查看进度。' : data.board.length ? '没有匹配的任务，请调整筛选或刷新。' : '大厅暂时没有任务。可以先发布一单，写清交付时间和验收要求。'}</div>}
        {tasks.map(task => <Order key={task.id} {...{ task, now, signedIn: data.signedIn, send, busy }} />)}
      </>)}
  </main>
}
