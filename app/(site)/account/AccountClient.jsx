'use client'

import Link from 'next/link'
import { useEffect, useId, useState } from 'react'
import { IconArrowRight } from '@tabler/icons-react'

import {
  ACCOUNT_DEACTIVATION_CONFIRM_PHRASE,
  ACCOUNT_DEACTIVATION_GRACE_MS,
} from '../../../lib/auth/accountDeactivation.constants'
import { useSessionAccount } from '../components/SessionProvider'
import UserAvatar from '../components/UserAvatar'
import AccountHubSection from './AccountHubSection'
import AccountUnlocksPanel from './AccountUnlocksPanel'
import styles from './account.module.css'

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
  const [freshCredentialConsumed, setFreshCredentialConsumed] = useState(false)
  const [disablingCredential, setDisablingCredential] = useState('')
  const [deactivateConfirm, setDeactivateConfirm] = useState('')
  const [deactivating, setDeactivating] = useState(false)
  const [deactivateModalOpen, setDeactivateModalOpen] = useState(false)
  const deactivateDialogTitleId = useId()
  const deactivateGraceDays = Math.round(ACCOUNT_DEACTIVATION_GRACE_MS / (24 * 60 * 60 * 1000))

  function openDeactivateModal() {
    setDeactivateConfirm('')
    setDeactivateModalOpen(true)
  }

  function closeDeactivateModal() {
    if (deactivating) return
    setDeactivateModalOpen(false)
    setDeactivateConfirm('')
  }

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
    setFreshCredentialConsumed(false)
    setCreatingCredential(true)
    try {
      const expiresDays = Number(credExpiresDays)
      const response = await fetch('/api/account/login-credentials', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          label: credLabel,
          expiresDays: Number.isFinite(expiresDays) ? expiresDays : 90,
        }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        const messages = {
          INVALID_LABEL: '请填写凭证名称（例如某智能体或脚本用途）。',
          INVALID_EXPIRES: '有效天数需在 1～365 之间。',
          CREDENTIAL_LIMIT: '有效凭证已达上限，请先停用不再使用的凭证。',
          RATE_LIMITED: '签发过于频繁，请稍后再试。',
          LOGIN_REQUIRED: '登录已过期，请刷新后重试。',
          CREDENTIAL_CREATE_FAILED: '凭证生成失败，请刷新后重试。',
          CREDENTIAL_STORAGE_FAILED: '凭证写入失败，请稍后再试。',
          CREDENTIAL_STORAGE_UNAVAILABLE: '账号存储暂时不可用，请稍后再试。',
        }
        const base = messages[data?.error] || `签发失败（${data?.error || response.status}）。`
        const detail = data?.detail ? ` ${data.detail}` : ''
        throw new Error(`${base}${detail}`)
      }
      setFreshCredentialConsumed(false)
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
    if (freshCredentialConsumed || !freshCredentialToken) return
    const value = freshCredentialToken
    try {
      if (typeof navigator?.clipboard?.writeText === 'function') {
        await navigator.clipboard.writeText(value)
      } else {
        const input = document.createElement('textarea')
        input.value = value
        input.style.position = 'fixed'
        input.style.opacity = '0'
        document.body.appendChild(input)
        input.select()
        const copied = document.execCommand('copy')
        input.remove()
        if (!copied) throw new Error('COPY_FAILED')
      }
      setFreshCredentialToken('')
      setFreshCredentialConsumed(true)
    } catch {
      setActionError('复制失败，请检查浏览器剪贴板权限后重试。')
    }
  }

  function dismissFreshCredential() {
    if (freshCredentialConsumed) {
      setFreshCredentialConsumed(false)
      return
    }
    if (!freshCredentialToken) return
    const ok = window.confirm('尚未复制凭证。关闭后本页无法再次显示明文，只能新建一条凭证。仍要关闭？')
    if (!ok) return
    setFreshCredentialToken('')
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

  async function deactivateAccount(event) {
    event.preventDefault()
    if (deactivating) return
    setActionError('')
    setDeactivating(true)
    try {
      const response = await fetch('/api/account/deactivate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ confirm: deactivateConfirm }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        const messages = {
          LOGIN_REQUIRED: '请重新登录后再试。',
          OWNER_CANNOT_DEACTIVATE: '站长账号不能自助注销。',
          CONFIRM_PHRASE_MISMATCH: `请在下方输入「${ACCOUNT_DEACTIVATION_CONFIRM_PHRASE}」以确认。`,
          ALREADY_DEACTIVATED: '账号已处于注销状态。',
        }
        throw new Error(messages[data?.error] || '注销失败，请稍后再试。')
      }
      window.location.href = '/'
    } catch (error) {
      setActionError(String(error?.message || error))
    } finally {
      setDeactivating(false)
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
    return (
      <main className={`h5-account-page ${styles.page} ${styles.emptyGuest} px-4 py-10 md:py-16`}>
        <p className={styles.kicker}>Account</p>
        <h1 className={styles.title}>账号中心</h1>
        <p className={styles.subtitle}>请先登录，再查看个人资料、解锁记录或管理登录方式。</p>
        <Link href="/login?returnTo=/account" className={`${styles.btnPrimary} mt-6 inline-flex no-underline`}>去登录</Link>
      </main>
    )
  }

  const unlocks = Array.isArray(pointsInfo?.unlocks) ? pointsInfo.unlocks : []
  const resourceEvents = Array.isArray(pointsInfo?.resourceEvents) ? pointsInfo.resourceEvents : []
  const tabs = [
    { id: 'overview', label: '资料概览' },
    { id: 'unlocks', label: '我已解锁' },
    { id: 'connections', label: '连接账号' },
    { id: 'access', label: '授权管理' },
  ]

  return (
    <main className={`h5-account-page ${styles.page} mx-auto w-full max-w-[1080px] px-3 py-5 md:px-5 md:py-8 lg:py-12`}>
    <header>
      <p className={styles.kicker}>Account</p>
      <h1 className={styles.title}>个人资料</h1>
      <p className={styles.subtitle}>管理站内身份、燃币权益、登录方式与智能体凭证。</p>
    </header>

    <div className={styles.tabList} role="tablist" aria-label="个人资料分类">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={activeTab === tab.id}
          onClick={() => setActiveTab(tab.id)}
          className={activeTab === tab.id ? `${styles.tab} ${styles.tabActive}` : styles.tab}
        >
          {tab.label}
        </button>
      ))}
    </div>

    {result && RESULT_MESSAGES[result] ? (
      <p className={`${styles.alert} ${result === 'belongs_to_other_account' || result === 'login_required' ? styles.alertError : ''}`}>
        {RESULT_MESSAGES[result]}
      </p>
    ) : null}
    {actionError ? <p className={`${styles.alert} ${styles.alertError}`}>{actionError}</p> : null}

    {activeTab === 'overview' ? (
      <div className={`${styles.panel} ${styles.stack}`} role="tabpanel">
        <section className={styles.card}>
          <div className={styles.profileRow}>
            <div className={styles.profileMain}>
              <UserAvatar user={user} isOwner={false} size={56} />
              <div className="min-w-0 flex-1">
                <h2 className={styles.profileName}>{user?.name || user?.login || '已登录用户'}</h2>
                <p className={styles.profileHandle}>@{user?.login || user?.email || user?.id}</p>
              </div>
            </div>
            <dl className={styles.metaList}>
              <div className={styles.metaItem}>
                <dt className={styles.metaLabel}>平台 ID</dt>
                <dd className={styles.metaValue}>{platformId || user?.id || '读取中…'}</dd>
              </div>
              <div className={styles.metaItem}>
                <dt className={styles.metaLabel}>登录方式</dt>
                <dd className={styles.metaValue}>{identitiesLoaded ? `${identities.length} 种` : '读取中…'}</dd>
              </div>
            </dl>
          </div>
          <form onSubmit={saveDisplayName} className={styles.divider}>
            <label className="block">
              <span className={styles.fieldLabel}>昵称</span>
              <p className={styles.fieldHint}>评论与站内展示使用此名称。</p>
              <input
                type="text"
                maxLength={50}
                required
                value={displayNameDraft}
                onChange={(event) => setDisplayNameDraft(event.target.value)}
                className={styles.input}
              />
            </label>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={savingDisplayName || displayNameDraft.trim() === (user?.name || '').trim()}
                className={styles.btnPrimary}
              >
                {savingDisplayName ? '保存中…' : '保存昵称'}
              </button>
              {displayNameNotice ? <p className="text-sm text-[var(--site-green)]">{displayNameNotice}</p> : null}
            </div>
          </form>
        </section>

        <section className={styles.statGrid} aria-label="账号权益概览">
          {[
            { label: '当前燃币', value: pointsLoaded ? (pointsInfo?.balance ?? 0) : '—', suffix: '枚' },
            { label: '已解锁', value: pointsLoaded ? unlocks.length : '—', suffix: '项' },
            { label: '领取记录', value: pointsLoaded ? resourceEvents.length : '—', suffix: '次' },
          ].map((metric) => (
            <div key={metric.label} className={styles.statCard}>
              <p className={styles.statLabel}>{metric.label}</p>
              <p className={styles.statValue}>
                {metric.value}
                <span className={styles.statSuffix}>{metric.suffix}</span>
              </p>
            </div>
          ))}
        </section>

        <section className={styles.card}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className={styles.cardTitle}>已解锁资源</h2>
              <p className={styles.cardDesc}>解锁后永久保留在当前账号中。</p>
            </div>
            <Link href="/ranbi" className="text-[12px] font-medium text-[var(--site-accent)] no-underline hover:underline">
              燃币说明
            </Link>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('unlocks')}
            className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--site-accent)] hover:underline"
          >
            查看完整记录 <IconArrowRight size={14} aria-hidden="true" />
          </button>
        </section>

        <AccountHubSection />

        <p className={styles.deactivateEntryWrap}>
          <button
            type="button"
            onClick={openDeactivateModal}
            className={styles.deactivateEntry}
            aria-haspopup="dialog"
            aria-expanded={deactivateModalOpen}
          >
            注销账号
          </button>
        </p>
      </div>
    ) : null}

    {activeTab === 'unlocks' ? (
      <div className={styles.panel} role="tabpanel">
        <AccountUnlocksPanel loaded={pointsLoaded} data={pointsInfo} />
      </div>
    ) : null}

    {activeTab === 'connections' ? (
      <div className={`${styles.panel} ${styles.grid2}`} role="tabpanel">
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>已连接账号</h2>
          <p className={styles.cardDesc}>这些方式均可登录同一个站内账号。</p>
          <div className={styles.rowList}>
            {loadError ? <p className={`${styles.alert} ${styles.alertError} mt-0`}>{loadError}</p> : null}
            {!loadError && !identitiesLoaded ? <p className="py-4 text-sm text-[var(--site-muted)]">正在读取登录方式…</p> : null}
            {identities.map((identity) => {
              const canUnbind = !['email', 'credential', 'supabase'].includes(identity.provider) && identities.length > 1
              return (
                <div key={`${identity.provider}:${identity.provider_account_id}`} className={styles.rowItem}>
                  <span className={styles.rowTitle}>{identityName(identity)}</span>
                  <span className={`${styles.rowMeta} truncate`}>{identity.provider_name || identity.provider_login || '已绑定'}</span>
                  {identity.provider === 'email' ? <span className={styles.badge}>邮箱凭据</span> : identity.provider === 'credential' ? <span className={styles.badge}>凭证登录</span> : canUnbind ? <button type="button" onClick={() => unbind(identity.provider)} disabled={Boolean(unlinking)} className={styles.rowAction}>{unlinking === identity.provider ? '解绑中…' : '解绑'}</button> : <span className={styles.badge}>主要方式</span>}
                </div>
              )
            })}
          </div>
        </section>

        <section className={styles.card}>
          <h2 className={styles.cardTitle}>添加登录方式</h2>
          <p className={styles.cardDesc}>第三方身份只作为登录凭据，不会自动合并不同账号。</p>
          <div className={styles.rowList}>
            {!identitiesLoaded ? <p className="py-4 text-sm text-[var(--site-muted)]">正在读取可添加方式…</p> : <>
              {!githubBound ? <Link href="/api/auth/login?provider=github&intent=bind&returnTo=%2Faccount" className={styles.bindLink}><span>GitHub</span><span>绑定 →</span></Link> : null}
              {!googleBound ? <Link href="/api/auth/login?provider=google&intent=bind&returnTo=%2Faccount" className={styles.bindLink}><span>Google</span><span>绑定 →</span></Link> : null}
              {!xBound ? <Link href="/api/auth/login?provider=x&intent=bind&returnTo=%2Faccount" className={styles.bindLink}><span>X</span><span>绑定 →</span></Link> : null}
              {!wechatBound && WECHAT_LOGIN_ENABLED ? <Link href="/api/auth/login?provider=wechat&intent=bind&returnTo=%2Faccount" className={styles.bindLink}><span>微信</span><span>绑定 →</span></Link> : null}
              {supabaseEmailEnabled && !supabaseBound ? <form onSubmit={bindSupabaseEmail} className={`${styles.rowItem} flex-col !items-stretch gap-3`}>
                <p className={styles.rowTitle}>绑定邮箱登录</p>
                <p className={styles.fieldHint}>先注册并确认邮箱，再在此输入邮箱密码。</p>
                <input type="email" required autoComplete="email" value={supabaseEmail} onChange={(event) => setSupabaseEmail(event.target.value)} placeholder="邮箱" className={styles.input} />
                <input type="password" required autoComplete="current-password" value={supabasePassword} onChange={(event) => setSupabasePassword(event.target.value)} placeholder="邮箱登录密码" className={styles.input} />
                <div className="flex flex-wrap items-center gap-3">
                  <button type="submit" disabled={bindingSupabase} className={styles.btnPrimary}>{bindingSupabase ? '绑定中…' : '验证并绑定'}</button>
                  <Link href={`/login?returnTo=${encodeURIComponent('/account')}`} className="text-xs text-[var(--site-accent)] underline-offset-2 hover:underline">用邮箱登录或注册</Link>
                </div>
              </form> : null}
              {githubBound && googleBound && xBound && (wechatBound || !WECHAT_LOGIN_ENABLED) ? <p className="py-4 text-[13px] text-[var(--site-muted)]">当前可用的登录方式均已添加。</p> : null}
            </>}
          </div>
        </section>

        <section className={`${styles.card} ${styles.span2}`}>
          <h2 className={styles.cardTitle}>智能体登录凭证</h2>
          <p className={styles.cardDesc}>
            签发后把整段凭证交给智能体或脚本；在{' '}
            <Link href="/login" className="font-medium text-[var(--site-accent)] underline-offset-2 hover:underline">登录页</Link>
            {' '}展开「使用登录凭证」粘贴即可。明文只显示一次。
          </p>

          <form onSubmit={createAgentCredential} className={styles.issueForm}>
            <label className="block">
              <span className={styles.fieldLabel}>用途名称</span>
              <input
                type="text"
                required
                maxLength={80}
                value={credLabel}
                onChange={(event) => setCredLabel(event.target.value)}
                placeholder="例如：本地 Cursor 智能体"
                className={styles.input}
              />
            </label>
            <label className="block">
              <span className={styles.fieldLabel}>有效天数</span>
              <input
                type="number"
                min={1}
                max={365}
                value={credExpiresDays}
                onChange={(event) => setCredExpiresDays(event.target.value)}
                className={styles.input}
              />
            </label>
            <button type="submit" disabled={creatingCredential} className={`${styles.btnPrimary} sm:mb-[2px]`}>
              {creatingCredential ? '签发中…' : '签发凭证'}
            </button>
          </form>

          {freshCredentialToken || freshCredentialConsumed ? (
            <div className={freshCredentialConsumed ? `${styles.tokenBanner} ${styles.tokenBannerDone}` : styles.tokenBanner}>
              {freshCredentialConsumed ? (
                <>
                  <p className={styles.fieldLabel}>凭证已复制</p>
                  <p className={styles.fieldHint}>明文已从本页移除，无法再次复制。若丢失，请新建一条凭证。</p>
                  <button type="button" onClick={dismissFreshCredential} className={`${styles.btnGhost} mt-2`}>知道了</button>
                </>
              ) : (
                <>
                  <p className={styles.fieldLabel}>新凭证（仅显示一次）</p>
                  <p className={styles.fieldHint}>请先复制；复制后本页不再显示明文，且不能再次复制。</p>
                  <code className={styles.tokenCode}>{freshCredentialToken}</code>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" onClick={copyFreshCredential} className={styles.btnGhost}>复制凭证</button>
                    <button type="button" onClick={dismissFreshCredential} className="text-[12px] text-[var(--site-muted)]">暂不复制，关闭</button>
                  </div>
                </>
              )}
            </div>
          ) : null}

          <div className={styles.rowList}>
            {!credentialsLoaded ? <p className="py-4 text-sm text-[var(--site-muted)]">正在读取已签发的凭证…</p> : null}
            {credentialsLoaded && !agentCredentials.length ? (
              <p className="py-4 text-[13px] text-[var(--site-muted)]">还没有签发过凭证。</p>
            ) : null}
            {agentCredentials.map((row) => (
              <div key={row.id} className={styles.rowItem}>
                <span className={`${styles.rowTitle} min-w-0 flex-1`}>{row.label || row.id}</span>
                <span className={`${styles.badge} font-mono`}>{row.id}</span>
                <span className={styles.rowMeta}>
                  {row.active ? '有效' : '已停用'}
                  {row.expiresAt ? ` · 至 ${formatTime(row.expiresAt)}` : ' · 长期'}
                  {row.useCount ? ` · 已用 ${row.useCount} 次` : ''}
                </span>
                {row.active ? (
                  <button
                    type="button"
                    disabled={disablingCredential === row.id}
                    onClick={() => disableAgentCredential(row.id)}
                    className={styles.rowAction}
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
      <div className={styles.panel} role="tabpanel">
        <section className={`${styles.card} max-w-2xl`}>
          <h2 className={styles.cardTitle}>智能体授权</h2>
          <p className={styles.cardDesc}>管理已获得本站 MCP 权限的客户端。</p>
          <div className={styles.rowList}>
            {oauthGrants.length ? oauthGrants.map((grant) => (
              <div key={`${grant.client_id}:${grant.resource}`} className={styles.rowItem}>
                <span className="min-w-0 flex-1">
                  <span className={`block ${styles.rowTitle}`}>{grant.client_name || 'MCP Client'}</span>
                  <span className="mt-1 block truncate font-mono text-[10px] text-[var(--site-faint)]">{grant.scope}</span>
                </span>
                <button type="button" onClick={() => revokeOAuthGrant(grant.client_id)} disabled={Boolean(revokingClient)} className={styles.rowAction}>{revokingClient === grant.client_id ? '撤销中…' : '撤销访问'}</button>
              </div>
            )) : <p className="py-4 text-[13px] text-[var(--site-muted)]">暂无已授权的 MCP 客户端。</p>}
          </div>
        </section>
      </div>
    ) : null}

    {deactivateModalOpen ? (
      <div className="fixed inset-0 z-[120] flex items-end justify-center p-4 sm:items-center sm:p-6">
        <button
          type="button"
          className="absolute inset-0 bg-black/40 dark:bg-black/55"
          aria-label="关闭"
          onClick={closeDeactivateModal}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={deactivateDialogTitleId}
          className={`${styles.dangerCard} relative z-[1] w-full max-w-md rounded-2xl p-5 shadow-[0_24px_64px_color-mix(in_srgb,#000_22%,transparent)]`}
        >
          <div className="flex items-start justify-between gap-3">
            <h2 id={deactivateDialogTitleId} className={styles.dangerTitle}>注销账号</h2>
            <button
              type="button"
              onClick={closeDeactivateModal}
              disabled={deactivating}
              className="shrink-0 border-0 bg-transparent p-1 text-[13px] text-[var(--site-faint)] hover:text-[var(--site-muted)]"
              aria-label="关闭"
            >
              关闭
            </button>
          </div>
          <p className={styles.dangerDesc}>
            注销后立即退出，原登录方式在 {deactivateGraceDays} 天内不可用；期满后可使用同一邮箱或第三方身份重新注册为新账号。评论、燃币与解锁记录仍保留在站点审计数据中，不会公开显示你的昵称。
          </p>
          <form onSubmit={deactivateAccount} className="mt-3 space-y-3">
            <label className="block">
              <span className={styles.fieldLabel}>输入「{ACCOUNT_DEACTIVATION_CONFIRM_PHRASE}」确认</span>
              <input
                type="text"
                value={deactivateConfirm}
                onChange={(event) => setDeactivateConfirm(event.target.value)}
                autoComplete="off"
                className={styles.input}
              />
            </label>
            <button
              type="submit"
              disabled={deactivating || deactivateConfirm.trim() !== ACCOUNT_DEACTIVATION_CONFIRM_PHRASE}
              className={styles.dangerBtn}
            >
              {deactivating ? '处理中…' : '确认注销并退出'}
            </button>
          </form>
        </div>
      </div>
    ) : null}
  </main>
  )
}
