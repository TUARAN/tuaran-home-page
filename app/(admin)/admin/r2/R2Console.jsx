'use client'

import { useCallback, useEffect, useState } from 'react'

import { AdminPage } from '../../components/ui'

const ACCESS_LABEL = { public: '公开', internal: '站内读取', private: '仅站长' }

function formatBytes(value) {
  const bytes = Number(value) || 0
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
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

export default function R2Console() {
  const [snapshot, setSnapshot] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [binding, setBinding] = useState('')
  const [prefix, setPrefix] = useState('')
  const [page, setPage] = useState(null)
  const [pageLoading, setPageLoading] = useState(false)
  const [pageError, setPageError] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/admin/r2', { cache: 'no-store', credentials: 'same-origin' })
      const data = await safeJson(response)
      if (!response.ok) throw new Error(data?.error || `HTTP_${response.status}`)
      setSnapshot(data)
    } catch (cause) {
      setError(cause?.message || 'FETCH_FAILED')
    } finally {
      setLoading(false)
    }
  }, [])

  const openBucket = useCallback(async (nextBinding, nextPrefix = prefix, cursor = '') => {
    setBinding(nextBinding)
    setPageLoading(true)
    setPageError('')
    try {
      const params = new URLSearchParams({ binding: nextBinding })
      if (nextPrefix) params.set('prefix', nextPrefix)
      if (cursor) params.set('cursor', cursor)
      const response = await fetch(`/api/admin/r2?${params}`, { cache: 'no-store', credentials: 'same-origin' })
      const data = await safeJson(response)
      if (!response.ok) throw new Error(data?.error || `HTTP_${response.status}`)
      setPage(data)
    } catch (cause) {
      setPage(null)
      setPageError(cause?.message || 'R2_LIST_FAILED')
    } finally {
      setPageLoading(false)
    }
  }, [prefix])

  useEffect(() => {
    refresh()
  }, [refresh])

  const buckets = snapshot?.buckets || []
  const boundCount = buckets.filter((bucket) => bucket.status === 'bound').length

  return (
    <AdminPage
      title="对象存储"
      description="首屏只看五个桶有没有绑上。点开一个桶才列对象键、大小和上传时间，不下载正文。私有桶不给出公开地址。"
      actions={
        <button type="button" onClick={refresh} disabled={loading} className="inline-flex h-9 items-center rounded-lg border border-[#caccc0] bg-white px-3 text-sm text-[#53554d] disabled:opacity-50 dark:border-[#2d3744] dark:bg-[#10161f] dark:text-gray-300">
          {loading ? '刷新中…' : '刷新状态'}
        </button>
      }
    >
      {error ? <p className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
      <p className="mb-4 text-[13px] text-[#5f6158] dark:text-gray-400">已绑定 {boundCount} / {buckets.length}</p>
      <ul className="grid gap-3 md:grid-cols-2">
        {buckets.map((bucket) => (
          <li key={bucket.binding}>
            <button
              type="button"
              onClick={() => openBucket(bucket.binding, prefix, '')}
              className={`w-full rounded-xl border px-4 py-3 text-left ${binding === bucket.binding ? 'border-[#15140f] dark:border-gray-100' : 'border-[#e6e7df] dark:border-[#1b2430]'}`}
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-serif text-[1.05rem] text-[#15140f] dark:text-gray-100">{bucket.bucket}</span>
                <span className="font-mono text-[12px] text-[#8b8d82]">{bucket.status === 'bound' ? '已绑定' : '未绑定'}</span>
              </div>
              <p className="mb-0 mt-1 text-[12px] text-[#8b8d82]">{bucket.binding} · {ACCESS_LABEL[bucket.access] || bucket.access}</p>
              <p className="mb-0 mt-2 text-[13px] leading-6 text-[#5f6158] dark:text-gray-400">{bucket.purpose}</p>
            </button>
          </li>
        ))}
      </ul>

      {binding ? (
        <section className="mt-6">
          <form className="mb-3 flex gap-2" onSubmit={(event) => { event.preventDefault(); openBucket(binding, prefix, '') }}>
            <input value={prefix} onChange={(event) => setPrefix(event.target.value)} placeholder="前缀，例如 downloads/" className="h-9 min-w-0 flex-1 rounded-lg border border-[#d4d6cc] bg-transparent px-3 text-[13px] dark:border-[#2d3744]" />
            <button type="submit" className="h-9 rounded-lg border border-[#caccc0] px-3 text-sm dark:border-[#2d3744]">筛选</button>
          </form>
          {pageError ? <p className="text-sm text-rose-700">{pageError}</p> : null}
          {pageLoading ? <p className="text-[13px] text-[#8b8d82]">正在列出对象。</p> : null}
          {page && !pageLoading ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[36rem] border-collapse text-left text-[13px]">
                  <thead className="text-[#8b8d82]">
                    <tr>
                      <th className="py-2 pr-3 font-normal">对象键</th>
                      <th className="py-2 pr-3 font-normal">大小</th>
                      <th className="py-2 font-normal">上传</th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.objects.map((object) => (
                      <tr key={object.key} className="border-t border-[#e6e7df] dark:border-[#1b2430]">
                        <td className="max-w-[28rem] truncate py-2 pr-3" title={object.key}>
                          {object.url ? <a href={object.url} className="text-[#376552] underline-offset-4 hover:underline">{object.key}</a> : object.key}
                        </td>
                        <td className="py-2 pr-3 tabular-nums">{formatBytes(object.size)}</td>
                        <td className="py-2 tabular-nums">{formatTime(object.uploaded)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!page.objects.length ? <p className="mt-3 text-[13px] text-[#8b8d82]">这个前缀下没有对象。</p> : null}
              {page.truncated && page.cursor ? (
                <button type="button" onClick={() => openBucket(binding, prefix, page.cursor)} className="mt-3 text-[13px] text-[#376552] underline-offset-4 hover:underline">下一页</button>
              ) : null}
            </>
          ) : null}
        </section>
      ) : null}
    </AdminPage>
  )
}
