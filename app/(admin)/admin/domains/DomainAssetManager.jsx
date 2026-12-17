'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { IconInfoCircle, IconSearch } from '@tabler/icons-react'

import { AdminButton, AdminPage, EmptyState, Section, StatCard, StatusPill } from '../../components/ui'
import {
  DOMAIN_HOLDER_TYPES,
  DOMAIN_STATUSES,
  daysUntilExpiry,
  dnsProviderOf,
  expiryState,
  parseDomainTime,
} from '../../../../lib/site/domainAssetRegistry'

const ALIYUN_DOMAIN_CONSOLE = 'https://dc.console.aliyun.com/next/index#/domain-list/all'

const controlClass = 'mt-1.5 w-full rounded-lg border border-[var(--admin-line)] bg-white px-3 py-2 text-sm text-[var(--admin-ink)] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#10161f]'

const BLANK_DOMAIN = {
  domain: '',
  role: '',
  status: 'active',
  holderType: 'personal',
  holderMasked: '',
  registeredAt: '',
  expiresAt: '',
  autoRenew: false,
  group: '',
  nameservers: '',
  providerStatus: '正常',
  publicVisible: false,
  notes: '',
}

function toForm(asset) {
  return { ...asset, nameservers: (asset.nameservers || []).join(' | ') }
}

function Field({ label, hint, className = '', children }) {
  return (
    <label className={`block text-xs font-medium text-[var(--admin-muted)] ${className}`}>
      <span>{label}</span>
      {hint ? <span className="ml-1 font-normal text-[#95978c] dark:text-gray-600">{hint}</span> : null}
      {children}
    </label>
  )
}

function expiryBadge(asset, now) {
  const state = expiryState(asset, now)
  const days = daysUntilExpiry(asset, now)
  if (state === 'expired') return { tone: 'danger', text: `已过期 ${Math.abs(days)} 天` }
  if (state === 'expiring') return { tone: 'warning', text: `还有 ${days} 天到期` }
  if (state === 'soon') return { tone: 'info', text: `${days} 天后到期` }
  if (state === 'healthy') return { tone: 'success', text: DOMAIN_STATUSES[asset.status] || '持有中' }
  if (state === 'archived') return { tone: 'neutral', text: DOMAIN_STATUSES.archived }
  return { tone: 'neutral', text: '到期未填' }
}

function sortAssets(domains) {
  return [...domains].sort((left, right) => {
    if ((left.status === 'archived') !== (right.status === 'archived')) return left.status === 'archived' ? 1 : -1
    const leftTime = parseDomainTime(left.expiresAt)
    const rightTime = parseDomainTime(right.expiresAt)
    const leftRank = Number.isFinite(leftTime) ? leftTime : Number.MAX_SAFE_INTEGER
    const rightRank = Number.isFinite(rightTime) ? rightTime : Number.MAX_SAFE_INTEGER
    if (leftRank !== rightRank) return leftRank - rightRank
    return left.domain.localeCompare(right.domain)
  })
}

export default function DomainAssetManager() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [expiryFilter, setExpiryFilter] = useState('')
  const [selectedDomain, setSelectedDomain] = useState('')
  const [draft, setDraft] = useState(null)
  const [creating, setCreating] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/admin/domains', { cache: 'no-store' })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || '加载失败。')
      setData(payload)
      setSelectedDomain((domain) => payload.registry.domains.some((item) => item.domain === domain) ? domain : (sortAssets(payload.registry.domains)[0]?.domain || ''))
      setDraft(null)
      setCreating(false)
    } catch (err) {
      setError(err.message || '加载失败，请重试。')
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  const domains = useMemo(() => data?.registry?.domains || [], [data])
  const selected = domains.find((item) => item.domain === selectedDomain) || null
  const form = creating ? draft : (draft || (selected ? toForm(selected) : null))
  const dirty = creating
    ? Boolean(draft && (draft.domain.trim() || draft.role.trim() || draft.notes.trim()))
    : Boolean(draft && selected && JSON.stringify(draft) !== JSON.stringify(toForm(selected)))
  const disabled = saving || loading || !data || data.readOnly
  const now = Date.now()

  const stats = useMemo(() => {
    const owned = domains.filter((item) => item.status !== 'archived')
    const personal = owned.filter((item) => item.holderType === 'personal').length
    const due = owned.filter((item) => ['expired', 'expiring'].includes(expiryState(item, now))).length
    const autoRenew = owned.filter((item) => item.autoRenew).length
    const cloudflare = owned.filter((item) => dnsProviderOf(item) === 'Cloudflare').length
    return { owned: owned.length, personal, company: owned.length - personal, due, autoRenew, cloudflare, total: domains.length }
  }, [domains, now])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return sortAssets(domains).filter((item) => {
      if (statusFilter && item.status !== statusFilter) return false
      const state = expiryState(item, now)
      if (expiryFilter === 'urgent' && !['expired', 'expiring'].includes(state)) return false
      if (expiryFilter === 'soon' && !['expired', 'expiring', 'soon'].includes(state)) return false
      if (expiryFilter === 'expired' && state !== 'expired') return false
      if (expiryFilter === 'later' && !['healthy', 'unknown'].includes(state)) return false
      if (!needle) return true
      return [item.domain, item.role, item.holderMasked, item.group, item.notes, ...(item.nameservers || [])]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
  }, [domains, expiryFilter, now, query, statusFilter])

  function discardAllowed() {
    return !dirty || window.confirm('有尚未保存的编辑，确认放弃这些修改？')
  }

  function choose(asset) {
    if (!discardAllowed()) return
    setSelectedDomain(asset?.domain || '')
    setDraft(asset ? null : { ...BLANK_DOMAIN })
    setCreating(!asset)
    setNotice('')
    setError('')
  }

  function edit(field, value) {
    setDraft({ ...form, [field]: value })
  }

  async function send(action) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/admin/domains', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision: data.registry.revision, action }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || '保存失败。')
      setData(payload)
      return true
    } catch (err) {
      setError(err.message || '保存失败，请重试。')
      return false
    } finally {
      setSaving(false)
    }
  }

  async function save(event) {
    event.preventDefault()
    if (await send({ type: 'save-domain', create: creating, domain: form })) {
      setSelectedDomain(form.domain.trim().toLowerCase())
      setDraft(null)
      setCreating(false)
      setNotice('已保存到域名资产台账；阿里云注册与 DNS 配置未改变。')
    }
  }

  async function remove() {
    if (!selected) return
    if (!window.confirm(`从台账移除 ${selected.domain}？此操作只影响本站记录，不会删除或影响阿里云域名。`)) return
    if (await send({ type: 'delete-domain', domain: selected.domain })) {
      setSelectedDomain('')
      setDraft(null)
      setCreating(false)
      setNotice(`已从台账移除 ${selected.domain}。`)
    }
  }

  return (
    <AdminPage
      title="域名管理"
      description="统一查看个人名下域名资产：用途、持有人、注册与到期时间、DNS 托管、自动续费与维护备注。"
      actions={<>
        <span className="group relative inline-flex">
          <AdminButton type="button" variant="ghost" aria-label="域名台账说明" aria-describedby="domain-ledger-tip">
            <IconInfoCircle size={16} />
          </AdminButton>
          <span id="domain-ledger-tip" role="tooltip" className="invisible absolute left-0 top-full z-50 w-80 max-w-[calc(100vw-2rem)] pt-2 group-hover:visible group-focus-within:visible sm:left-auto sm:right-0">
            <span className="block rounded-lg border border-[#caccc0] bg-white px-3 py-2 text-xs leading-5 text-[#53554d] shadow-lg dark:border-[#34414f] dark:bg-[#10161f] dark:text-gray-300">
              域名台账保存在本站私有设置里，不会自动同步或改动阿里云注册信息、DNS、续费与自动续费。初始数据取自 {data?.registry?.source || '阿里云域名控制台'}（{data?.registry?.syncedAt || '—'}），之后可人工维护。
            </span>
          </span>
        </span>
        <AdminButton href={ALIYUN_DOMAIN_CONSOLE} target="_blank" rel="noreferrer">阿里云控制台 ↗</AdminButton>
        <AdminButton disabled={loading || saving} onClick={() => { if (discardAllowed()) { setNotice(''); refresh() } }}>刷新</AdminButton>
        <AdminButton variant="primary" disabled={disabled} onClick={() => choose(null)}>登记域名</AdminButton>
      </>}
    >
      {error && <p role="alert" className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{error}</p>}
      {notice && <p role="status" className="mb-4 text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}
      {data?.readOnly && <p role="status" className="mb-4 text-sm text-amber-700 dark:text-amber-300">{data.message}</p>}

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="持有域名"
          value={data ? stats.owned : '—'}
          sub={data ? `个人 ${stats.personal} · 企业 ${stats.company}${stats.total > stats.owned ? ` · 归档 ${stats.total - stats.owned}` : ''}` : '不含已归档'}
          tone="neutral"
        />
        <StatCard
          label="30 天内到期"
          value={data ? stats.due : '—'}
          sub={data && stats.due ? '含已过期，优先续费跟进' : '近期没有临期域名'}
          tone={data && stats.due ? 'warning' : 'success'}
        />
        <StatCard
          label="自动续费"
          value={data ? stats.autoRenew : '—'}
          sub={data ? `手动维护 ${Math.max(0, stats.owned - stats.autoRenew)} 个` : '阿里云自动续费状态'}
        />
        <StatCard
          label="Cloudflare DNS"
          value={data ? stats.cloudflare : '—'}
          sub={data ? `其余托管在阿里云 DNS 或其他服务商` : '按 NS 记录识别'}
          tone="info"
        />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
        <Section
          title="域名资产列表"
          description={data ? `${visible.length} / ${domains.length} 个域名，按最近到期优先排序` : '读取阿里云域名台账'}
        >
          <div className="mb-4 grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_150px_150px]">
            <label className="relative block">
              <span className="sr-only">搜索域名</span>
              <IconSearch size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8b8d82]" />
              <input
                className={`${controlClass} mt-0 h-10 pl-9`}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索域名、用途、持有人、NS 或备注"
              />
            </label>
            <label>
              <span className="sr-only">资产状态</span>
              <select className={`${controlClass} mt-0 h-10 py-1.5 text-[13px]`} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="">全部状态</option>
                {Object.entries(DOMAIN_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label>
              <span className="sr-only">到期时间</span>
              <select className={`${controlClass} mt-0 h-10 py-1.5 text-[13px]`} value={expiryFilter} onChange={(event) => setExpiryFilter(event.target.value)}>
                <option value="">全部到期</option>
                <option value="urgent">30 天内（含过期）</option>
                <option value="expired">已过期</option>
                <option value="soon">90 天内</option>
                <option value="later">90 天以上</option>
              </select>
            </label>
          </div>

          {loading ? <p role="status" className="py-10 text-center text-sm text-[var(--admin-muted)]">正在读取域名资产台账…</p> : !data ?
            <EmptyState title="台账暂不可用" description="请使用页面右上角的刷新按钮重试。" /> : !visible.length ?
              <EmptyState title={domains.length ? '没有匹配的域名' : '尚未登记域名'} description={domains.length ? '调整搜索或筛选条件。' : '使用页面右上角登记第一个域名。'} /> :
              <div className="space-y-1">
                {visible.map((asset) => {
                  const active = !creating && selectedDomain === asset.domain
                  const badge = expiryBadge(asset, now)
                  const days = daysUntilExpiry(asset, now)
                  return (
                    <button
                      key={asset.domain}
                      type="button"
                      disabled={saving}
                      aria-pressed={active}
                      onClick={() => choose(asset)}
                      className={`w-full rounded-lg border px-3 py-3 text-left transition disabled:opacity-60 ${active
                        ? 'border-[#8b9273] bg-[#f1f3e9] shadow-sm dark:border-[#526044] dark:bg-[#192218]'
                        : 'border-transparent hover:border-[var(--admin-line)] hover:bg-[var(--admin-surface-subtle)]'}`}
                    >
                      <span className="flex items-start justify-between gap-3">
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[13.5px] font-semibold text-[var(--admin-ink)]">{asset.domain}</span>
                            {asset.publicVisible ? (
                              <span className="rounded-full border border-[#d9dcd0] px-2 py-0.5 text-[10px] leading-4 text-[#6a6c61] dark:border-[#2f3a48] dark:text-gray-400">公开</span>
                            ) : null}
                            {asset.autoRenew ? (
                              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] leading-4 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">自动续费</span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 block text-[12px] leading-5 text-[var(--admin-muted)]">{asset.role || '用途待补充'}</span>
                        </span>
                        <StatusPill size="sm" tone={badge.tone}>{badge.text}</StatusPill>
                      </span>
                      <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] leading-5 text-[#82847a] dark:text-gray-500">
                        <span>{DOMAIN_HOLDER_TYPES[asset.holderType]}{asset.holderMasked ? ` · ${asset.holderMasked}` : ''}</span>
                        <span>到期 <span className="font-mono text-[#55574e] dark:text-gray-400">{asset.expiresAt || '—'}</span></span>
                        <span>DNS {dnsProviderOf(asset)}</span>
                        {asset.group ? <span>分组 {asset.group}</span> : null}
                        {asset.providerStatus && asset.providerStatus !== '正常' ? (
                          <span className="font-medium text-amber-700 dark:text-amber-300">{asset.providerStatus}{days !== null && days >= 0 && !asset.providerStatus.includes('天') ? ` · 还有 ${days} 天` : ''}</span>
                        ) : null}
                      </span>
                      {asset.notes ? <span className="mt-2 block truncate text-[11.5px] leading-5 text-[#67695d] dark:text-gray-400">备注：{asset.notes}</span> : null}
                    </button>
                  )
                })}
              </div>}

          {data ? <p className="mb-0 mt-4 border-t border-[var(--admin-line-soft)] pt-3 text-[11px] leading-5 text-[#8b8d82] dark:text-gray-600">
            {data.updatedAt ? `最近保存 ${new Date(data.updatedAt).toLocaleString('zh-CN')} · ${data.updatedBy}` : '当前为代码里的初始目录，尚未保存到 D1。'}
          </p> : null}
        </Section>

        <Section
          title={creating ? '登记域名' : selected ? selected.domain : '域名资料'}
          description={creating ? '补充新持有或需要跟进的域名' : selected ? '维护用途、续费与公开标记' : '从左侧选择一个域名'}
          className="xl:sticky xl:top-[76px]"
        >
          {!form ? <EmptyState title="选择域名" description="在列表中点选域名后，可维护用途、状态、到期、DNS 与备注。" /> : (
            <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
              <Field label="域名" hint={creating ? '必填' : '不可改主键'} className="sm:col-span-2">
                <input
                  required
                  maxLength={253}
                  disabled={!creating || disabled}
                  className={`${controlClass} font-mono`}
                  value={form.domain}
                  onChange={(event) => edit('domain', event.target.value)}
                  placeholder="example.com"
                />
              </Field>
              <Field label="用途" className="sm:col-span-2">
                <input maxLength={120} disabled={disabled} className={controlClass} value={form.role} onChange={(event) => edit('role', event.target.value)} placeholder="个人主页与内容主站" />
              </Field>
              <Field label="资产状态">
                <select disabled={disabled} className={controlClass} value={form.status} onChange={(event) => edit('status', event.target.value)}>
                  {Object.entries(DOMAIN_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </Field>
              <Field label="持有人归属">
                <select disabled={disabled} className={controlClass} value={form.holderType} onChange={(event) => edit('holderType', event.target.value)}>
                  {Object.entries(DOMAIN_HOLDER_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </Field>
              <Field label="持有人显示名" className="sm:col-span-2">
                <input maxLength={60} disabled={disabled} className={controlClass} value={form.holderMasked} onChange={(event) => edit('holderMasked', event.target.value)} placeholder="**燃 / ****司" />
              </Field>
              <Field label="注册时间" hint="可留空">
                <input maxLength={19} disabled={disabled} className={`${controlClass} font-mono text-[12.5px]`} value={form.registeredAt} onChange={(event) => edit('registeredAt', event.target.value)} placeholder="2026-03-25 18:11:15" />
              </Field>
              <Field label="到期时间" hint="必填">
                <input required maxLength={19} disabled={disabled} className={`${controlClass} font-mono text-[12.5px]`} value={form.expiresAt} onChange={(event) => edit('expiresAt', event.target.value)} placeholder="2027-03-25 18:11:15" />
              </Field>
              <Field label="注册商状态" className="sm:col-span-2">
                <input maxLength={60} disabled={disabled} className={controlClass} value={form.providerStatus} onChange={(event) => edit('providerStatus', event.target.value)} placeholder="正常 / 急需续费" />
              </Field>
              <Field label="DNS 服务器" hint="多个用 | 或换行分隔" className="sm:col-span-2">
                <input maxLength={600} disabled={disabled} className={`${controlClass} font-mono text-[12px]`} value={form.nameservers} onChange={(event) => edit('nameservers', event.target.value)} placeholder="jason.ns.cloudflare.com | piper.ns.cloudflare.com" />
              </Field>
              <Field label="分组" className="sm:col-span-2">
                <input maxLength={60} disabled={disabled} className={controlClass} value={form.group} onChange={(event) => edit('group', event.target.value)} placeholder="个人 / 公司 / 实验" />
              </Field>
              <label className="flex items-center gap-2 text-[12px] text-[#53554d] dark:text-gray-300">
                <input type="checkbox" disabled={disabled} checked={Boolean(form.autoRenew)} onChange={(event) => edit('autoRenew', event.target.checked)} />
                已开启自动续费
              </label>
              <label className="flex items-center gap-2 text-[12px] text-[#53554d] dark:text-gray-300">
                <input type="checkbox" disabled={disabled} checked={Boolean(form.publicVisible)} onChange={(event) => edit('publicVisible', event.target.checked)} />
                在 2aran.com 公开展示
              </label>
              <Field label="备注" hint="投入、续费跟进或使用说明" className="sm:col-span-2">
                <textarea rows={3} maxLength={1000} disabled={disabled} className={controlClass} value={form.notes} onChange={(event) => edit('notes', event.target.value)} placeholder="续费预算、关联项目、待办跟进等" />
              </Field>
              <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                <AdminButton type="submit" variant="primary" disabled={disabled || (!creating && !dirty)}>{creating ? '登记到台账' : '保存修改'}</AdminButton>
                {dirty ? <AdminButton type="button" disabled={saving} onClick={() => { setDraft(creating ? { ...BLANK_DOMAIN } : null); setNotice(''); setError('') }}>放弃修改</AdminButton> : null}
                {!creating && selected ? <AdminButton type="button" variant="danger" className="ml-auto" disabled={disabled} onClick={remove}>移除</AdminButton> : null}
              </div>
            </form>
          )}
        </Section>
      </div>
    </AdminPage>
  )
}
