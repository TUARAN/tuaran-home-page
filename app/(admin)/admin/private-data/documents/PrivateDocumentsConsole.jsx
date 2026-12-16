'use client'

import { useRef, useState } from 'react'

import { SHARED_NOTE_MAX_CONTENT_LENGTH } from '../../../../../lib/content/shareContent'

export default function PrivateDocumentsConsole({ onCreated }) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef(null)

  async function save(event) {
    event.preventDefault()
    const file = fileRef.current?.files?.[0]
    const text = body.trim()
    if (!file && !text) {
      setMessage('写一段正文，或选择一份 PDF。')
      return
    }
    if (file && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setMessage('文件请选 PDF。')
      return
    }
    if (text.length > SHARED_NOTE_MAX_CONTENT_LENGTH) {
      setMessage('正文过长。')
      return
    }
    setBusy(true)
    setMessage('')
    try {
      let noteId = ''
      if (file) {
        const form = new FormData()
        form.set('file', file)
        form.set('title', title)
        const response = await fetch('/api/admin/private-documents', { method: 'POST', credentials: 'same-origin', body: form })
        const data = await response.json()
        if (!response.ok || !data.item) throw new Error(data.error || `HTTP ${response.status}`)
        noteId = data.item.id
      }
      if (text) {
        const response = await fetch('/api/admin/private-documents/notes', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: noteId || undefined, title: title.trim(), body: text }),
        })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`)
      }
      setTitle('')
      setBody('')
      if (fileRef.current) fileRef.current.value = ''
      setMessage('已放进材料目录。要给别人看时，在这份材料上点分享。')
      onCreated?.()
    } catch (error) {
      setMessage(`保存失败：${error.message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-3 rounded-xl border border-[#d5d7cd] bg-white p-4 dark:border-[#252e39] dark:bg-[#10161f]">
      <label className="text-sm">
        标题
        <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} placeholder="留空时，PDF 用文件名" className="mt-1 w-full rounded-lg border px-3 py-2 dark:bg-[#10161f]" />
      </label>
      <label className="text-sm">
        正文
        <textarea value={body} onChange={(event) => setBody(event.target.value)} rows={4} placeholder="可以只写文字，也可以和 PDF 放在一起" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:bg-[#10161f]" />
      </label>
      <label className="text-sm">
        PDF
        <input ref={fileRef} type="file" accept="application/pdf,.pdf" className="mt-1 block w-full text-sm" />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="rounded-lg bg-[#15140f] px-4 py-2 text-sm text-white disabled:opacity-50 dark:bg-gray-100 dark:text-[#10161f]">{busy ? '保存中…' : '保存到材料目录'}</button>
        <span className="text-xs text-[#67695d] dark:text-gray-400">保存后只在这里可见。分享是材料上的另一个动作，可以设密码，也可以不设。</span>
      </div>
      {message ? <p role="status" className="text-sm">{message}</p> : null}
    </form>
  )
}
