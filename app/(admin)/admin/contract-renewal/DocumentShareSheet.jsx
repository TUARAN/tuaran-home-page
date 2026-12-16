'use client'

import { useEffect, useState } from 'react'

import { encryptPayload } from '../../../../lib/longCompass/crypto'
import { SHARED_NOTE_MAX_CONTENT_LENGTH } from '../../../../lib/content/shareContent'
import { digestShareKey, serializeShareContent } from '../../../../lib/content/shareDocument'

function buildShareUrl(slug, password) {
  if (typeof window === 'undefined') return ''
  const base = `${window.location.origin}/share/${slug}`
  if (!password) return base
  return `${base}#${encodeURIComponent(password)}`
}

async function safeJson(response) {
  try {
    return await response.json()
  } catch {
    return null
  }
}

function randomFileKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return [...bytes].map((part) => part.toString(16).padStart(2, '0')).join('')
}

export default function DocumentShareSheet({ draft, onClose, onChanged }) {
  const [password, setPassword] = useState('')
  const [expiresInDays, setExpiresInDays] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(null)
  const [savedSlug, setSavedSlug] = useState('')

  useEffect(() => {
    setPassword('')
    setExpiresInDays('')
    setError('')
    setCreated(null)
    setSavedSlug('')
  }, [draft?.sourceType, draft?.sourceId, draft?.title])

  if (!draft) return null

  const text = String(draft.text || '')
  const canShare = draft.sourceType === 'pdf' || text.trim()
  const existing = draft.share
  const existingSlug = savedSlug || existing?.slug || ''

  async function copyText(value) {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      /* ignore */
    }
  }

  async function save(event) {
    event.preventDefault()
    if (!canShare) {
      setError('这份材料没有可分享的正文。')
      return
    }
    if (password && password.length < 6) {
      setError('密码至少 6 位。留空则不设密码。')
      return
    }
    let fileKey = ''
    let fileKeyHash = ''
    if (password && draft.sourceType === 'pdf') {
      fileKey = randomFileKey()
      fileKeyHash = await digestShareKey(fileKey)
    }
    const content = serializeShareContent({
      text,
      sourceType: draft.sourceType,
      sourceId: draft.sourceId,
      fileKeyHash,
    })
    if (content.length > SHARED_NOTE_MAX_CONTENT_LENGTH) {
      setError('这份材料太大，不能直接生成分享。')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const envelope = password ? await encryptPayload({ content: text, fileKey }, password) : ''
      const days = expiresInDays === '' ? null : Math.max(1, Math.min(3650, parseInt(expiresInDays, 10) || 0))
      const payload = {
        envelope,
        title: String(draft.title || '').trim(),
        content,
        expiresInDays: days,
      }
      const response = existingSlug
        ? await fetch('/api/admin/share', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ ...payload, slug: existingSlug }),
          })
        : await fetch('/api/admin/share', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify(payload),
          })
      const data = await safeJson(response)
      if (!response.ok) throw new Error(data?.error || `HTTP_${response.status}`)
      const slug = data.slug || existingSlug
      setSavedSlug(slug)
      setCreated({ slug, password })
      onChanged?.()
    } catch (saveError) {
      setError(saveError?.message || '保存失败')
    } finally {
      setSubmitting(false)
    }
  }

  async function revoke() {
    if (!existingSlug) return
    if (!confirm('确定撤销这条分享？链接会失效。')) return
    setSubmitting(true)
    setError('')
    try {
      const response = await fetch(`/api/admin/share?slug=${encodeURIComponent(existingSlug)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })
      const data = await safeJson(response)
      if (!response.ok) throw new Error(data?.error || `HTTP_${response.status}`)
      onChanged?.()
      onClose()
    } catch (revokeError) {
      setError(revokeError?.message || '撤销失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/45 p-3 sm:items-center sm:p-6"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="document-share-title"
        className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl dark:bg-[#0f141c]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="mb-1 font-mono text-[11px] tracking-wide text-[#8b8d82]">分享</p>
            <h2 id="document-share-title" className="font-serif text-xl font-semibold text-[#15140f] dark:text-gray-100">{draft.title || '未命名'}</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-full border px-3 py-1 text-[12px]">关闭</button>
        </div>
        <p className="mt-3 text-[13px] leading-6 text-[#5f6158] dark:text-gray-400">
          可以留密码，也可以不设。留空时，打开链接就能阅读。
        </p>
        {draft.notice ? <p className="mt-2 text-[12px] leading-5 text-[#8b5a1f]">{draft.notice}</p> : null}
        {existingSlug ? (
          <p className="mt-2 text-[12px] leading-5 text-[#63645a] dark:text-gray-400">
            已有分享链接。再保存会按这次填写的密码生效。{existing?.protected ? '原来的密码没有留在这里。' : ''}
          </p>
        ) : null}
        <form onSubmit={save} className="mt-4 space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[#35362f] dark:text-gray-200">密码（留空则不设）</span>
            <input
              type="text"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="off"
              placeholder="至少 6 位，也可以留空"
              className="w-full rounded-lg border border-[#caccc0] bg-white px-3 py-2 text-sm outline-none focus:border-[#a37b3c] dark:border-[#344052] dark:bg-[#0d131b] dark:text-gray-100"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[#35362f] dark:text-gray-200">有效天数（留空则一直有效）</span>
            <input
              type="number"
              min="1"
              max="3650"
              value={expiresInDays}
              onChange={(event) => setExpiresInDays(event.target.value)}
              placeholder="如 30"
              className="w-full rounded-lg border border-[#caccc0] bg-white px-3 py-2 text-sm outline-none focus:border-[#a37b3c] dark:border-[#344052] dark:bg-[#0d131b] dark:text-gray-100"
            />
          </label>
          {error ? <p className="text-sm text-[#a34f47]">{error}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={submitting || !canShare}
              className="rounded-lg bg-[#15140f] px-4 py-2 text-sm text-white disabled:opacity-50 dark:bg-gray-100 dark:text-[#10161f]"
            >
              {submitting ? '保存中…' : existingSlug ? '更新分享' : '生成分享链接'}
            </button>
            {existingSlug ? (
              <button type="button" onClick={() => copyText(buildShareUrl(existingSlug, ''))} className="rounded-lg border px-4 py-2 text-sm">
                复制现有链接
              </button>
            ) : null}
            {existingSlug ? (
              <button type="button" disabled={submitting} onClick={revoke} className="rounded-lg border border-rose-200 px-4 py-2 text-sm text-rose-600 disabled:opacity-50">
                撤销
              </button>
            ) : null}
          </div>
        </form>
        {created ? (
          <div className="mt-4 space-y-2 rounded-lg border border-[#c7e0d2] bg-[#f1fbf4] p-3 text-sm dark:border-[#1f4533] dark:bg-[#10261c]">
            <p className="font-medium text-[#2c5e3f] dark:text-[#9bd4a8]">{created.password ? '已保存。可以把链接和密码分开发。' : '已保存。打开链接就能阅读。'}</p>
            <CopyRow label="链接" value={buildShareUrl(created.slug, '')} onCopy={copyText} />
            {created.password ? <CopyRow label="带密码链接" value={buildShareUrl(created.slug, created.password)} onCopy={copyText} /> : null}
            {created.password ? <CopyRow label="密码" value={created.password} onCopy={copyText} /> : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function CopyRow({ label, value, onCopy }) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
      <span className="text-[11px] text-[#63645a] sm:w-20">{label}</span>
      <code className="flex-1 break-all rounded bg-white px-2 py-1 text-[12px] dark:bg-[#0d131b]">{value}</code>
      <button type="button" onClick={() => onCopy(value)} className="rounded border px-2 py-1 text-[11px]">复制</button>
    </div>
  )
}
