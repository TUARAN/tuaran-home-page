'use client'

import Link from 'next/link'
import { useCallback, useState } from 'react'

import AuthErrorSupport from '../components/AuthErrorSupport'
import TurnstileChallenge from '../components/TurnstileChallenge'

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ''

const ERROR_MESSAGES = {
  INVALID_EMAIL: '请输入有效的邮箱地址。',
  RESET_REQUEST_FAILED: '发送重置邮件失败，请稍后再试。',
  RATE_LIMITED: '请求过于频繁，请稍后再试。',
  SUPABASE_AUTH_UNAVAILABLE: '邮箱服务暂时不可用，请稍后再试。',
  TURNSTILE_REQUIRED: '请先完成人机验证。',
  TURNSTILE_FAILED: '人机验证未通过，请刷新后重试。',
  TURNSTILE_UPSTREAM: '人机验证服务暂时不可用，请稍后再试。',
  TURNSTILE_MISCONFIGURED: '人机验证未正确配置，请稍后再试。',
  CAPTCHA_FAILED: '人机验证未通过，请刷新后重试。',
  CAPTCHA_UNAVAILABLE: '邮箱服务仍要求人机验证，本站已降级放行但未获 Supabase 接受。请改用 GitHub / Google 登录，或联系站长检查 Auth CAPTCHA 配置。',
}

function messageFor(error) {
  return ERROR_MESSAGES[error] || '请求失败，请稍后再试。'
}

const inputClassName =
  'min-h-11 w-full rounded-lg border border-[#ccc9c1] bg-transparent px-3 py-2.5 text-base text-[#171714] outline-none transition placeholder:text-[#85837d] hover:border-[#aaa69d] focus:border-[#1b1b19] focus:ring-1 focus:ring-[#1b1b19] dark:border-[#3a4249] dark:text-gray-100 dark:placeholder:text-[#778087] dark:hover:border-[#616b73] dark:focus:border-[#d8d4ca] dark:focus:ring-[#d8d4ca] sm:text-sm'

export default function ForgotPasswordClient() {
  const [email, setEmail] = useState('')
  const [captchaToken, setCaptchaToken] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const onCaptchaToken = useCallback((token) => {
    setCaptchaToken(token || '')
  }, [])

  async function submit(event) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, captchaToken }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data?.error || 'RESET_REQUEST_FAILED')
      setNotice('如果该邮箱已注册，重置密码的邮件会发送到您的收件箱。请打开邮件中的链接设置新密码。')
    } catch (err) {
      setError(messageFor(err.message))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="min-h-[calc(100svh-var(--site-header-height))] border-l border-[#dedbd4] bg-[var(--page-bg)] px-5 py-8 dark:border-[#242d34] sm:px-8 sm:py-12">
      <section className="mx-auto w-full max-w-md">
        <div className="mb-6 h-1 w-12 bg-[#d5795f] dark:bg-[#c97861]" aria-hidden="true" />

        <header className="mb-5">
          <h1 className="mb-2 font-serif text-3xl font-semibold leading-none tracking-[-0.06em] text-[#151513] dark:text-[#f2efe8] sm:text-4xl">
            忘记密码
          </h1>
          <p className="mb-0 text-sm text-[#676660] dark:text-[#9ba2a5]">
            输入注册邮箱，我们会发送重置密码链接。
          </p>
        </header>

        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-[#1b1b18] dark:text-gray-100">电子邮箱</span>
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="输入您的电子邮箱"
              className={inputClassName}
            />
          </label>

          <TurnstileChallenge
            siteKey={TURNSTILE_SITE_KEY}
            action="forgot_password"
            silent
            onToken={onCaptchaToken}
            onError={() => {
              setCaptchaToken('')
            }}
          />

          {notice ? (
            <p className="text-sm text-emerald-700 dark:text-emerald-300" role="status">
              {notice}
            </p>
          ) : null}
          {error ? (
            <p className="rounded-md bg-[#f7e8e4] px-3.5 py-2.5 text-sm text-[#963f35] dark:bg-[#442620] dark:text-[#e9a99e]" role="alert">
              {error}
            </p>
          ) : null}
          {error ? <AuthErrorSupport scene="login" /> : null}

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-11 w-full items-center justify-center rounded-md bg-[#181817] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#33322f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d5795f] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#f1eee7] dark:text-[#151513] dark:hover:bg-white dark:focus-visible:ring-offset-[#10161b]"
          >
            {submitting ? '发送中…' : '发送重置邮件'}
          </button>
        </form>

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