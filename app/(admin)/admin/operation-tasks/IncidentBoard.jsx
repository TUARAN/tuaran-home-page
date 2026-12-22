'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import AdminButton from '../../components/ui/AdminButton'
import DataTable from '../../components/ui/DataTable'
import Section from '../../components/ui/Section'
import StatusPill from '../../components/ui/StatusPill'
import { reviewOperations } from '../../../../lib/admin/operationReview'

const field = 'min-w-0 rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-600'
const date = value => new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
const duration = ms => ms < 60000 ? '不足 1 分钟' : Math.floor(ms / 60000) + ' 分钟'
const average = list => list.length ? duration(list.reduce((a, b) => a + b, 0) / list.length) : '—'
const columns = [
  { key: 'executor', header: '执行者' },
  { key: 'method', header: '处置方法' },
  { key: 'count', header: '登记次数' },
  { key: 'verified', header: '后续已验收' },
  { key: 'unverified', header: '未验收或已换方法', render: r => r.count - r.verified - r.pending },
  { key: 'pending', header: '仍在等待' },
  { key: 'response', header: '平均首次响应', render: row => average(row.response) },
  { key: 'recovery', header: '平均等待成功回执', render: row => average(row.recovery) },
]

function Incident({ row, data, save, busy }) {
  const [assign, setAssign] = useState(!row.assignee)
  const start = row.last_seen + data.windowMs
  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form))
    if (await save({ action: 'record', id: row.id, ...values })) {
      form.reset()
      setAssign(false)
    }
  }
  return (
    <article className="grid gap-2 border-t border-gray-200 py-4 text-sm dark:border-gray-800">
      <div className="flex flex-wrap items-center gap-3">
        <strong>@{row.account}</strong>
        {row.receipt ? <StatusPill tone="success">已验收</StatusPill>
          : row.ended ? <StatusPill>再次离线 · 未验收</StatusPill>
          : row.heartbeat ? <StatusPill tone="info">心跳恢复 · 待成功回执</StatusPill>
          : <StatusPill tone="warning">{row.assignee ? '离线处理中' : '离线待分派'}</StatusPill>}
        <span>{row.assignee || '未分派'}</span>
        <a className="underline" href={'https://x.2aran.com/?platform=x&account=' + encodeURIComponent(row.account) + '#monitor'}>查看 X 现场 ↗</a>
      </div>
      <div className="flex flex-wrap gap-x-4 text-xs leading-6 opacity-75">
        <span>失联前心跳 {date(row.last_seen)}</span>
        <span>发现 {date(row.detected)}</span>
        {!row.ended && !row.heartbeat && <span>已离线 {duration(data.now - start)}</span>}
        {row.heartbeat && <span>恢复心跳 {date(row.heartbeat)}</span>}
        {row.receipt && <span>成功回执 {date(row.receipt)}</span>}
      </div>
      {row.actions.map(a => (
        <div key={a.id} className="break-words text-xs leading-5">
          {date(a.recorded)} · {a.method ? a.executor + ' · ' + a.method : '分派给 ' + a.executor}{a.note && ' · ' + a.note}
        </div>
      ))}
      {!row.ended && (
        <form onSubmit={submit} className="flex flex-wrap gap-2">
          <select className={field} aria-label="登记类型" value={assign ? 'assign' : 'act'} onChange={e => setAssign(e.target.value === 'assign')}>
            <option value="assign">分派</option><option value="act">登记处置</option>
          </select>
          <input className={field + ' w-36'} name="executor" aria-label="执行者" placeholder="执行者" defaultValue={row.assignee} list="executors" required maxLength={40} />
          {!assign && <input className={field} name="method" aria-label="处置方法" placeholder="处置方法" list="methods" required maxLength={60} />}
          <input className={field + ' grow'} name="note" aria-label="备注" placeholder="备注（选填）" maxLength={500} />
          <AdminButton variant="primary" disabled={busy} type="submit">{assign ? '保存分派' : '记录操作'}</AdminButton>
        </form>
      )}
    </article>
  )
}

export default function IncidentBoard() {
  const [data, setData] = useState(null)
  const [account, setAccount] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const active = useRef(false)
  const save = useCallback(async (body = { action: 'sync' }) => {
    if (active.current) return false
    active.current = true
    setBusy(true)
    try {
      const res = await fetch('/api/admin/operation-tasks', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      const result = await res.json()
      if (!res.ok) {
        setError(result.error === 'MIGRATION_REQUIRED' ? '任务表尚未初始化，请应用迁移 0168。'
          : res.status === 409 ? '任务状态已变化，请刷新核对。'
          : res.status === 400 ? '请检查执行者和处置方法。' : '无法同步，请核对登录状态和数据库连接。')
        return false
      }
      setData(result)
      setError('')
      return true
    } catch {
      setError('连接中断，请刷新核对后再操作。')
      return false
    } finally {
      active.current = false
      setBusy(false)
    }
  }, [])
  useEffect(() => {
    setAccount(new URLSearchParams(window.location.search).get('account')?.toLowerCase() || '')
    save()
    const timer = setInterval(() => { if (!document.hidden) save() }, 60000)
    return () => clearInterval(timer)
  }, [save])
  const selected = data?.accounts.find(a => a.account === account)
  const rows = (data?.incidents || []).filter(r => !selected || r.account === selected.account)
  const open = rows.filter(r => !r.ended)
  const history = rows.filter(r => r.ended)
  const recent = rows.filter(r => r.detected >= data.now - 30 * 86400000)
  const repeats = recent.length - new Set(recent.map(r => r.account)).size
  return (
    <>
      <Section title="X 账号巡检" description="心跳中断超过 5 分钟建单。恢复在线且有发现异常和最近处置之后的成功回执，才通过验收。分派仅作记录，不向插件下发指令。"
        actions={<AdminButton disabled={busy} onClick={() => save()}>{busy ? '同步中…' : '刷新巡检'}</AdminButton>}>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {data && <>
          <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
            <select className={field} aria-label="筛选 X 账号" value={selected?.account || ''} onChange={e => setAccount(e.target.value)}>
              <option value="">全部账号</option>
              {data.accounts.map(a => <option key={a.account} value={a.account}>@{a.account} · {!a.seen ? '待心跳' : data.now - a.seen > data.windowMs ? '离线' : '在线'}</option>)}
            </select>
            <strong>待办 {open.length}</strong>
            <span className="text-xs opacity-70">北京时间 {date(data.now)} · 每分钟刷新</span>
          </div>
          <datalist id="executors"><option>T3</option><option>Grokbot</option><option>站长</option></datalist>
          <datalist id="methods"><option>重开 Profile</option><option>刷新执行页</option><option>重开 ego lite</option></datalist>
          {!open.length && <p className="text-sm">当前没有待处理任务。</p>}
          {open.map(row => <Incident key={row.id} row={row} data={data} save={save} busy={busy} />)}
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer">近 30 天发现的已结束任务（{history.length}）</summary>
            {history.map(row => <Incident key={row.id} row={row} data={data} />)}
          </details>
        </>}
      </Section>
      {data && <Section title="近 30 天处置复盘"
        description={`发现 ${recent.length} 次离线，${repeats} 次为同账号再次离线${recent.length ? '（' + (100 * repeats / recent.length).toFixed(1) + '%）' : ''}。首次响应从发现算到首次处置。每单只将验收关联到最后一次处置，时间先后不能证明因果。历史汇报单列。`}>
        <DataTable columns={columns} rows={reviewOperations(recent)} rowKey={row => row.key} tableClassName="min-w-[58rem]"
          empty={<p className="text-sm">暂无处置记录。</p>} />
      </Section>}
    </>
  )
}
