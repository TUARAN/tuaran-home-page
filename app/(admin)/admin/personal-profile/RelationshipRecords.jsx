'use client'

import { useState } from 'react'
import { renderMarkdown } from '../../../../lib/research/markdown'
import { groupRecords } from './relationshipRecords.mjs'

function RecordReader({ groups }) {
  const [topic, setTopic] = useState(groups[0].topic)
  const [id, setId] = useState('')
  const [raw, setRaw] = useState(false)
  const { records } = groups.find(group => group.topic === topic)
  const current = records.find(record => record.id === id) || records[0]

  return (
    <div className="mt-4 min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        {groups.map(group => (
          <button key={group.topic} type="button" aria-pressed={topic === group.topic}
            className="rounded-lg border px-3 py-2 text-sm aria-pressed:bg-[#48513a] aria-pressed:text-white"
            onClick={() => { setTopic(group.topic); setId('') }}>
            {group.topic}
          </button>
        ))}
        <select aria-label="原文版本" value={current.id} onChange={event => setId(event.target.value)}
          className="rounded-lg border bg-transparent px-2 py-2 text-sm dark:bg-gray-900">
          {records.map(record => <option key={record.id} value={record.id}>V{record.version} · {record.date}</option>)}
        </select>
        <button type="button" onClick={() => setRaw(!raw)} className="text-sm underline underline-offset-4 sm:ml-auto">
          {raw ? '返回阅读' : '查看 Markdown 源文'}
        </button>
      </div>
      <p className="my-4 text-xs leading-6 text-gray-500 dark:text-gray-400">
        对话原文 · AI 根据单方叙述作出的分析，仅供个人回顾。版本日期为归档日。
      </p>
      {raw ? (
        <pre className="whitespace-pre-wrap break-words text-sm leading-7">{current.body}</pre>
      ) : (
        <article className="prose prose-sm mx-auto max-w-3xl break-words dark:prose-invert prose-headings:font-serif prose-p:leading-8 prose-li:leading-7 prose-blockquote:not-italic [&_.table-scroll]:overflow-x-auto [&_table]:min-w-[28rem]"
          dangerouslySetInnerHTML={{ __html: renderMarkdown(current.body, { breaks: true }) }} />
      )}
    </div>
  )
}

export default function RelationshipRecords() {
  const [state, setState] = useState('idle')
  const [groups, setGroups] = useState([])
  async function load() {
    setState('loading')
    try {
      const response = await fetch('/api/admin/private-documents/notes?collection=relationships', { cache: 'no-store' })
      if (!response.ok) throw new Error('NOTES_UNAVAILABLE')
      setGroups(groupRecords((await response.json()).items))
      setState('ready')
    } catch {
      setState('error')
    }
  }
  return (
    <details className="mt-6 border-t pt-4 dark:border-gray-700" onToggle={event => {
      if (event.currentTarget.open && state === 'idle') load()
    }}>
      <summary className="cursor-pointer font-semibold">关系原文与历史版本</summary>
      {state === 'loading' && <p role="status">正在读取私有备忘…</p>}
      {state === 'error' && <button type="button" onClick={load}>读取失败，点击重试</button>}
      {state === 'ready' && (groups.length ? <RecordReader groups={groups} /> : <p>还没有归档记录。</p>)}
    </details>
  )
}
