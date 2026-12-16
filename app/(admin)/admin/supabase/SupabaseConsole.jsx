'use client'

import { useCallback, useEffect, useState } from 'react'

import { AdminPage } from '../../components/ui'

const HEALTH_LABEL = {
  healthy: 'Auth 正常',
  error: 'Auth 异常',
  unreachable: 'Auth 不可达',
  unconfigured: '未配置',
  invalid_config: '地址无效',
}

function formatTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

async function safeJson(response) {
  try {
    return await response.json()
  } catch {
    return null
  }
}

export default function SupabaseConsole() {
  const [snapshot, setSnapshot] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState('')
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/admin/supabase', { cache: 'no-store', credentials: 'same-origin' })
      const data = await safeJson(response)
      if (!response.ok) throw new Error(data?.error || `HTTP_${response.status}`)
      setSnapshot(data)
      setSelected('')
      setDetail(null)
    } catch (cause) {
      setError(cause?.message || 'FETCH_FAILED')
    } finally {
      setLoading(false)
    }
  }, [])

  const openTable = useCallback(async (name) => {
    setSelected(name)
    setDetailError('')
    setDetailLoading(true)
    try {
      const response = await fetch(`/api/admin/supabase?table=${encodeURIComponent(name)}`, { cache: 'no-store', credentials: 'same-origin' })
      const data = await safeJson(response)
      if (!response.ok || !data?.table) throw new Error(data?.error || `HTTP_${response.status}`)
      setDetail(data.table)
    } catch (cause) {
      setDetail(null)
      setDetailError(cause?.message || 'TABLE_READ_FAILED')
    } finally {
      setDetailLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const tables = snapshot?.tables || []
  const columns = detail?.rows?.[0] ? Object.keys(detail.rows[0]) : []

  return (
    <AdminPage
      title="Supabase"
      description="Auth 用公开密钥探测。表目录和抽样行只用服务端密钥读取，最多 8 行，密码和 token 列会藏起来。"
      actions={
        <button type="button" onClick={refresh} disabled={loading} className="inline-flex h-9 items-center rounded-lg border border-[#caccc0] bg-white px-3 text-sm text-[#53554d] disabled:opacity-50 dark:border-[#2d3744] dark:bg-[#10161f] dark:text-gray-300">
          {loading ? '刷新中…' : '刷新状态'}
        </button>
      }
    >
      {error ? <p className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
      <section className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[#e6e7df] px-3 py-3 dark:border-[#1b2430]">
          <p className="mb-1 text-[12px] text-[#8b8d82]">Auth</p>
          <p className="mb-0 font-serif text-[1.2rem]">{HEALTH_LABEL[snapshot?.health?.status] || (loading ? '读取中' : '—')}</p>
        </div>
        <div className="rounded-xl border border-[#e6e7df] px-3 py-3 dark:border-[#1b2430]">
          <p className="mb-1 text-[12px] text-[#8b8d82]">表</p>
          <p className="mb-0 font-serif text-[1.2rem]">{snapshot?.tablesStatus === 'secret_missing' ? '未配置密钥' : tables.length}</p>
        </div>
        <div className="rounded-xl border border-[#e6e7df] px-3 py-3 dark:border-[#1b2430]">
          <p className="mb-1 text-[12px] text-[#8b8d82]">Auth 用户</p>
          <p className="mb-0 font-serif text-[1.2rem]">{snapshot?.authUsers?.status === 'ok' ? snapshot.authUsers.users.length : '—'}</p>
        </div>
      </section>

      {snapshot?.tablesStatus === 'secret_missing' ? (
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-800">
          这个项目的数据接口只接受 secret key。把 SUPABASE_SECRET_KEY 配到 Pages Secret 之后，这里才会列出表和抽样行。公开密钥继续只用于 Auth。
        </p>
      ) : null}
      {snapshot?.tablesStatus === 'error' ? <p className="mb-4 text-sm text-rose-700">表目录读取失败：{snapshot.error}</p> : null}

      <ul className="grid gap-2 sm:grid-cols-2">
        {tables.map((table) => (
          <li key={table.name}>
            <button type="button" onClick={() => openTable(table.name)} className={`w-full rounded-xl border px-3 py-3 text-left ${selected === table.name ? 'border-[#15140f] dark:border-gray-100' : 'border-[#e6e7df] dark:border-[#1b2430]'}`}>
              <span className="font-mono text-[13px] text-[#15140f] dark:text-gray-100">{table.name}</span>
              <span className="mt-1 block text-[12px] text-[#8b8d82]">{table.columns.length} 列</span>
            </button>
          </li>
        ))}
      </ul>

      {detailLoading ? <p className="mt-4 text-[13px] text-[#8b8d82]">正在读取抽样行。</p> : null}
      {detailError ? <p className="mt-4 text-sm text-rose-700">{detailError}</p> : null}
      {detail ? (
        <section className="mt-4">
          <p className="mb-2 text-[13px] text-[#5f6158]">行数 {detail.count == null ? '未知' : detail.count}，下面是最多 8 行。</p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[12px]">
              <thead className="text-[#8b8d82]">
                <tr>{columns.map((column) => <th key={column} className="px-2 py-2 font-normal">{column}</th>)}</tr>
              </thead>
              <tbody>
                {detail.rows.map((row, index) => (
                  <tr key={index} className="border-t border-[#e6e7df] dark:border-[#1b2430]">
                    {columns.map((column) => <td key={column} className="max-w-[16rem] truncate px-2 py-2" title={String(row[column] ?? '')}>{row[column] == null ? '—' : String(row[column])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!detail.rows.length ? <p className="mt-2 text-[13px] text-[#8b8d82]">这张表是空的。</p> : null}
        </section>
      ) : null}

      {snapshot?.authUsers?.users?.length ? (
        <section className="mt-8">
          <h2 className="font-serif text-[1.05rem]">Auth 用户</h2>
          <p className="mb-2 text-[12px] text-[#8b8d82]">最多 20 个。这里不显示口令和令牌。</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] border-collapse text-left text-[13px]">
              <thead className="text-[#8b8d82]">
                <tr>
                  <th className="py-2 pr-3 font-normal">邮箱</th>
                  <th className="py-2 pr-3 font-normal">确认</th>
                  <th className="py-2 font-normal">最近登录</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.authUsers.users.map((user) => (
                  <tr key={user.id} className="border-t border-[#e6e7df] dark:border-[#1b2430]">
                    <td className="py-2 pr-3">{user.email || user.id}</td>
                    <td className="py-2 pr-3">{user.emailConfirmedAt ? formatTime(user.emailConfirmedAt) : '未确认'}</td>
                    <td className="py-2">{formatTime(user.lastSignInAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </AdminPage>
  )
}
