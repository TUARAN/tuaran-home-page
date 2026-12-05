'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { IconCheck, IconClipboard, IconExternalLink, IconRobot, IconSearch, IconX } from '@tabler/icons-react'

import { DISTRIBUTOR_SKILL_NAME, HARNESS_VERSION } from '../../../../lib/distribution/harness'
import { HARNESS_CHANGELOG } from '../../../../lib/distribution/harnessChangelog'
import { DISTRIBUTION_PLAYBOOKS, DISTRIBUTION_SHORT_AGENT_PLATFORM_IDS, DISTRIBUTION_SHORT_PLAYBOOKS } from '../../../../lib/distribution/playbooks'
import { DISTRIBUTION_PLATFORMS, getDistributionPlatform } from '../../../../lib/distribution/platforms'
import { shortPlatformRowLabel } from '../../../../lib/distribution/shortPlatformLabels'
import { DISTRIBUTION_JOB_INVOKERS, invokedByLabel } from '../../../../lib/distribution/invokers'
import { buildDistributionClaimPrompt } from '../../../../lib/distribution/taskPrompt'
import { copyPlainText } from '../../../../lib/content/contentClipboard'
import AdminButton from '../../components/ui/AdminButton'
import AdminPage from '../../components/ui/AdminPage'
import Section from '../../components/ui/Section'
import StatusPill from '../../components/ui/StatusPill'
import { articleFromHtml } from './articleMarkdown'
import DistributionJobsPanel from './DistributionJobsPanel'

const INSTALL_COMMAND = 'npm run distributor:skill:install'

const ARTICLE_PLATFORM_ROWS = DISTRIBUTION_PLATFORMS.map((platform) => ({
  ...platform,
  playbook: DISTRIBUTION_PLAYBOOKS[platform.id] || null,
}))
const ARTICLE_READY_IDS = ARTICLE_PLATFORM_ROWS.filter((row) => row.playbook).map((row) => row.id)

const SHORT_PLATFORM_ROWS = DISTRIBUTION_SHORT_AGENT_PLATFORM_IDS.map((id) => ({
  id,
  label: shortPlatformRowLabel(id),
  shortLabel: shortPlatformRowLabel(id),
  home: getDistributionPlatform(id)?.home,
  playbook: DISTRIBUTION_SHORT_PLAYBOOKS[id],
}))
const SHORT_READY_IDS = SHORT_PLATFORM_ROWS.map((row) => row.id)
const SHORT_SOURCE_TABS = [
  ['feed', '灵感流'],
  ['opinion', '首页舆情'],
  ['rss', 'RSS 精选'],
]

const PAGE_TABS = Object.freeze([
  { id: 'create', label: '建任务' },
  { id: 'jobs', label: '任务台' },
  { id: 'setup', label: '环境与手册' },
])

const PAGE_TAB_IDS = new Set(PAGE_TABS.map((item) => item.id))

const CREATE_ERRORS = {
  MIGRATION_REQUIRED: '任务表未建：请在 Cloudflare 执行迁移 0139 / 0141 / 0150 / 0151。',
  PLATFORMS_REQUIRED: '至少选一个平台。',
  MARKDOWN_TOO_LARGE: '正文超过 40 万字符，无法建任务。',
  BODY_TEXT_REQUIRED: '观点帖正文不能为空。',
  BODY_TEXT_TOO_LARGE: '正文超过上限，无法建任务。',
}

const ACTIVE_JOB_STATUS_LABEL = { pending: '待领取', claimed: '执行中' }

function formatJobTime(value) {
  if (!value) return ''
  return new Date(value).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function DuplicateJobDialog({ job, busy, onCancel, onCopyOnly, onCreateNew }) {
  const statusLabel = ACTIVE_JOB_STATUS_LABEL[job.status] || job.status
  const created = formatJobTime(job.createdAt)
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center sm:p-4" role="presentation" onClick={onCancel}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="duplicate-job-title"
        className="w-full max-w-md rounded-xl border border-[#d8dad0] bg-white p-5 shadow-2xl dark:border-[#2d3744] dark:bg-[#10161f]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="duplicate-job-title" className="m-0 text-base font-semibold text-[#15140f] dark:text-gray-100">已有进行中的分发任务</h3>
            <p className="m-0 mt-2 text-[13px] leading-6 text-[#53554d] dark:text-gray-300">
              「{job.title}」当前为 <strong>{statusLabel}</strong>
              {created ? `（${created} 创建）` : ''}。
            </p>
            <p className="m-0 mt-2 text-[12px] leading-5 text-[#82847a] dark:text-gray-400">
              如果你只是想再复制领取指令，选第一项即可；只有要并行跑另一条智能体时再新建。
            </p>
          </div>
          <button type="button" aria-label="关闭" className="rounded-md border border-[#d8dad0] p-1 dark:border-[#2d3744]" onClick={onCancel}>
            <IconX size={15} />
          </button>
        </div>
        <footer className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <AdminButton type="button" size="sm" variant="ghost" className="w-full sm:w-auto" onClick={onCancel} disabled={busy}>取消</AdminButton>
          <AdminButton type="button" size="sm" variant="default" className="w-full sm:w-auto" onClick={onCreateNew} disabled={busy}>仍要新建任务</AdminButton>
          <AdminButton type="button" size="sm" className="w-full sm:w-auto" onClick={onCopyOnly} disabled={busy}>仅复制领取指令</AdminButton>
        </footer>
      </section>
    </div>
  )
}

function contentKeyFromLocation(fallback = '') {
  if (typeof window === 'undefined') return fallback
  return new URLSearchParams(window.location.search).get('contentKey')?.trim() || fallback
}

function initialContentMode(contentKey, searchShape = '') {
  if (searchShape === 'short' || searchShape === 'article') return searchShape
  return /^(feed|opinion|rss):/.test(String(contentKey || '')) ? 'short' : 'article'
}

function shapeFromLocation(fallbackKey = '') {
  if (typeof window === 'undefined') return initialContentMode(fallbackKey)
  const params = new URLSearchParams(window.location.search)
  return initialContentMode(params.get('contentKey')?.trim() || fallbackKey, params.get('shape')?.trim() || '')
}

function resolvePageTab(searchParams, requestedContentKey = '') {
  const raw = String(searchParams.get('tab') || '').trim()
  if (PAGE_TAB_IDS.has(raw)) return raw
  const contentKey = String(searchParams.get('contentKey') || requestedContentKey || '').trim()
  const shape = String(searchParams.get('shape') || '').trim()
  if (contentKey || shape === 'short' || shape === 'article') return 'create'
  return 'jobs'
}

function HarnessChangelogSection() {
  return (
    <Section
      title="版本迭代"
      description="harness 每次升版本改了什么。版本号变化后，本机重新执行安装命令更新 skill。"
    >
      <ol className="m-0 space-y-2 p-0">
        {HARNESS_CHANGELOG.map((entry, index) => (
          <li key={entry.version} className="list-none">
            <details open={index === 0} className="group rounded-lg border border-[#e1e2d9] p-3 text-[12px] leading-5 dark:border-[#263142]">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2">
                <StatusPill tone={index === 0 ? 'success' : 'neutral'} size="sm" icon={false}>v{entry.version}</StatusPill>
                <span className="min-w-0 flex-1 text-[13px] font-semibold text-[#15140f] dark:text-gray-100">{entry.title}</span>
                <span className="text-[11px] text-[#7b7d72] dark:text-gray-500">{entry.date}</span>
              </summary>
              <ul className="mb-0 mt-2 list-disc space-y-1 pl-5 text-[#53554d] dark:text-gray-300">
                {entry.changes.map((change) => <li key={change} className="break-words">{change}</li>)}
              </ul>
              {entry.refs?.length ? (
                <p className="mb-0 mt-2 flex flex-wrap gap-x-2 text-[11px] text-[#7b7d72] dark:text-gray-500">
                  {entry.refs.map((ref) => (
                    <a
                      key={ref}
                      href={`https://github.com/TUARAN/tuaran-home-page/issues/${ref.slice(1)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:underline"
                    >
                      {ref}
                    </a>
                  ))}
                </p>
              ) : null}
            </details>
          </li>
        ))}
      </ol>
    </Section>
  )
}

function PlaybookListSection({ title, description, rows }) {
  const readyRows = rows.filter((row) => row.playbook)
  if (!readyRows.length) return null
  return (
    <Section title={title} description={description}>
      <ul className="m-0 space-y-3 p-0">
        {readyRows.map((row) => (
          <li key={row.id} className="list-none rounded-lg border border-[#e1e2d9] p-3 text-[12px] leading-5 dark:border-[#263142]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <a href={row.playbook.entry} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#15140f] hover:underline dark:text-gray-100">
                {row.label} <IconExternalLink size={13} aria-hidden="true" />
              </a>
              <StatusPill tone="success" size="sm" icon={false}>实测 {row.playbook.verifiedAt}</StatusPill>
            </div>
            <p className="mb-0 mt-1.5 text-[#53554d] dark:text-gray-300">{row.playbook.success}</p>
          </li>
        ))}
      </ul>
    </Section>
  )
}

export default function ArticleDistributionClient({ requestedContentKey = '' }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const pageTab = resolvePageTab(searchParams, requestedContentKey)

  const openPageTab = useCallback((tab) => {
    const params = new URLSearchParams(searchParams.toString())
    if (tab === 'jobs') {
      params.delete('tab')
    } else {
      params.set('tab', tab)
    }
    const query = params.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }, [pathname, router, searchParams])
  const [contentMode, setContentMode] = useState('article')
  const [items, setItems] = useState([])
  const [query, setQuery] = useState(requestedContentKey)
  const [selectedKey, setSelectedKey] = useState('')
  const [selectedPlatforms, setSelectedPlatforms] = useState(ARTICLE_READY_IDS)
  const [shortSource, setShortSource] = useState('feed')
  const [shortCatalog, setShortCatalog] = useState({ feed: [], opinion: [], rss: [] })
  const [shortCatalogError, setShortCatalogError] = useState('')
  const [selectedShortId, setSelectedShortId] = useState('')
  const [appendSourceLink, setAppendSourceLink] = useState(true)
  const [createInvokedBy, setCreateInvokedBy] = useState('owner_manual')
  const [message, setMessage] = useState({ tone: 'neutral', text: '选内容源和平台，建任务后把领取指令交给本机智能体。' })
  const [loading, setLoading] = useState(false)
  const [jobsVersion, setJobsVersion] = useState(0)
  const [duplicatePrompt, setDuplicatePrompt] = useState(null)

  const platformRows = contentMode === 'short' ? SHORT_PLATFORM_ROWS : ARTICLE_PLATFORM_ROWS.filter((row) => row.home || row.playbook)
  const readyCount = contentMode === 'short' ? SHORT_READY_IDS.length : ARTICLE_READY_IDS.length

  const selectedItem = useMemo(
    () => items.find((item) => item.contentKey === selectedKey) || null,
    [items, selectedKey],
  )

  const shortOptions = useMemo(
    () => shortCatalog[shortSource] || [],
    [shortCatalog, shortSource],
  )

  const selectedShortOption = useMemo(
    () => shortOptions.find((item) => item.id === selectedShortId) || null,
    [shortOptions, selectedShortId],
  )

  const shortDraft = selectedShortOption?.draft || null

  const canCreate = useMemo(() => {
    if (!selectedPlatforms.length) return false
    if (contentMode === 'article') return Boolean(selectedItem)
    return Boolean(shortDraft?.bodyText)
  }, [contentMode, selectedItem, selectedPlatforms, shortDraft])

  const loadShortCatalog = useCallback(async () => {
    setShortCatalogError('')
    try {
      const response = await fetch('/api/admin/distribution-short-sources', { cache: 'no-store' })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload?.error || `HTTP ${response.status}`)
      setShortCatalog({
        feed: payload.feed || [],
        opinion: payload.opinion || [],
        rss: payload.rss || [],
      })
    } catch (error) {
      setShortCatalogError(error.message || '观点来源读取失败')
    }
  }, [])

  const loadItems = useCallback(async (search = '', preferredContentKey = '') => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ type: 'all', status: 'published', limit: '100' })
      if (search.trim()) params.set('q', search.trim())
      const response = await fetch(`/api/admin/content-list?${params}`, { cache: 'no-store' })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload?.detail || payload?.error || '内容读取失败')
      const nextItems = (payload.items || []).filter((item) => ['article', 'research'].includes(item.type) && /^\/articles\//.test(item.href))
      setItems(nextItems)
      setSelectedKey((current) => {
        if (preferredContentKey && !/^(feed|opinion|rss):/.test(preferredContentKey)) {
          return nextItems.some((item) => item.contentKey === preferredContentKey) ? preferredContentKey : ''
        }
        return nextItems.some((item) => item.contentKey === current) ? current : (nextItems[0]?.contentKey || '')
      })
    } catch (error) {
      setMessage({ tone: 'danger', text: error.message || '内容读取失败。' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const targetContentKey = contentKeyFromLocation(requestedContentKey)
    const shape = shapeFromLocation(targetContentKey)
    setContentMode(shape)
    setSelectedPlatforms(shape === 'short' ? SHORT_READY_IDS : ARTICLE_READY_IDS)
    const prefix = targetContentKey.includes(':') ? targetContentKey.split(':')[0] : ''
    if (['feed', 'opinion', 'rss'].includes(prefix)) {
      setShortSource(prefix)
      setSelectedShortId(targetContentKey.slice(`${prefix}:`.length))
    }
    setQuery(targetContentKey)
    loadItems(targetContentKey, targetContentKey)
    if (shape === 'short') loadShortCatalog()
  }, [loadItems, loadShortCatalog, requestedContentKey])

  useEffect(() => {
    setSelectedPlatforms(contentMode === 'short' ? SHORT_READY_IDS : ARTICLE_READY_IDS)
    if (contentMode === 'short') loadShortCatalog()
  }, [contentMode, loadShortCatalog])

  useEffect(() => {
    const options = shortCatalog[shortSource] || []
    setSelectedShortId((current) => (options.some((item) => item.id === current) ? current : (options[0]?.id || '')))
  }, [shortCatalog, shortSource])

  function togglePlatform(id) {
    setSelectedPlatforms((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  }

  async function readArticle(item) {
    const response = await fetch(`/api/admin/article-distribution/article?href=${encodeURIComponent(item.href)}`, {
      credentials: 'same-origin',
      cache: 'no-store',
    })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok || !payload.html || !payload.sourceUrl) {
      throw new Error(payload?.error ? `文章页面读取失败：${payload.error}` : `文章页面读取失败（HTTP ${response.status}）`)
    }
    return articleFromHtml(payload.html, payload.sourceUrl, item.title)
  }

  const creatingRef = useRef(false)

  async function buildCreatePayload() {
    if (contentMode === 'short') {
      if (!shortDraft) throw new Error('请选择一个有效的观点来源条目')
      return {
        payload: {
          action: 'create',
          invokedBy: createInvokedBy,
          contentShape: 'short',
          appendSourceLink,
          platformIds: selectedPlatforms,
          ...shortDraft,
        },
        titleForPrompt: shortDraft.title,
        contentShape: 'short',
        sizeHint: `${shortDraft.bodyText.length.toLocaleString('zh-CN')} 字`,
      }
    }
    const article = await readArticle(selectedItem)
    return {
      payload: { action: 'create', invokedBy: createInvokedBy, contentKey: selectedItem.contentKey, platformIds: selectedPlatforms, ...article },
      titleForPrompt: article.title,
      contentShape: 'article',
      sizeHint: `${article.markdown.length.toLocaleString('zh-CN')} 字符`,
    }
  }

  async function postCreateJob(payload, duplicatePolicy) {
    const response = await fetch('/api/admin/distribution-jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, duplicatePolicy }),
    })
    const data = await response.json().catch(() => ({}))
    if (response.status === 409 && data.error === 'ACTIVE_JOB_EXISTS') {
      return { conflict: true, job: data.job }
    }
    if (!response.ok) throw new Error(CREATE_ERRORS[data.error] || data.error || `HTTP ${response.status}`)
    return { conflict: false, data }
  }

  async function finishCreateJob(data, { titleForPrompt, contentShape, sizeHint }) {
    const copied = await copyPlainText(buildDistributionClaimPrompt({
      jobId: data.id,
      token: data.token,
      title: titleForPrompt,
      contentShape,
      plannedAt: data.plannedAt,
      origin: window.location.origin,
    }))
    setJobsVersion((value) => value + 1)
    const reused = Boolean(data.reused)
    const actionLabel = reused ? '已复用进行中的任务' : `已建${contentShape === 'short' ? '观点帖' : ''}任务`
    setMessage(copied
      ? {
          tone: 'success',
          text: `${actionLabel}并复制领取指令（正文约 ${sizeHint}）${reused ? '；未新建重复记录' : ''}。粘贴给本机 Claude Desktop 或 Codex 即可开始。`,
        }
      : {
          tone: 'warning',
          text: reused
            ? '已复用进行中的任务并签发新 token，但复制失败。请在下方任务台点「复制领取指令」。'
            : '任务已建，但复制失败。请在下方任务台点「复制领取指令」。',
        })
  }

  async function createJob() {
    if (!canCreate || creatingRef.current) return
    creatingRef.current = true
    setLoading(true)
    setDuplicatePrompt(null)
    setMessage({ tone: 'neutral', text: contentMode === 'short' ? '正在建观点帖分发任务…' : '正在读取文章正文并建任务…' })
    try {
      const draft = await buildCreatePayload()
      const result = await postCreateJob(draft.payload, 'check')
      if (result.conflict) {
        setDuplicatePrompt({ job: result.job, ...draft })
        setMessage({ tone: 'neutral', text: '这篇内容已有进行中的任务，请确认下一步。' })
        return
      }
      await finishCreateJob(result.data, draft)
    } catch (error) {
      setMessage({ tone: 'danger', text: error.message || '建任务失败。' })
    } finally {
      creatingRef.current = false
      setLoading(false)
    }
  }

  async function resolveDuplicateJob(duplicatePolicy) {
    if (!duplicatePrompt || creatingRef.current) return
    creatingRef.current = true
    setLoading(true)
    try {
      const result = await postCreateJob(duplicatePrompt.payload, duplicatePolicy)
      if (result.conflict) throw new Error('任务状态已变，请关闭后重试。')
      setDuplicatePrompt(null)
      await finishCreateJob(result.data, duplicatePrompt)
    } catch (error) {
      setMessage({ tone: 'danger', text: error.message || '操作失败。' })
    } finally {
      creatingRef.current = false
      setLoading(false)
    }
  }

  async function copyInstallCommand() {
    const copied = await copyPlainText(INSTALL_COMMAND)
    setMessage(copied
      ? { tone: 'success', text: '已复制安装命令，在本机仓库根目录执行。' }
      : { tone: 'danger', text: '复制失败。' })
  }

  const messageClass = {
    success: 'text-emerald-700 dark:text-emerald-300',
    warning: 'text-amber-700 dark:text-amber-300',
    danger: 'text-rose-600 dark:text-rose-300',
  }[message.tone] || 'text-[#53554d] dark:text-gray-300'

  const pageActions = pageTab === 'create' ? (
    <AdminButton
      type="button"
      variant="primary"
      className="max-sm:h-auto max-sm:w-full max-sm:px-3 max-sm:py-2.5 max-sm:text-center"
      onClick={createJob}
      disabled={loading || !canCreate}
    >
      <IconClipboard size={16} className="shrink-0" /> 建任务并复制领取指令
    </AdminButton>
  ) : pageTab === 'jobs' ? (
    <AdminButton
      type="button"
      variant="primary"
      className="max-sm:h-auto max-sm:w-full max-sm:px-3 max-sm:py-2.5 max-sm:text-center"
      onClick={() => openPageTab('create')}
    >
      新建任务
    </AdminButton>
  ) : (
    <AdminButton
      type="button"
      variant="primary"
      className="max-sm:h-auto max-sm:w-full max-sm:px-3 max-sm:py-2.5 max-sm:text-center"
      onClick={copyInstallCommand}
    >
      <IconClipboard size={16} className="shrink-0" /> 复制安装命令
    </AdminButton>
  )

  return (
    <AdminPage
      title="分发任务台"
      description="长文走专栏；观点帖走沸点、推文、想法、微博、微头条等各平台自有形态。结果逐平台回到任务台。"
      actions={pageActions}
    >
      <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="分发任务台">
        {PAGE_TABS.map((item) => {
          const active = pageTab === item.id
          return (
            <AdminButton
              key={item.id}
              type="button"
              role="tab"
              variant={active ? 'default' : 'ghost'}
              aria-selected={active}
              onClick={() => openPageTab(item.id)}
            >
              {item.label}
            </AdminButton>
          )
        })}
      </div>

      {pageTab === 'jobs' ? <DistributionJobsPanel key={jobsVersion} /> : null}

      {pageTab === 'create' ? (
        <div className="min-w-0 max-w-full space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#67695d] dark:text-gray-400">
            <StatusPill tone="neutral" icon={false}>harness v{HARNESS_VERSION}</StatusPill>
            <button type="button" className="text-[#53554d] underline-offset-2 hover:underline dark:text-gray-300" onClick={() => openPageTab('setup')}>
              安装 skill 与平台手册 →
            </button>
          </div>

          <Section title="内容形态" description="长文对应各站「文章/专栏」；观点帖对应沸点、推文、想法、微博、微头条等。">
            <div className="flex flex-wrap gap-2">
              {[
                ['article', '长文 · 文章 / 调研'],
                ['short', '观点帖 · 多平台动态'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setContentMode(id)}
                  aria-pressed={contentMode === id}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${contentMode === id ? 'border-[#7f8863] bg-[#f1f2ea] dark:border-[#82906a] dark:bg-[#151c26]' : 'border-[#d8dad0] bg-white dark:border-[#2d3744] dark:bg-[#10161f]'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </Section>

          {contentMode === 'article' ? (
            <Section title="选择站内文章" description="只列已公开的文章与调研。建任务时读取公开页正文，转成 Markdown 存进任务。">
              <form
                className="mb-4 flex flex-col gap-2 sm:flex-row"
                onSubmit={(event) => { event.preventDefault(); loadItems(query) }}
              >
                <label className="relative block min-w-0 flex-1">
                  <IconSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-[#929487]" size={16} aria-hidden="true" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="搜索标题或 contentKey"
                    className="h-9 w-full rounded-lg border border-[#d8dad0] bg-white pl-9 pr-3 text-sm outline-none focus:border-[#818472] dark:border-[#2d3744] dark:bg-[#10161f]"
                  />
                </label>
                <AdminButton type="submit" className="w-full sm:w-auto" disabled={loading}>搜索</AdminButton>
              </form>
              <select
                value={selectedKey}
                onChange={(event) => setSelectedKey(event.target.value)}
                className="h-11 w-full rounded-lg border border-[#d8dad0] bg-white px-3 text-sm outline-none focus:border-[#818472] dark:border-[#2d3744] dark:bg-[#10161f]"
              >
                {items.length ? null : <option value="">暂无可分发文章</option>}
                {items.map((item) => (
                  <option key={item.contentKey} value={item.contentKey}>{item.title} · {item.type === 'research' ? '调研' : '文章'}</option>
                ))}
              </select>
              {selectedItem ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#67695d] dark:text-gray-400">
                  <span>{selectedItem.contentKey}</span>
                  <span>·</span>
                  <a href={selectedItem.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-[#15140f] dark:hover:text-white">
                    打开原文 <IconExternalLink size={13} />
                  </a>
                </div>
              ) : null}
            </Section>
          ) : (
            <Section title="观点来源" description="与首页同源：灵感流、舆情观察、RSS 精选（AI HOT + 阮一峰 + V2EX）。领取 JSON 的 variants 已按各平台字数裁剪。">
              <div className="mb-3 flex flex-wrap gap-2">
                {SHORT_SOURCE_TABS.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setShortSource(id)}
                    aria-pressed={shortSource === id}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${shortSource === id ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/20' : 'border-[#d8dad0]'}`}
                  >
                    {label}
                  </button>
                ))}
                <AdminButton type="button" size="sm" onClick={loadShortCatalog} disabled={loading}>刷新来源</AdminButton>
              </div>
              {shortCatalogError ? <p className="mb-2 text-xs text-rose-600 dark:text-rose-300">{shortCatalogError}</p> : null}
              <select
                value={selectedShortId}
                onChange={(event) => setSelectedShortId(event.target.value)}
                className="h-11 w-full rounded-lg border border-[#d8dad0] bg-white px-3 text-sm dark:border-[#2d3744] dark:bg-[#10161f]"
              >
                {shortOptions.length ? null : <option value="">暂无条目，点「刷新来源」</option>}
                {shortOptions.map((item) => (
                  <option key={item.id} value={item.id}>{item.title} · {item.subtitle}</option>
                ))}
              </select>
              {shortDraft ? (
                <p className="mb-0 mt-3 text-xs leading-6 text-[#67695d] dark:text-gray-400">
                  {shortDraft.contentKey} · 约 {shortDraft.bodyText.length} 字
                  {' · '}
                  <a href={shortDraft.url} target="_blank" rel="noreferrer" className="hover:underline">打开参考</a>
                </p>
              ) : null}
              <label className="mt-3 flex items-center gap-2 text-xs text-[#53554d] dark:text-gray-300">
                <input type="checkbox" checked={appendSourceLink} onChange={(event) => setAppendSourceLink(event.target.checked)} />
                文末附带「原文：」链接（默认开启，可关）
              </label>
            </Section>
          )}

          <Section
            title="选择平台"
            description={`有实测手册的平台才能选（当前 ${readyCount} 个）；${contentMode === 'short' ? '观点帖' : '长文'}与另一形态互斥。`}
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {platformRows.map((row) => {
                const ready = Boolean(row.playbook)
                const checked = ready && selectedPlatforms.includes(row.id)
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => togglePlatform(row.id)}
                    disabled={!ready}
                    aria-pressed={checked}
                    className={`rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-55 ${checked ? 'border-[#7f8863] bg-[#f1f2ea] dark:border-[#82906a] dark:bg-[#151c26]' : 'border-[#d8dad0] bg-white hover:border-[#a6aa9a] dark:border-[#2d3744] dark:bg-[#10161f]'}`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 text-sm font-semibold">{row.label}</span>
                      {checked ? <IconCheck size={16} /> : null}
                    </div>
                    <p className="mb-0 mt-2 text-[11px] text-[#7b7d72] dark:text-gray-500">
                      {ready ? `手册实测 ${row.playbook.verifiedAt}` : '待实测'}
                    </p>
                  </button>
                )
              })}
            </div>
            <div className="mt-4 space-y-3">
              <label className="flex flex-wrap items-center gap-2 text-xs text-[#53554d] dark:text-gray-300">
                <span className="shrink-0 font-medium">调用者</span>
                <select
                  aria-label="建任务调用者"
                  value={createInvokedBy}
                  onChange={(event) => setCreateInvokedBy(event.target.value)}
                  className="h-9 min-w-[10rem] rounded-lg border border-[#d8dad0] bg-white px-2.5 text-sm dark:border-[#2d3744] dark:bg-[#10161f]"
                >
                  {DISTRIBUTION_JOB_INVOKERS.map((value) => (
                    <option key={value} value={value}>{invokedByLabel(value)}</option>
                  ))}
                </select>
                <span className="text-[#82847a] dark:text-gray-500">译文和分发助手建单请选「Grokbot 定时」。</span>
              </label>
            </div>
            <div className="mt-4 flex flex-col gap-3 rounded-xl border border-[#e1e2d9] bg-[#fafbf6] p-4 dark:border-[#263142] dark:bg-[#0e141d] sm:flex-row sm:items-center sm:justify-between">
              <p aria-live="polite" className={`m-0 text-sm leading-6 ${messageClass}`}>{message.text}</p>
              <AdminButton
                type="button"
                variant="primary"
                className="w-full shrink-0 sm:w-auto"
                onClick={createJob}
                disabled={loading || !canCreate}
              >
                <IconClipboard size={16} className="shrink-0" /> 建任务并复制领取指令
              </AdminButton>
            </div>
          </Section>
        </div>
      ) : null}

      {pageTab === 'setup' ? (
        <div className="min-w-0 max-w-full space-y-5">
          <Section title="智能体在哪里" description="执行在调度电脑上，本站只存任务和结果。">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone="info" icon={false}><IconRobot size={14} /> {DISTRIBUTOR_SKILL_NAME}</StatusPill>
              <StatusPill tone="neutral" icon={false}>harness v{HARNESS_VERSION}</StatusPill>
            </div>
            <ol className="mb-0 mt-3 list-decimal space-y-1.5 pl-5 text-[13px] leading-6 text-[#53554d] dark:text-gray-300">
              <li>在调度电脑的 Agent 里按 <a href="/tools/aran-distributor/install.md" className="underline">install.md</a> 装好 skill，或有仓库时在根目录执行 <code className="break-all">{INSTALL_COMMAND}</code>。手册或规则更新、版本号变化后再更新一次。</li>
              <li>在调度电脑已有浏览器里保持各平台登录态；未登录须 handOff 给站长本人（验证码、扫码须站长在场）。智能体沿用这份浏览器登录态，本站不保存平台 Cookie。</li>
              <li>在「建任务」页创建任务，把领取指令粘贴给调度电脑上的智能体。智能体领取正文或 variants、逐平台发布，并把成稿地址和手册偏差回报到任务台。</li>
            </ol>
            <div className="mt-4">
              <AdminButton type="button" size="sm" onClick={copyInstallCommand}>
                <IconClipboard size={15} /> 复制安装命令
              </AdminButton>
            </div>
          </Section>

          <HarnessChangelogSection />

          <PlaybookListSection
            title="长文平台手册"
            description="来自真实发布的实测。平台改版时，智能体会在回报里写「手册偏差」，据此更新手册。"
            rows={ARTICLE_PLATFORM_ROWS}
          />
          <PlaybookListSection
            title="观点帖平台手册"
            description="各平台动态形态的字数、入口与填表要点。"
            rows={SHORT_PLATFORM_ROWS}
          />

          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
            同一篇内容若已有「待领取 / 执行中」任务，再点建任务会弹出确认：多数情况选「仅复制领取指令」即可；只有要并行跑另一条智能体时才新建。任务台详情里的「复制领取指令」也只重签 token。原创、翻译授权、转载声明这类权利声明，智能体会先停下来问你。领取指令 24 小时内有效，过期后在任务台重新复制。
          </div>
        </div>
      ) : null}
      {duplicatePrompt ? (
        <DuplicateJobDialog
          job={duplicatePrompt.job}
          busy={loading}
          onCancel={() => setDuplicatePrompt(null)}
          onCopyOnly={() => resolveDuplicateJob('reuse')}
          onCreateNew={() => resolveDuplicateJob('create_new')}
        />
      ) : null}
    </AdminPage>
  )
}