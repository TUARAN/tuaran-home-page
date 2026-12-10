'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { LoadingState } from '../../../components/loading/LoadingPrimitives'

import { decryptPayload } from '../../../../lib/longCompass/crypto'
import { PROSE_CLASS, renderMarkdown } from '../../long-compass/components/markdown'

async function safeJson(res) {
  try {
    return await res.json()
  } catch {
    return null
  }
}

function formatDate(ts) {
  if (!ts) return ''
  try {
    return new Date(ts).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

function isHtmlDocument(text) {
  return /^\s*(<!doctype html|<html[\s>])/i.test(String(text || ''))
}

function PdfFrame({ slug, fileKey }) {
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    let objectUrl = ''
    let cancelled = false
    const headers = fileKey ? { 'x-share-key': fileKey } : undefined
    fetch(`/api/share/${encodeURIComponent(slug)}/file`, {
      headers,
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('FILE')
        return response.blob()
      })
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setFailed(true)
      })
    return () => {
      cancelled = true
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [fileKey, slug])

  if (failed) return <p className="text-sm text-[#a34f47]">PDF 没有打开。</p>
  if (!url) return <LoadingState label="正在读取 PDF" compact />
  return <iframe title="分享的 PDF" src={url} className="mt-6 h-[80vh] min-h-[28rem] w-full rounded-lg bg-white" />
}

export default function ShareViewer({ slug }) {
  const [phase, setPhase] = useState('loading') // loading | fetched | decrypted | error
  const [note, setNote] = useState(null)
  const [password, setPassword] = useState('')
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [plain, setPlain] = useState(null)
  const [copyNotice, setCopyNotice] = useState('')
  const triedHashRef = useRef(false)
  const copyNoticeTimerRef = useRef(null)

  useEffect(() => {
    return () => {
      if (copyNoticeTimerRef.current) clearTimeout(copyNoticeTimerRef.current)
    }
  }, [])

  // 拿密文
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(`/api/share/${encodeURIComponent(slug)}`, { cache: 'no-store' })
        const data = await safeJson(res)
        if (!res.ok || (data?.protected !== false && !data?.envelope)) {
          if (cancelled) return
          if (res.status === 404) setError('链接不存在或已被删除')
          else if (res.status === 410) setError('这条分享已过期')
          else setError(data?.error || `HTTP_${res.status}`)
          setPhase('error')
          return
        }
        if (cancelled) return
        setNote(data)
        if (data.protected === false || data.file || (typeof data.content === 'string' && data.content.trim())) {
          setPlain({ content: data.content || '', fileKey: '' })
          setPhase('decrypted')
        } else {
          setPhase('fetched')
        }
      } catch (e) {
        if (cancelled) return
        setError(e?.message || 'NETWORK_FAILED')
        setPhase('error')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [slug])

  const tryDecrypt = useCallback(
    async (envelope, pwd) => {
      setWorking(true)
      setError('')
      try {
        const decoded = await decryptPayload(envelope, pwd)
        setPlain(decoded)
        setPhase('decrypted')
      } catch (e) {
        // PBKDF2/AES-GCM 解密失败 → 一般是密码错；浏览器不会告诉你具体原因
        setError('密码错误或数据损坏')
      } finally {
        setWorking(false)
      }
    },
    []
  )

  // 拿到密文后，如果 URL hash 里带了密码，自动尝试一次
  useEffect(() => {
    if (phase !== 'fetched' || triedHashRef.current) return
    if (typeof window === 'undefined') return
    const hash = window.location.hash.replace(/^#/, '')
    if (!hash) return
    triedHashRef.current = true
    try {
      const pwd = decodeURIComponent(hash)
      setPassword(pwd)
      if (note?.envelope) tryDecrypt(note.envelope, pwd)
    } catch {
      /* ignore */
    }
  }, [phase, note, tryDecrypt])

  function handleSubmit(e) {
    e.preventDefault()
    if (!note?.envelope || !password) return
    tryDecrypt(note.envelope, password)
  }

  function handleMarkdownClick(e) {
    const link = e.target?.closest?.('a[data-extract-code]')
    if (!link) return
    const code = link.getAttribute('data-extract-code')
    if (!code) return
    navigator.clipboard.writeText(code).then(
      () => {
        setCopyNotice(`提取码 ${code} 已复制`)
        if (copyNoticeTimerRef.current) clearTimeout(copyNoticeTimerRef.current)
        copyNoticeTimerRef.current = setTimeout(() => setCopyNotice(''), 2200)
      },
      () => setCopyNotice('提取码复制失败，请手动复制')
    )
  }

  if (phase === 'loading') {
    return (
      <main className="mx-auto w-full max-w-[720px] px-4 py-12">
        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#858779] dark:text-[#8e9ab0]">
          Share
        </p>
        <LoadingState label="正在读取分享" className="mt-3" />
      </main>
    )
  }

  if (phase === 'error') {
    return (
      <main className="mx-auto w-full max-w-[720px] px-4 py-12">
        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#858779] dark:text-[#8e9ab0]">
          Share
        </p>
        <h1 className="mt-3 font-serif text-xl font-semibold text-[#15140f] dark:text-gray-100">
          打不开
        </h1>
        <p className="mt-2 text-sm text-[#a34f47] dark:text-[#b5a09b]">{error}</p>
      </main>
    )
  }

  if (phase === 'fetched') {
    return (
      <main className="mx-auto w-full max-w-[560px] px-4 py-12">
        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#858779] dark:text-[#8e9ab0]">
          Share
        </p>
        <h1 className="mt-3 font-serif text-2xl font-semibold text-[#15140f] dark:text-gray-100">
          {note?.title || '分享文档'}
        </h1>
        <p className="mt-3 text-[13px] leading-7 text-[#51514a] dark:text-gray-300">
          这份分享设了密码。密码错误时只会在你的浏览器里失败；正文会在解锁后才显示。
        </p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-[#35362f] dark:text-gray-200">
              访问密码
            </span>
            <input
              type="password"
              autoComplete="off"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="粘贴或输入密码"
              className="w-full rounded-xl border border-[#caccc0] bg-white px-3.5 py-2.5 text-sm text-[#1a1b17] outline-none transition focus:border-[#a37b3c] focus:ring-2 focus:ring-[#a7ac8d]/30 dark:border-[#344052] dark:bg-[#0d131b] dark:text-gray-100"
            />
          </label>
          {error ? <p className="text-sm text-[#a34f47] dark:text-[#b5a09b]">{error}</p> : null}
          <button
            type="submit"
            disabled={working || !password}
            className="w-full rounded-xl bg-[#8b5a1f] px-4 py-3 text-sm font-medium text-white transition hover:bg-[#734817] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#d7a85c] dark:text-[#1d160d] dark:hover:bg-[#9aa170]"
          >
            {working ? '解密中…' : '解锁'}
          </button>
        </form>
        <p className="mt-6 text-[11px] text-[#858779] dark:text-[#8e9ab0]">
          提示：把密码加到链接末尾 <code className="rounded bg-[#e7e8e0] px-1 py-px font-mono text-[10px] dark:bg-[#19212b]">#密码</code>{' '}
          即可自动解锁；这样 URL 自带密码，下次直接打开。
        </p>
      </main>
    )
  }

  // decrypted
  const plainText =
    typeof plain === 'string' ? plain : plain?.content || plain?.markdown || JSON.stringify(plain, null, 2)
  const fileKey = typeof plain === 'object' && plain?.fileKey ? plain.fileKey : ''
  const showFile = Boolean(note?.file) || Boolean(fileKey)
  const htmlDocument = isHtmlDocument(plainText)
  return (
    <main className="mx-auto w-full max-w-[760px] px-4 py-8 md:py-12">
      <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#858779] dark:text-[#8e9ab0]">
        {note?.protected === false ? 'Share' : 'Share · 已解锁'}
      </p>
      <h1 className="mb-2 mt-3 font-serif text-2xl font-semibold text-[#15140f] dark:text-gray-100 md:text-3xl">
        {note?.title || '分享文档'}
      </h1>
      <p className="mb-6 text-[11.5px] text-[#858779] dark:text-[#8e9ab0]">
        创建 {formatDate(note?.created_at)}
        {note?.updated_at && note.updated_at !== note.created_at ? ` · 更新 ${formatDate(note.updated_at)}` : ''}
        {note?.expires_at ? ` · 到期 ${formatDate(note.expires_at)}` : ''}
      </p>
      {htmlDocument ? (
        <iframe title={note?.title || '分享文档'} sandbox="" srcDoc={plainText} className="h-[80vh] min-h-[28rem] w-full rounded-lg bg-white" />
      ) : plainText.trim() ? (
        <div onClick={handleMarkdownClick}>
          <div
            className={PROSE_CLASS}
            dangerouslySetInnerHTML={{ __html: renderMarkdown(plainText) }}
          />
        </div>
      ) : null}
      {showFile ? <PdfFrame slug={slug} fileKey={fileKey} /> : null}
      {copyNotice ? (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#24251f] px-4 py-2 text-sm font-medium text-white shadow-lg dark:bg-[#e8dfcf] dark:text-[#1d160d]">
          {copyNotice}
        </div>
      ) : null}
      <p className="mt-8 border-t border-[#dee0db] pt-4 text-[11px] text-[#858779] dark:border-[#252e39] dark:text-[#8e9ab0]">
        {note?.protected === false ? '这份分享没有设密码。' : '正文已在你的浏览器解锁。设了密码的分享，公开接口不会返回明文。'}
      </p>
    </main>
  )
}
