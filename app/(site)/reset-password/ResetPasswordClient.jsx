'use client'

import { IconEye, IconEyeOff } from '@tabler/icons-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'

import { normalizeReturnTo } from '../../../lib/site/returnTo'
import AuthErrorSupport from '../components/AuthErrorSupport'

const ERROR_MESSAGES = {
  INVALID_PASSWORD: '密码长度需要在 8 到 128 位之间。',
  INVALID_RECOVERY_TOKEN: '重置链接无效或已过期，请重新申请重置邮件。',
  PASSWORD_RESET_FAILED: '密码重置失败，请稍后再试。',
  RATE_LIMITED: '请求过于频繁，请稍后再试。',
  SUPABASE_AUTH_UNAVAILABLE: '邮箱服务暂时不可用，请稍后再试。',
  RESET_LINK_INVALID: '重置链接无效或已过期，请重新申请重置邮件。',
  SAME_PASSWORD: '新密码不能与当前密码相同，请换一个密码。',
}

const inputClassName =
  'min-h-11 w-full rounded-lg border border-[#ccc9c1] bg-transparent px-3 py-2.5 text-base text-[#171714] outline-none transition placeholder:text-[#85837d] hover:border-[#aaa69d] focus:border-[#1b1b19] focus:ring-1 focus:ring-[#1b1b19] dark:border-[#3a4249] dark:text-gray-100 dark:placeholder:text-[#778087] dark:hover:border-[#616b73] dark:focus:border-[#d8d4ca] dark:focus:ring-[#d8d4ca] sm:text-sm'

function getReturnTo() {
  const value = new URLSearchParams(window.location.search).get('returnTo')
  return normalizeReturnTo(value)
}

export default function ResetPasswordClient() {
  const [password, setPassword] = useState('')
  const [accessToken, setAccessToken] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1))
    const token = params.get('access_token')
    const type = params.get('type')
    if (params.has('error') || (params.size > 0 && type !== 'recovery')) {
      setError('RESET_LINK_INVALID')
    } else if (type === 'recovery' && token) {
      setAccessToken(token)
    } else if (!token) {
      setError('RESET_LINK_INVALID')
    }
    setReady(true)
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }
  }, [])

  async function submit(event) {
    event.preventDefault()
    if (!accessToken) {
      setError('RESET_LINK_INVALID')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken, password }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data?.error || 'PASSWORD_RESET_FAILED')
      window.location.href = getReturnTo()
    } catch (err) {
      setError(ERROR_MESSAGES[err.message] || ERROR_MESSAGES.PASSWORD_RESET_FAILED)
    } finally {
      setSubmitting(false)
    }
  }

  if (!ready) {
    return null
  }

  return (
    <main className="min-h-[calc(100svh-var(--site-header-height))] border-l border-[#dedbd4] bg-[var(--page-bg)] px-5 py-8 dark:border-[#242d34] sm:px-8 sm:py-12">
      <section className="mx-auto w-full max-w-md">
        <div className="mb-6 h-1 w-12 bg-[#d5795f] dark:bg-[#c97861]" aria-hidden="true" />

        <header className="mb-5">
          <h1 className="mb-2 font-serif text-3xl font-semibold leading-none tracking-[-0.06em] text-[#151513] dark:text-[#f2efe8] sm:text-4xl">
            设置新密码
          </h1>
          <p className="mb-0 text-sm text-[#676660] dark:text-[#9ba2a5]">
            设置完成后将自动登录。
          </p>
        </header>

        {error && !accessToken ? (
          <div className="space-y-4">
            <p className="rounded-md bg-[#f7e8e4] px-3.5 py-2.5 text-sm text-[#963f35] dark:bg-[#442620] dark:text-[#e9a99e]" role="alert">
              {ERROR_MESSAGES[error] || error}
            </p>
            <AuthErrorSupport scene="login" />
            <Link
              href="/forgot-password"
              className="inline-flex min-h-11 items-center justify-center rounded-md bg-[#181817] px-4 py-2.5 text-sm font-semibold text-white no-underline transition hover:bg-[#33322f] dark:bg-[#f1eee7] dark:text-[#151513] dark:hover:bg-white"
            >
              重新申请重置邮件
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-[#1b1b18] dark:text-gray-100">新密码</span>
              <span className="relative block">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="至少 8 位"
                  className={`${inputClassName} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#74726c] transition hover:text-[#171714] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#d5795f] dark:text-[#969da0] dark:hover:text-white"
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                >
                  {showPassword ? <IconEyeOff size={20} stroke={1.7} /> : <IconEye size={20} stroke={1.7} />}
                </button>
              </span>
            </label>

            {error ? (
              <p className="rounded-md bg-[#f7e8e4] px-3.5 py-2.5 text-sm text-[#963f35] dark:bg-[#442620] dark:text-[#e9a99e]" role="alert">
                {ERROR_MESSAGES[error] || error}
              </p>
            ) : null}
            {error ? <AuthErrorSupport scene="login" /> : null}

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-11 w-full items-center justify-center rounded-md bg-[#181817] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#33322f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d5795f] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#f1eee7] dark:text-[#151513] dark:hover:bg-white dark:focus-visible:ring-offset-[#10161b]"
            >
              {submitting ? '保存中…' : '保存并登录'}
            </button>
          </form>
        )}

        <p className="mb-0 mt-6 text-center text-sm text-[#676660] dark:text-[#9ba2a5]">
          <Link
            href="/login"
            className="font-semibold text-[#55544f] underline decoration-[#8b8982] underline-offset-[6px] transition hover:text-[#151513] dark:text-[#c3c5c3] dark:hover:text-white"
          >
            返回登录
          </Link>
        </p>
      </section>
    </main>
  )
}