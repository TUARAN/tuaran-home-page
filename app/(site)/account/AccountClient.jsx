'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import {
  IconArrowRight,
  IconCoin,
  IconDownload,
  IconLockOpen,
} from '@tabler/icons-react'

import { useSessionAccount } from '../components/SessionProvider'
import UserAvatar from '../components/UserAvatar'
import AccountUnlocksPanel from './AccountUnlocksPanel'

const PROVIDER_LABELS = {
  wechat: '微信',
  github: 'GitHub',
  google: 'Google',
  x: 'X',
  email: '邮箱密码',
  supabase: '邮箱密码',
  credential: '登录凭证',
}
const WECHAT_LOGIN_ENABLED = process.env.NEXT_PUBLIC_WECHAT_LOGIN_ENABLED === 'true'

const RESULT_MESSAGES = {
  bound: '登录方式已绑定。以后可直接使用它登录这个账号。',
  already_bound: '该登录方式已绑定到当前账号。',
  belongs_to_other_account: '该登录方式已绑定到另一个账号。为保护账号数据，系统不会自动合并。',
  login_required: '绑定已取消：返回站点时没有检测到原登录状态。请重新登录后再试。',
  unbound: '登录方式已解绑。',
}

function identityName(identity) {
  return PROVIDER_LABELS[identity.provider] || identity.provider
}

function formatTime(ts) {
  if (!ts) return ''
  try {
    return new Date(ts).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
  } catch {
    return ''
  }
}

export default function AccountClient({ supabaseEmailEnabled = false }) {
  const { loading, user, refresh } = useSessionAccount()
  const [activeTab, setActiveTab] = useState('overview')
  const [identities, setIdentities] = useState([])
  const [oauthGrants, setOauthGrants] = useState([])
  const [pointsInfo, setPointsInfo] = useState(null)
  const [platformId, setPlatformId] = useState('')
  const [identitiesLoaded, setIdentitiesLoaded] = useState(false)
  const [pointsLoaded, setPointsLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [unlinking, setUnlinking] = useState('')
  const [actionError, setActionError] = useState('')
  const [revokingClient, setRevokingClient] = useState('')
  const [supabaseEmail, setSupabaseEmail] = useState('')
  const [supabasePassword, setSupabasePassword] = useState('')
  const [bindingSupabase, setBindingSupabase] = useState(false)
  const [displayNameDraft, setDisplayNameDraft] = useState('')
  const [savingDisplayName, setSavingDisplayName] = useState(false)
  const [displayNameNotice, setDisplayNameNotice] = useState('')
  const [agentCredentials, setAgentCredentials] = useState([])
  const [credentialsLoaded, setCredentialsLoaded] = useState(false)
  const [credLabel, setCredLabel] = useState('')
  const [credExpiresDays, setCredExpiresDays] = useState('90')
  const [creatingCredential, setCreatingCredential] = useState(false)
  const [freshCredentialToken, setFreshCredentialToken] = useState('')
  const [disablingCredential, setDisablingCredential] = useState('')

  useEffect(() => {
    setDisplayNameDraft(user?.name || '')
  }, [user?.name])

  useEffect(() => {
    if (!user?.id || activeTab !== 'connections') return
    let cancelled = false
    setCredentialsLoaded(false)
    fetch('/api/account/login-credentials', { cache: 'no-store' })
      .then((res) => res.json().catch(() => null))
      .then((data) => {
        if (cancelled) return
        setAgentCredentials(Array.isArray(data?.credentials) ? data.credentials : [])
      })
      .catch(() => {
        if (!cancelled) setAgentCredentials([])
      })
      .finally(() => {
        if (!cancelled) setCredentialsLoaded(true)
      })
    return () => { cancelled = true }
  }, [user?.id, activeTab])

  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    setIdentitiesLoaded(false)
    setPointsLoaded(false)
    Promise.all([
      fetch('/api/account/identities', { cache: 'no-store' }),
      fetch('/api/account/oauth-grants', { cache: 'no-store' }),
      fetch('/api/points/me', { cache: 'no-store', credentials: 'same-origin' }),
    ]).then(async ([identityResponse, grantResponse, pointsResponse]) => ({
      identityResponse,
      identityData: await identityResponse.json().catch(() => null),
      grantData: grantResponse.ok ? await grantResponse.json().catch(() => null) : null,
      pointsData: pointsResponse.ok ? await pointsResponse.json().catch(() => null) : null,
    }))
      .then(({ identityResponse, identityData, grantData, pointsData }) => {
        if (cancelled) return
        if (!identityResponse.ok) throw new Error(identityData?.error || 'LOAD_FAILED')
        setIdentities(Array.isArray(identityData?.identities) ? identityData.identities : [])
        setOauthGrants(Array.isArray(grantData?.grants) ? grantData.grants : [])
        setPointsInfo(pointsData?.authed ? pointsData : null)
        setPlatformId(identityData?.account?.platformId || user.id || '')
      })
      .catch(() => {
        if (!cancelled) setLoadError('暂时无法读取已绑定的登录方式，请稍后刷新。')
      })
      .finally(() => {
        if (!cancelled) setIdentitiesLoaded(true)
        if (!cancelled) setPointsLoaded(true)
      })
    return () => { cancelled = true }
  }, [user?.id])

  const result = typeof window === 'undefined' ? '' : ['github', 'google', 'x', 'wechat'].map((key) => new URLSearchParams(window.location.search).get(key)).find(Boolean)
  const boundProviders = new Set(identities.map((identity) => identity.provider))
  const githubBound = boundProviders.has('github')
  const googleBound = boundProviders.has('google')
  const xBound = boundProviders.has('x')
  const wechatBound = boundProviders.has('wechat')
  const supabaseBound = boundProviders.has('supabase')

  async function createAgentCredential(event) {
    event.preventDefault()
    if (creatingCredential) return
    setActionError('')
    setFreshCredentialToken('')
    setCreatingCredential(true)
    try {
      const expiresDays = Number(credExpiresDays)
      const response = await fetch('/api/account/login-credentials', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          label: credLabel,
          expiresDays: Number.isFinite(expiresDays) ? expiresDays : 90,
        }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        const messages = {
          INVALID_LABEL: '请填写凭证名称（例如某智能体或脚本用途）。',
          CREDENTIAL_LIMIT: '有效凭证已达上限，请先停用不再使用的凭证。',
          RATE_LIMITED: '签发过于频繁，请稍后再试。',
        }
        throw new Error(messages[data?.error] || '签发失败，请稍后再试。')
      }
      setFreshCredentialToken(data?.token || '')
      setCredLabel('')
      if (data?.credential) {
        setAgentCredentials((current) => [data.credential, ...current])
      }
    } catch (error) {
      setActionError(String(error?.message || error))
    } finally {
      setCreatingCredential(false)
    }
  }

  async function disableAgentCredential(credentialId) {
    if (disablingCredential) return
    setActionError('')
    setDisablingCredential(credentialId)
    try {
      const response = await fetch(`/api/account/login-credentials?id=${encodeURIComponent(credentialId)}`, {
        method: 'DELETE',
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error === 'NOT_FOUND' ? '凭证不存在或已停用。' : '停用失败。')
      setAgentCredentials((current) =>
        current.map((row) => (row.id === credentialId
          ? { ...row, active: false, disabledAt: Date.now() }
          : row))
      )
    } catch (error) {
      setActionError(String(error?.message || error))
    } finally {
      setDisablingCredential('')
    }
  }

  async function copyFreshCredential() {
    if (!freshCredentialToken || typeof navigator?.clipboard?.writeText !== 'function') return
    try {
      await navigator.clipboard.writeText(freshCredentialToken)
    } catch {
      /* ignore */
    }
  }

  async function saveDisplayName(event) {
    event.preventDefault()
    if (savingDisplayName) return
    setDisplayNameNotice('')
    setActionError('')
    setSavingDisplayName(true)
    try {
      const response = await fetch('/api/account/profile', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: displayNameDraft }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        const messages = {
          INVALID_NAME: '昵称不能为空，且不超过 50 个字符。',
          NOT_FOUND: '账号资料尚未就绪，请重新登录后再试。',
        }
        throw new Error(messages[data?.error] || '保存失败，请稍后再试。')
      }
      await refresh()
      setDisplayNameNotice('昵称已更新。')
    } catch (error) {
      setActionError(String(error?.message || error))
    } finally {
      setSavingDisplayName(false)
    }
  }

  async function bindSupabaseEmail(event) {
    event.preventDefault()
    if (bindingSupabase) return
    setActionError('')
    setBindingSupabase(true)
    try {
      const response = await fetch('/api/account/identities/supabase-email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: supabaseEmail, password: supabasePassword }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error === 'EMAIL_NOT_CONFIRMED' ? '请先确认邮箱。' : data?.error === 'IDENTITY_ALREADY_BOUND' ? '该邮箱已绑定其他站内账号。' : '邮箱或密码无效，绑定失败。')
      setSupabasePassword('')
      const refreshed = await fetch('/api/account/identities', { cache: 'no-store' })
      const payload = await refreshed.json()
      if (refreshed.ok) setIdentities(Array.isArray(payload.identities) ? payload.identities : [])
    } catch (error) {
      setActionError(String(error?.message || error))
    } finally {
      setBindingSupabase(false)
    }
  }

  async function unbind(provider) {
    if (unlinking) return
    setActionError('')
    setUnlinking(provider)
    try {
      const response = await fetch(`/api/account/identities?provider=${encodeURIComponent(provider)}`, { method: 'DELETE' })
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        const messages = {
          LAST_LOGIN_METHOD: '至少保留一种登录方式，避免账号无法再次登录。',
          IDENTITY_CANNOT_BE_UNBOUND: '邮箱密码请在之后的安全设置中管理。',
        }
        throw new Error(messages[data?.error] || '解绑失败，请稍后重试。')
      }
      setIdentities((current) => current.filter((identity) => identity.provider !== provider))
    } catch (error) {
      setActionError(String(error?.message || error))
    } finally {
      setUnlinking('')
    }
  }

  async function revokeOAuthGrant(clientId) {
    if (revokingClient) return
    setActionError('')
    setRevokingClient(clientId)
    try {
      const response = await fetch(`/api/account/oauth-grants?client_id=${encodeURIComponent(clientId)}`, { method: 'DELETE' })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error || '撤销失败，请稍后重试。')
      setOauthGrants((current) => current.filter((grant) => grant.client_id !== clientId))
    } catch (error) {
      setActionError(String(error?.message || error))
    } finally {
      setRevokingClient('')
    }
  }

  if (!loading && !user) {
    return <main className="h5-account-page mx-auto w-full max-w-xl px-4 py-6 md:py-8 lg:py-20">
      <p className="hidden text-[11px] font-bold uppercase tracking-[0.18em] text-[#7a5b1e] dark:text-amber-300 md:block">Account</p>
      <h1 className="text-xl font-semibold tracking-tight text-[#1a1b17] dark:text-gray-100 md:mt-3 md:text-3xl">账号中心</h1>
      <p className="mt-2 max-w-md text-sm leading-6 text-[#65665d] dark:text-[#9aa6b6] md:mt-4 md:leading-7">请先登录，再查看个人资料、解锁记录或管理登录方式。</p>
      <Link href="/login?returnTo=/account" className="mt-6 inline-flex rounded-full bg-[#1f242b] px-4 py-2.5 text-sm font-medium text-white no-underline transition hover:bg-[#353c46]">去登录</Link>
    </main>
  }

  const unlocks = Array.isArray(pointsInfo?.unlocks) ? pointsInfo.unlocks : []
  const resourceEvents = Array.isArray(pointsInfo?.resourceEvents) ? pointsInfo.resourceEvents : []
  const tabs = [
    { id: 'overview', label: '资料概览' },
    { id: 'unlocks', label: '我已解锁' },
    { id: 'connections', label: '连接账号' },
    { id: 'access', label: '授权管理' },
  ]

  return <main className="h5-account-page mx-auto w-full max-w-[1080px] px-3 py-4 md:px-4 md:py-6 lg:py-14">
    <header>
      <h1 className="text-[20px] font-semibold tracking-tight text-[var(--site-ink)] md:text-[32px] lg:text-[38px]">个人资料</h1>
      <p className="mt-2 hidden text-[14px] text-[var(--site-muted)] md:block">管理站内身份、燃币权益与登录方式。</p>
    </header>

    <div className="mt-4 flex gap-5 overflow-x-auto border-b border-[var(--site-line)] md:mt-9 md:gap-7" role="tablist" aria-label="个人资料分类">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={activeTab === tab.id}
          onClick={() => setActiveTab(tab.id)}
          className={`relative shrink-0 px-1 pb-3 text-[14px] font-semibold transition ${
            activeTab === tab.id
              ? 'text-[var(--site-ink)] after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-[var(--site-green)]'
              : 'text-[var(--site-faint)] hover:text-[var(--site-muted)]'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>

    {result && RESULT_MESSAGES[result] ? <p className={`mt-6 border-l-2 py-1 pl-4 text-sm leading-6 ${result === 'belongs_to_other_account' || result === 'login_required' ? 'border-[#a34f47] text-[#8c3d34] dark:border-[#d58a82] dark:text-[#e9b7b0]' : 'border-[#638262] text-[#426440] dark:border-[#8bb585] dark:text-[#b3d6ae]'}`}>{RESULT_MESSAGES[result]}</p> : null}
    {actionError ? <p className="mt-6 border-l-2 border-[#a34f47] py-1 pl-4 text-sm text-[#a34f47]">{actionError}</p> : null}

    {activeTab === 'overview' ? (
      <div className="mt-4 space-y-3 md:mt-8 md:space-y-6" role="tabpanel">
        <section className="rounded-xl border border-[var(--site-line)] bg-[color-mix(in_srgb,var(--site-panel-strong)_62%,transparent)] p-3 md:rounded-2xl md:p-5 lg:p-6">
          <div className="flex flex-wrap items-center gap-3 sm:flex-nowrap sm:gap-5">
            <UserAvatar user={user} isOwner={false} size={56} />
            <div className="min-w-0 flex-1">
              <p className="hidden text-[12px] font-medium text-[var(--site-faint)] md:block">我的站内账号</p>
              <h2 className="truncate text-[16px] font-semibold text-[var(--site-ink)] md:mt-1 md:text-[20px]">{user?.name || user?.login || '已登录用户'}</h2>
              <p className="mt-0.5 truncate font-mono text-[12px] text-[var(--site-muted)] md:mt-1 md:text-[13px]">
                @{user?.login || user?.email || user?.id}
              </p>
            </div>
            <dl className="min-w-0 border-t border-[var(--site-line)] pt-4 sm:w-[46%] sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
              <div className="flex items-start justify-between gap-4">
                <dt className="text-[13px] text-[var(--site-faint)]">平台 ID</dt>
                <dd className="max-w-[70%] break-all text-right font-mono text-[12px] text-[var(--site-ink)]">
                  {platformId || user?.id || '读取中…'}
                </dd>
              </div>
              <div className="mt-3 flex items-center justify-between gap-4">
                <dt className="text-[13px] text-[var(--site-faint)]">登录方式</dt>
                <dd className="text-[13px] font-medium text-[var(--site-ink)]">{identitiesLoaded ? `${identities.length} 种` : '读取中…'}</dd>
              </div>
            </dl>
          </div>
          <form onSubmit={saveDisplayName} className="mt-5 border-t border-[var(--site-line)] pt-5">
            <label className="block">
              <span className="text-[13px] font-medium text-[var(--site-ink)]">昵称</span>
              <p className="mt-1 text-[12px] leading-5 text-[var(--site-muted)]">
                邮箱注册将自动分配趣味昵称；可在此修改，评论与站内展示会使用该名称。
              </p>
              <input
                type="text"
                maxLength={50}
                required
                value={displayNameDraft}
                onChange={(event) => setDisplayNameDraft(event.target.value)}
                className="mt-3 w-full rounded-lg border border-[var(--site-line)] bg-transparent px-3 py-2.5 text-sm text-[var(--site-ink)] outline-none transition focus:border-[var(--site-green)]"
              />
            </label>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={savingDisplayName || displayNameDraft.trim() === (user?.name || '').trim()}
                className="rounded-lg bg-[var(--site-ink)] px-4 py-2 text-sm font-medium text-[var(--page-bg)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {savingDisplayName ? '保存中…' : '保存昵称'}
              </button>
              {displayNameNotice ? <p className="text-sm text-[var(--site-green)]">{displayNameNotice}</p> : null}
            </div>
          </form>
        </section>

        <section className="account-metric-grid grid grid-cols-3 gap-2 md:gap-4" aria-label="账号权益概览">
          {[
            { label: '当前燃币', value: pointsLoaded ? (pointsInfo?.balance ?? 0) : '—', suffix: '枚', icon: IconCoin },
            { label: '已解锁资源', value: pointsLoaded ? unlocks.length : '—', suffix: '项', icon: IconLockOpen },
            { label: '资源领取记录', value: pointsLoaded ? resourceEvents.length : '—', suffix: '次', icon: IconDownload },
          ].map((metric) => {
            const Icon = metric.icon
            return <div key={metric.label} className="rounded-lg border border-[var(--site-line)] bg-[color-mix(in_srgb,var(--site-panel-strong)_55%,transparent)] p-2.5 md:rounded-2xl md:p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] text-[var(--site-muted)] md:text-[13px]">{metric.label}</p>
                <span className="hidden h-8 w-8 items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--site-green)_11%,var(--site-panel))] text-[var(--site-green)] md:inline-flex">
                  <Icon size={17} stroke={1.7} aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-[18px] font-semibold leading-none text-[var(--site-ink)] md:mt-5 md:text-[28px]">
                {metric.value}
                <span className="ml-1 text-[11px] font-medium text-[var(--site-faint)] md:ml-1.5 md:text-[12px]">{metric.suffix}</span>
              </p>
            </div>
          })}
        </section>

        <section className="rounded-xl border border-[var(--site-line)] bg-[color-mix(in_srgb,var(--site-panel-strong)_58%,transparent)] p-3 md:rounded-2xl md:p-5 lg:p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-[17px] font-semibold text-[var(--site-ink)]">已解锁资源</h2>
              <p className="mt-1 text-[13px] text-[var(--site-muted)]">解锁后永久保留在当前账号中。</p>
            </div>
            <Link href="/ranbi" className="shrink-0 text-[12px] font-medium text-[var(--site-accent)] no-underline hover:underline">
              查看燃币说明
            </Link>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('unlocks')}
            className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--site-accent)] hover:underline"
          >
            查看解锁和领取记录 <IconArrowRight size={14} aria-hidden="true" />
          </button>
        </section>
      </div>
    ) : null}

    {activeTab === 'unlocks' ? (
      <div className="mt-4 md:mt-8" role="tabpanel">
        <AccountUnlocksPanel loaded={pointsLoaded} data={pointsInfo} />
      </div>
    ) : null}

    {activeTab === 'connections' ? (
      <div className="mt-4 grid gap-3 lg:grid-cols-2 md:mt-8 md:gap-6" role="tabpanel">
        <section className="rounded-xl border border-[var(--site-line)] p-3 md:rounded-2xl md:p-5 lg:p-6">
          <h2 className="text-[17px] font-semibold text-[var(--site-ink)]">已连接账号</h2>
          <p className="mt-1 text-[13px] leading-6 text-[var(--site-muted)]">这些方式均可登录同一个站内账号。</p>
          <div className="mt-5 border-t border-[var(--site-line)]">
            {loadError ? <p className="py-4 text-sm text-[#a34f47]">{loadError}</p> : null}
            {!loadError && !identitiesLoaded ? <p className="py-4 text-sm text-[var(--site-muted)]">正在读取登录方式…</p> : null}
            {identities.map((identity) => {
              const canUnbind = !['email', 'credential', 'supabase'].includes(identity.provider) && identities.length > 1
              return <div key={`${identity.provider}:${identity.provider_account_id}`} className="flex items-center gap-3 border-b border-[var(--site-line)] py-4">
                <span className="min-w-16 text-[14px] font-medium text-[var(--site-ink)]">{identityName(identity)}</span>
                <span className="min-w-0 flex-1 truncate text-[12px] text-[var(--site-muted)]">{identity.provider_name || identity.provider_login || '已绑定'}</span>
                {identity.provider === 'email' ? <span className="text-[11px] text-[var(--site-faint)]">邮箱凭据</span> : identity.provider === 'credential' ? <span className="text-[11px] text-[var(--site-faint)]">凭证登录</span> : canUnbind ? <button type="button" onClick={() => unbind(identity.provider)} disabled={Boolean(unlinking)} className="text-[11px] text-[#a34f47] disabled:opacity-50">{unlinking === identity.provider ? '解绑中…' : '解绑'}</button> : <span className="text-[11px] text-[var(--site-faint)]">主要方式</span>}
              </div>
            })}
          </div>
        </section>

        <section className="rounded-xl border border-[var(--site-line)] p-3 md:rounded-2xl md:p-5 lg:p-6">
          <h2 className="text-[17px] font-semibold text-[var(--site-ink)]">添加登录方式</h2>
          <p className="mt-1 text-[13px] leading-6 text-[var(--site-muted)]">第三方身份只作为登录凭据，不会自动合并不同账号。</p>
          <div className="mt-5 border-t border-[var(--site-line)]">
            {!identitiesLoaded ? <p className="py-4 text-sm text-[var(--site-muted)]">正在读取可添加方式…</p> : <>
              {!githubBound ? <Link href="/api/auth/login?provider=github&intent=bind&returnTo=%2Faccount" className="flex items-center justify-between border-b border-[var(--site-line)] py-4 text-[14px] font-medium text-[var(--site-ink)] no-underline"><span>GitHub</span><span className="text-[12px] text-[var(--site-muted)]">绑定 →</span></Link> : null}
              {!googleBound ? <Link href="/api/auth/login?provider=google&intent=bind&returnTo=%2Faccount" className="flex items-center justify-between border-b border-[var(--site-line)] py-4 text-[14px] font-medium text-[var(--site-ink)] no-underline"><span>Google</span><span className="text-[12px] text-[var(--site-muted)]">绑定 →</span></Link> : null}
              {!xBound ? <Link href="/api/auth/login?provider=x&intent=bind&returnTo=%2Faccount" className="flex items-center justify-between border-b border-[var(--site-line)] py-4 text-[14px] font-medium text-[var(--site-ink)] no-underline"><span>X</span><span className="text-[12px] text-[var(--site-muted)]">绑定 →</span></Link> : null}
              {!wechatBound && WECHAT_LOGIN_ENABLED ? <Link href="/api/auth/login?provider=wechat&intent=bind&returnTo=%2Faccount" className="flex items-center justify-between border-b border-[var(--site-line)] py-4 text-[14px] font-medium text-[var(--site-ink)] no-underline"><span>微信</span><span className="text-[12px] text-[var(--site-muted)]">绑定 →</span></Link> : null}
              {supabaseEmailEnabled && !supabaseBound ? <form onSubmit={bindSupabaseEmail} className="space-y-3 border-b border-[var(--site-line)] py-4">
                <p className="text-sm font-medium text-[var(--site-ink)]">绑定邮箱登录</p>
                <p className="text-xs text-[var(--site-muted)]">先注册并确认邮箱，再在此输入邮箱密码。绑定后使用邮箱登录会进入当前账号。</p>
                <input type="email" required autoComplete="email" value={supabaseEmail} onChange={(event) => setSupabaseEmail(event.target.value)} placeholder="邮箱" className="w-full rounded-lg border border-[var(--site-line)] bg-transparent px-3 py-2 text-sm" />
                <input type="password" required autoComplete="current-password" value={supabasePassword} onChange={(event) => setSupabasePassword(event.target.value)} placeholder="邮箱登录密码" className="w-full rounded-lg border border-[var(--site-line)] bg-transparent px-3 py-2 text-sm" />
                <button type="submit" disabled={bindingSupabase} className="rounded-lg bg-[var(--site-ink)] px-4 py-2 text-sm text-[var(--page-bg)] disabled:opacity-50">{bindingSupabase ? '绑定中…' : '验证并绑定'}</button>
                <Link href="/register" className="ml-3 text-xs underline">还没有邮箱账号？先注册</Link>
              </form> : null}
              {githubBound && googleBound && xBound && (wechatBound || !WECHAT_LOGIN_ENABLED) ? <p className="py-4 text-[13px] text-[var(--site-muted)]">当前可用的登录方式均已添加。</p> : null}
            </>}
          </div>
        </section>

        <section className="rounded-xl border border-[var(--site-line)] p-3 lg:col-span-2 md:rounded-2xl md:p-5 lg:p-6">
          <h2 className="text-[17px] font-semibold text-[var(--site-ink)]">智能体登录凭证</h2>
          <p className="mt-1 text-[13px] leading-6 text-[var(--site-muted)]">
            签发后把整段凭证交给智能体或脚本；在
            {' '}
            <Link href="/login" className="font-medium text-[var(--site-accent)] underline-offset-2 hover:underline">登录页</Link>
            {' '}
            展开「使用登录凭证」粘贴即可进入当前账号。明文只显示一次，请立即复制保存。
          </p>

          <form onSubmit={createAgentCredential} className="mt-5 grid gap-3 border-t border-[var(--site-line)] pt-5 sm:grid-cols-[1fr_120px_auto] sm:items-end">
            <label className="block sm:col-span-1">
              <span className="text-[12px] font-medium text-[var(--site-ink)]">用途名称</span>
              <input
                type="text"
                required
                maxLength={80}
                value={credLabel}
                onChange={(event) => setCredLabel(event.target.value)}
                placeholder="例如：本地 Cursor 智能体"
                className="mt-1.5 w-full rounded-lg border border-[var(--site-line)] bg-transparent px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-medium text-[var(--site-ink)]">有效天数</span>
              <input
                type="number"
                min={1}
                max={365}
                value={credExpiresDays}
                onChange={(event) => setCredExpiresDays(event.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[var(--site-line)] bg-transparent px-3 py-2 text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={creatingCredential}
              className="h-[42px] rounded-lg bg-[var(--site-ink)] px-4 text-sm font-medium text-[var(--page-bg)] disabled:opacity-50"
            >
              {creatingCredential ? '签发中…' : '签发凭证'}
            </button>
          </form>

          {freshCredentialToken ? (
            <div className="mt-4 rounded-lg border border-[#638262]/40 bg-[color-mix(in_srgb,var(--site-green)_8%,var(--site-panel))] p-3">
              <p className="text-[12px] font-medium text-[var(--site-ink)]">新凭证（仅显示一次）</p>
              <code className="mt-2 block break-all rounded-md bg-[var(--page-bg)] px-2 py-2 font-mono text-[11px] leading-5 text-[var(--site-ink)]">
                {freshCredentialToken}
              </code>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={copyFreshCredential} className="rounded-md border border-[var(--site-line)] px-3 py-1.5 text-[12px]">
                  复制凭证
                </button>
                <button type="button" onClick={() => setFreshCredentialToken('')} className="text-[12px] text-[var(--site-muted)]">
                  我已保存，关闭
                </button>
              </div>
            </div>
          ) : null}

          <div className="mt-5 border-t border-[var(--site-line)]">
            {!credentialsLoaded ? <p className="py-4 text-sm text-[var(--site-muted)]">正在读取已签发的凭证…</p> : null}
            {credentialsLoaded && !agentCredentials.length ? (
              <p className="py-4 text-[13px] text-[var(--site-muted)]">还没有签发过凭证。</p>
            ) : null}
            {agentCredentials.map((row) => (
              <div key={row.id} className="flex flex-wrap items-center gap-3 border-b border-[var(--site-line)] py-3 text-[12px]">
                <span className="min-w-0 flex-1 font-medium text-[var(--site-ink)]">{row.label || row.id}</span>
                <span className="font-mono text-[var(--site-faint)]">{row.id}</span>
                <span className="text-[var(--site-muted)]">
                  {row.active ? '有效' : '已停用'}
                  {row.expiresAt ? ` · 至 ${formatTime(row.expiresAt)}` : ' · 长期'}
                  {row.useCount ? ` · 已用 ${row.useCount} 次` : ''}
                </span>
                {row.active ? (
                  <button
                    type="button"
                    disabled={disablingCredential === row.id}
                    onClick={() => disableAgentCredential(row.id)}
                    className="text-[#a34f47] disabled:opacity-50"
                  >
                    {disablingCredential === row.id ? '停用中…' : '停用'}
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      </div>
    ) : null}

    {activeTab === 'access' ? (
      <div className="mt-4 md:mt-8" role="tabpanel">
        <section className="max-w-2xl rounded-xl border border-[var(--site-line)] p-3 md:rounded-2xl md:p-5 lg:p-6">
          <h2 className="text-[17px] font-semibold text-[var(--site-ink)]">智能体授权</h2>
          <p className="mt-1 text-[13px] leading-6 text-[var(--site-muted)]">管理已获得本站 MCP 权限的客户端。</p>
          <div className="mt-5 border-t border-[var(--site-line)]">
            {oauthGrants.length ? oauthGrants.map((grant) => <div key={`${grant.client_id}:${grant.resource}`} className="flex items-center gap-4 border-b border-[var(--site-line)] py-4">
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-medium text-[var(--site-ink)]">{grant.client_name || 'MCP Client'}</span>
                <span className="mt-1 block truncate font-mono text-[10px] text-[var(--site-faint)]">{grant.scope}</span>
              </span>
              <button type="button" onClick={() => revokeOAuthGrant(grant.client_id)} disabled={Boolean(revokingClient)} className="text-[11px] text-[#a34f47] disabled:opacity-50">{revokingClient === grant.client_id ? '撤销中…' : '撤销访问'}</button>
            </div>) : <p className="py-4 text-[13px] text-[var(--site-muted)]">暂无已授权的 MCP 客户端。</p>}
          </div>
        </section>
      </div>
    ) : null}
  </main>
}
