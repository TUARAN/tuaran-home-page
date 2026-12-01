'use client'

import {
  IconArrowRight,
  IconEye,
  IconEyeOff,
} from '@tabler/icons-react'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

import { EMAIL_AUTH_FRIENDLY_COPY } from '../../../lib/auth/emailVerificationGate'
import { normalizeReturnTo } from '../../../lib/site/returnTo'
import AuthErrorSupport from '../components/AuthErrorSupport'
import { EmailAuthRegisterNotice } from '../components/EmailAuthFriendlyNotice'
import { notifySessionChanged } from '../components/SessionProvider'
import TurnstileChallenge from '../components/TurnstileChallenge'

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ''

const ERROR_MESSAGES = {
  INVALID_EMAIL: '请输入有效的邮箱地址。',
  INVALID_PASSWORD: '密码长度需要在 8 到 128 位之间。',
  REGISTER_FAILED: '注册失败，请稍后再试。',
  REGISTER_DISABLED: '当前暂不开放新用户注册。',
  EMAIL_ALREADY_REGISTERED: '该邮箱已注册，可直接去登录。',
  CAPTCHA_FAILED: '人机验证未通过，请刷新后重试。',
  RATE_LIMITED: '请求过于频繁，请稍后再试。',
  SUPABASE_AUTH_UNAVAILABLE: '邮箱服务暂时不可用，请稍后再试。',
  TURNSTILE_REQUIRED: '请先完成人机验证。',
  TURNSTILE_FAILED: '人机验证未通过，请刷新后重试。',
  TURNSTILE_UPSTREAM: '人机验证服务暂时不可用，请稍后再试。',
  TURNSTILE_MISCONFIGURED: '人机验证未正确配置，请稍后再试。',
  CAPTCHA_UNAVAILABLE: '邮箱服务仍要求人机验证，本站已降级放行但未获 Supabase 接受。请改用 GitHub / Google 登录，或联系站长检查 Auth CAPTCHA 配置。',
  EMAIL_NOT_CONFIRMED:
    '账号已创建，但上游暂时不允许立即登录。请打开确认邮件后再试，或等待一两分钟后用同一密码登录。',
}

const inputClassName =
  'min-h-11 w-full rounded-lg border border-[#ccc9c1] bg-transparent px-3 py-2.5 text-base text-[#171714] outline-none transition placeholder:text-[#85837d] hover:border-[#aaa69d] focus:border-[#1b1b19] focus:ring-1 focus:ring-[#1b1b19] dark:border-[#3a4249] dark:text-gray-100 dark:placeholder:text-[#778087] dark:hover:border-[#616b73] dark:focus:border-[#d8d4ca] dark:focus:ring-[#d8d4ca] sm:text-sm'

function messageFor(error) {
  return ERROR_MESSAGES[error] || '请求失败，请稍后再试。'
}

function getReturnTo() {
  if (typeof window === 'undefined') return '/'
  return normalizeReturnTo(new URLSearchParams(window.location.search).get('returnTo'))
}

export default function RegisterClient() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [captchaToken, setCaptchaToken] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [returnTo, setReturnTo] = useState('/')

  const onCaptchaToken = useCallback((token) => {
    setCaptchaToken(token || '')
  }, [])

  useEffect(() => {
    setReturnTo(getReturnTo())
  }, [])

  async function register(event) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, captchaToken, returnTo: getReturnTo() }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data?.error || 'REGISTER_FAILED')

      if (data.loggedIn) {
        notifySessionChanged()
        const dest = normalizeReturnTo(data.returnTo || returnTo)
        window.location.href = dest
        return
      }

      setPassword('')
      setCaptchaToken('')
      setNotice(
        data.loginBlockedReason === 'EMAIL_NOT_CONFIRMED'
          ? ERROR_MESSAGES.EMAIL_NOT_CONFIRMED
          : EMAIL_AUTH_FRIENDLY_COPY.registerSuccessMailOnly
      )
    } catch (err) {
      setError(messageFor(err.message))
    } finally {
      setSubmitting(false)
    }
  }

  const loginHref = `/login?returnTo=${encodeURIComponent(returnTo)}`

  return (
    <main className="min-h-[calc(100svh-var(--site-header-height))] border-l border-[#dedbd4] bg-[var(--page-bg)] px-5 py-8 dark:border-[#242d34] sm:px-8 sm:py-12">
      <section className="mx-auto w-full max-w-md">
        <div className="mb-6 h-1 w-12 bg-[#d5795f] dark:bg-[#c97861]" aria-hidden="true" />

        <header className="mb-5">
          <h1 className="mb-2 font-serif text-3xl font-semibold leading-none tracking-[-0.06em] text-[#151513] dark:text-[#f2efe8] sm:text-4xl">
            注册
          </h1>
          <p className="mb-0 text-sm text-[#676660] dark:text-[#9ba2a5]">
            已有账号？{' '}
            <Link
              href={loginHref}
              className="font-semibold text-[#9c553d] underline decoration-[#d5795f]/40 underline-offset-[5px] transition hover:text-[#7a3f2a] dark:text-[#efb89f]"
            >
              去登录
            </Link>
          </p>
        </header>

        <div className="mb-5">
          <EmailAuthRegisterNotice />
        </div>

        <form onSubmit={register} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-[#1b1b18] dark:text-gray-100">电子邮箱</span>
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className={inputClassName}
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-[#1b1b18] dark:text-gray-100">密码</span>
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

          <TurnstileChallenge
            siteKey={TURNSTILE_SITE_KEY}
            action="register"
            silent
            onToken={onCaptchaToken}
            onError={() => {
              setCaptchaToken('')
            }}
          />

          {notice ? (
            <p className="rounded-md bg-[#eef5ea] px-3.5 py-2.5 text-sm leading-relaxed text-[#3f5a3a] dark:bg-[#1f2d24] dark:text-[#b5d4ad]">
              {notice}
            </p>
          ) : null}
          {error ? (
            <p className="rounded-md bg-[#f7e8e4] px-3.5 py-2.5 text-sm text-[#963f35] dark:bg-[#442620] dark:text-[#e9a99e]" role="alert">
              {error}
            </p>
          ) : null}
          {error ? <AuthErrorSupport scene="register" /> : null}

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#171714] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#2a2a26] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#f2efe8] dark:text-[#171714] dark:hover:bg-white"
          >
            <span>{submitting ? '创建账号中…' : '注册并进入站点'}</span>
            {!submitting ? <IconArrowRight size={18} stroke={2} aria-hidden="true" /> : null}
          </button>
        </form>
      </section>
    </main>
  )
}