'use client'

import { useCallback, useEffect, useState } from 'react'

import { AdminPage } from '../../components/ui'

const INPUT = 'rounded-lg border border-[#caccc0] bg-white px-3 py-2 text-sm outline-none focus:border-[#a37b3c] dark:border-[#2d3744] dark:bg-[#0f141d] dark:text-gray-100'
const BTN_PRIMARY = 'rounded-lg bg-[#15140f] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#323029] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gray-100 dark:text-[#10161f] dark:hover:bg-white'
const BTN = 'rounded-lg border border-[#caccc0] bg-white px-3 py-1.5 text-xs font-medium text-[#53554d] hover:bg-[#edefe7] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#2d3744] dark:bg-[#10161f] dark:text-gray-300 dark:hover:bg-[#151c25]'

async function safeJson(res) {
  try {
    return await res.json()
  } catch {
    return null
  }
}

function formatTime(value) {
  if (!value) return '—'
  const date = new Date(Number(value))
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  })
}

// datetime-local 的值按浏览器本地时区解析，转成毫秒时间戳再提交。
function localInputToMs(value) {
  if (!value) return null
  const ms = new Date(value).getTime()
  return Number.isFinite(ms) ? ms : NaN
}

function msToLocalInput(ms) {
  if (!ms) return ''
  const d = new Date(Number(ms))
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function postAction(payload) {
  const res = await fetch('/api/admin/content-maintenance', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await safeJson(res)
  if (!res.ok) throw new Error(data?.message || data?.error || `HTTP_${res.status}`)
  return data
}

function StatusBadge({ item }) {
  if (!item.active) {
    return <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200">已到期上架</span>
  }
  if (item.restoreAt) {
    return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">定时上架</span>
  }
  return <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-200">下架中</span>
}

function Row({ item, pending, onSchedule, onRestore }) {
  const [restoreInput, setRestoreInput] = useState(msToLocalInput(item.restoreAt))
  useEffect(() => setRestoreInput(msToLocalInput(item.restoreAt)), [item.restoreAt])

  return (
    <tr className="border-t border-[#e4e5dc] align-top dark:border-[#1f2731]">
      <td className="px-3 py-2">
        {item.title ? (
          <p className="text-sm font-semibold text-[#15140f] dark:text-gray-100">{item.title}</p>
        ) : (
          <p className="text-sm font-medium text-[#6b6d63] dark:text-gray-400">（无标题记录，见路径）</p>
        )}
        <a href={item.path} target="_blank" rel="noreferrer" className="mt-1 block break-all font-mono text-xs text-[#53554d] underline-offset-2 hover:underline dark:text-gray-400">{item.path}</a>
        {item.note ? <p className="mt-1 text-xs text-[#6b6d63] dark:text-gray-400">{item.note}</p> : null}
        {item.inStaticList ? <p className="mt-1 text-xs text-[#8a7a55]">在静态清单内：sitemap / RSS 等构建期产物仍会隐藏，彻底恢复需同步删除代码清单</p> : null}
      </td>
      <td className="whitespace-nowrap px-3 py-2"><StatusBadge item={item} /></td>
      <td className="px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="datetime-local"
            value={restoreInput}
            onChange={(e) => setRestoreInput(e.target.value)}
            className={`${INPUT} py-1 text-xs`}
          />
          <button type="button" className={BTN} disabled={pending} onClick={() => onSchedule(item.path, restoreInput)}>保存</button>
          {item.restoreAt ? (
            <button type="button" className={BTN} disabled={pending} onClick={() => onSchedule(item.path, '')}>取消定时</button>
          ) : null}
        </div>
        <p className="mt-1 text-xs text-[#6b6d63] dark:text-gray-400">当前：{item.restoreAt ? formatTime(item.restoreAt) : '一直下架'}</p>
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-xs text-[#6b6d63] dark:text-gray-400">{formatTime(item.updatedAt)}</td>
      <td className="whitespace-nowrap px-3 py-2">
        <button type="button" className={BTN} disabled={pending} onClick={() => onRestore(item.path)}>
          {item.active ? '立即恢复' : '清除记录'}
        </button>
      </td>
    </tr>
  )
}

export default function ContentMaintenanceConsole() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [pendingPath, setPendingPath] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [path, setPath] = useState('')
  const [note, setNote] = useState('')
  const [restoreAt, setRestoreAt] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const res = await fetch('/api/admin/content-maintenance', { cache: 'no-store', credentials: 'same-origin' })
      const data = await safeJson(res)
      if (!res.ok) throw new Error(data?.message || data?.error || `HTTP_${res.status}`)
      setItems(data.items || [])
    } catch (err) {
      setError(err.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function run(key, payload, successText) {
    setPendingPath(key)
    setError('')
    setNotice('')
    try {
      await postAction(payload)
      setNotice(`${successText}，前台最多 30 秒内生效。`)
      await load()
      return true
    } catch (err) {
      setError(err.message || '操作失败')
      return false
    } finally {
      setPendingPath('')
    }
  }

  async function handleAdd(e) {
    e.preventDefault()
    const ms = localInputToMs(restoreAt)
    if (Number.isNaN(ms)) return setError('恢复时间格式不对。')
    const ok = await run('__add__', { action: 'add', path, note, restoreAt: ms }, '已下架')
    if (ok) {
      setPath('')
      setNote('')
      setRestoreAt('')
    }
  }

  function handleSchedule(target, value) {
    const ms = localInputToMs(value)
    if (Number.isNaN(ms)) return setError('恢复时间格式不对。')
    return run(target, { action: 'schedule', path: target, restoreAt: ms }, ms ? '已设置定时上架' : '已取消定时，保持下架')
  }

  function handleRestore(target) {
    if (!window.confirm(`确认恢复上架？\n${target}`)) return
    return run(target, { action: 'restore', path: target }, '已恢复上架')
  }

  const activeCount = items.filter((item) => item.active).length
  const scheduledCount = items.filter((item) => item.active && item.restoreAt).length

  return (
    <AdminPage
      title="内容下架"
      description="命中的路径只显示「信息维护更新中」，不进任何公开列表、首页推荐与搜索。过了恢复时间自动上架，无需定时任务。"
    >
      {error ? (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200">{error}</div>
      ) : null}
      {notice ? (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">{notice}</div>
      ) : null}

      <section className="mb-5 grid gap-3 sm:grid-cols-3">
        {[['下架中', activeCount], ['其中定时上架', scheduledCount], ['记录总数', items.length]].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-[#d5d7cd] bg-white/70 p-4 dark:border-[#252e39] dark:bg-[#10161f]">
            <p className="text-xs text-[#6b6d63] dark:text-gray-400">{label}</p>
            <p className="mt-1 text-2xl font-semibold text-[#15140f] dark:text-gray-100">{value}</p>
          </div>
        ))}
      </section>

      <form onSubmit={handleAdd} className="mb-5 rounded-xl border border-[#d5d7cd] bg-white/70 p-4 dark:border-[#252e39] dark:bg-[#10161f]">
        <h2 className="mb-3 text-sm font-semibold text-[#15140f] dark:text-gray-100">下架内容</h2>
        <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_220px_220px_auto]">
          <input value={path} onChange={(e) => setPath(e.target.value)} placeholder="站内路径或链接，如 /articles/research/topics/xxx" className={INPUT} required />
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="备注（仅后台可见）" maxLength={200} className={INPUT} />
          <input type="datetime-local" value={restoreAt} onChange={(e) => setRestoreAt(e.target.value)} title="定时上架时间，留空表示一直下架" className={INPUT} />
          <button type="submit" className={BTN_PRIMARY} disabled={pendingPath === '__add__' || !path.trim()}>下架</button>
        </div>
        <p className="mt-2 text-xs text-[#6b6d63] dark:text-gray-400">恢复时间留空表示一直下架。已登记的路径再提交一次会覆盖备注和恢复时间。</p>
      </form>

      <div className="overflow-x-auto rounded-xl border border-[#d5d7cd] dark:border-[#252e39]">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-[#f3f4ee] text-xs text-[#6b6d63] dark:bg-[#121922] dark:text-gray-400">
            <tr>
              <th className="px-3 py-2 font-medium">标题 / 路径</th>
              <th className="px-3 py-2 font-medium">状态</th>
              <th className="px-3 py-2 font-medium">定时上架</th>
              <th className="px-3 py-2 font-medium">更新</th>
              <th className="px-3 py-2 font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-3 py-6 text-center text-xs text-[#6b6d63]">加载中…</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={5} className="px-3 py-6 text-center text-xs text-[#6b6d63]">没有下架记录。</td></tr>
            ) : items.map((item) => (
              <Row key={item.path} item={item} pending={pendingPath === item.path} onSchedule={handleSchedule} onRestore={handleRestore} />
            ))}
          </tbody>
        </table>
      </div>
    </AdminPage>
  )
}
