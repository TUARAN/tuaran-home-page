'use client'

import { useCallback } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'

import { AdminButton, AdminPage, Section, StatusPill } from '../../components/ui'
import MorningGreetingClient from '../morning-greeting/MorningGreetingClient'
import XReplyTasksClient from '../x-replies/XReplyTasksClient'
import DeepSeekKeysPanel from '../deepseek-tasks/DeepSeekKeysPanel'
import CommunityOperationsPlan from './CommunityOperationsPlan'
const PLATFORM_LABEL = {
  x: 'X',
  xhs: '小红书',
  juejin: '掘金',
  github: 'GitHub',
  csdn: 'CSDN',
  multi: '多平台',
}

const MODE_TABS = Object.freeze([
  { id: 'overview', label: '总览' },
  { id: 'plan', label: '实践计划' },
  { id: 'extension', label: '归档引导' },
  { id: 'cloud', label: '纯云端' },
  { id: 'api', label: '模型 API 密钥' },
])

const CLOUD_PANELS = Object.freeze([
  { id: 'x-publish', label: 'X 发布' },
  { id: 'x-reply', label: 'X 回复' },
])

const CLOUD_PANEL_IDS = new Set(CLOUD_PANELS.map((item) => item.id))

const EXTENSION_TASKS = Object.freeze([
  {
    id: 'syncblog-download',
    platform: 'multi',
    label: 'AI 分发大师',
    summary: '已归档。多平台发文改由站长后台「自动分发任务台」建任务，本机由 2aran-distributor skill 执行。',
    archived: true,
    agentHref: '/admin/article-distribution',
    agentLabel: '打开自动分发任务台',
    href: '/tools/aran-distributor',
    legacyHrefLabel: '历史说明',
  },
  {
    id: 'x-assistant',
    platform: 'x',
    label: 'X 大互动智能体',
    summary: '已归档。评论、点赞、关注与排班改在 X 站工作台运维；公开现场仍在大互动首页查看。',
    archived: true,
    agentHref: 'https://x.2aran.com/x-workbench/ops#plugin-console',
    agentLabel: 'X 站智能体后台',
    href: 'https://x.2aran.com/extension',
    legacyHrefLabel: '历史插件页',
  },
  {
    id: 'xhs-assistant',
    platform: 'xhs',
    label: '小红书大互动智能体',
    summary: '已归档。笔记与文章分发改由「自动分发任务台」覆盖小红书等平台。',
    archived: true,
    agentHref: '/admin/article-distribution',
    agentLabel: '打开自动分发任务台',
    href: '/tools/aran-distributor',
    legacyHrefLabel: '历史说明',
  },
  {
    id: 'juejin-assistant',
    platform: 'juejin',
    label: '掘金大互动智能体',
    summary: '已归档。沸点与文章分发改由「自动分发任务台」覆盖掘金等平台。',
    archived: true,
    agentHref: '/admin/article-distribution',
    agentLabel: '打开自动分发任务台',
    href: '/tools/aran-distributor',
    legacyHrefLabel: '历史说明',
  },
])

function resolveView(searchParams) {
  const raw = String(searchParams.get('tab') || '').trim()
  if (raw === 'extension' || raw === 'receipts') {
    return { mode: 'extension', panel: 'x-publish' }
  }
  if (raw === 'api') return { mode: 'api', panel: 'x-publish' }
  if (raw === 'plan') return { mode: 'plan', panel: 'x-publish' }
  if (CLOUD_PANEL_IDS.has(raw)) {
    return { mode: 'cloud', panel: raw }
  }
  if (raw === 'cloud') {
    const panel = String(searchParams.get('panel') || '').trim()
    return { mode: 'cloud', panel: CLOUD_PANEL_IDS.has(panel) ? panel : 'x-publish' }
  }
  return { mode: 'overview', panel: 'x-publish' }
}

function ArchivedExtensionsPanel() {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
      <div className="rounded-xl border border-[#dbe3dd] bg-[#f3f8f5] px-4 py-3 dark:border-[#244238] dark:bg-[#10251f]">
        <p className="m-0 text-[13px] leading-6 text-[#315748] dark:text-emerald-200">
          人员码、站长总密钥与安装包下载已关停。仍在运行的旧插件可继续上报回执，但不再签发新凭证或 ZIP。
        </p>
      </div>

      <Section title="浏览器插件（已归档）" description="旧版 Chrome 扩展不再新增；同名能力已迁到智能体，请从卡片主按钮进入。">
        <p className="mb-3 mt-0 rounded-lg border border-[#d7e3d3] bg-[#f3f8f1] px-3 py-2 text-[12px] leading-5 text-[#315748] dark:border-[#24412f] dark:bg-[#0f1d16] dark:text-emerald-200">
          站内文章与外部分发：
          <Link href="/admin/article-distribution" className="ml-1 font-medium underline">自动分发任务台</Link>
          ；X 评论、点赞与排班：
          <Link href="https://x.2aran.com/x-workbench/ops" className="ml-1 font-medium underline">X 站智能体后台</Link>
          。
        </p>
        <ul className="m-0 grid gap-2 p-0">
          {EXTENSION_TASKS.map((item) => (
            <li key={item.id} id={item.id} className="min-w-0 rounded-lg border border-[#e4e6dc] px-3 py-3 dark:border-[#263142]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="m-0 text-[13px] font-medium text-[#25261f] dark:text-gray-100">{item.label}</p>
                <StatusPill size="sm" tone="neutral" icon={false}>{item.archived ? '已归档' : PLATFORM_LABEL[item.platform] || item.platform}</StatusPill>
              </div>
              <p className="mb-0 mt-2 break-words text-[12px] leading-5 text-[#7a7c70] dark:text-gray-400">{item.summary}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {item.agentHref ? (
                  <AdminButton size="sm" variant="primary" href={item.agentHref}>
                    {item.agentLabel || '打开对应智能体'}
                  </AdminButton>
                ) : null}
                {item.href ? (
                  <AdminButton size="sm" variant="ghost" href={item.href}>
                    {item.legacyHrefLabel || '历史入口'}
                  </AdminButton>
                ) : null}
              </div>
              {item.sourcePath ? <code className="mt-2 block text-[12px] text-[#5f6156] dark:text-gray-300">{item.sourcePath}</code> : null}
            </li>
          ))}
        </ul>
      </Section>

    </div>
  )
}

function OverviewPanel({ onOpenMode }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section
        title="M1 常驻实践计划"
        description="按试运行、监控、恢复、修正发布和采购复盘推进；每阶段以证据和验收结果收口。"
        actions={<AdminButton size="sm" variant="primary" onClick={() => onOpenMode('plan')}>查看计划</AdminButton>}
        className="lg:col-span-2"
      >
        <p className="m-0 text-[13px] leading-6 text-[#5f6156] dark:text-gray-300">先使用闲置 M1 和 NAS 验证 7 天，确认网络、浏览器与平台任务的实际故障，再决定是否购买 Mac mini。</p>
      </Section>
      <Section
        title="浏览器插件"
        description="Chrome 扩展已全部归档；新任务走智能体。"
        actions={<AdminButton size="sm" variant="primary" onClick={() => onOpenMode('extension')}>归档引导</AdminButton>}
      >
        <p className="m-0 text-[13px] leading-6 text-[#5f6156] dark:text-gray-300">分发走 内容分发 → 自动分发任务台；X 互动走 x.2aran.com 工作台运维。本页在内容消费：去别的平台点赞、回复和使用智能体。</p>
        <ul className="mb-0 mt-4 grid gap-2 p-0 text-[13px] leading-6 text-[#5f6156] dark:text-gray-300">
          <li>AI 分发大师 → 自动分发任务台（长文 / 短文多平台）</li>
          <li>X 大互动智能体 → X 站智能体后台（评论、点赞、排班）</li>
          <li>小红书 / 掘金大互动智能体 → 自动分发任务台（对应平台手册）</li>
        </ul>
      </Section>

      <Section
        title="纯云端"
        description="不依赖本机插件常开。由 Cloudflare、GitHub Actions 和 X API 执行，后台可直接暂停或人工确认。"
        actions={<AdminButton size="sm" variant="primary" onClick={() => onOpenMode('cloud')}>打开云端台</AdminButton>}
      >
        <ul className="m-0 grid gap-3 p-0">
          {CLOUD_PANELS.map((item) => (
            <li key={item.id} className="rounded-lg border border-[#e4e6dc] px-3 py-3 dark:border-[#263142]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="m-0 text-[13px] font-medium text-[#25261f] dark:text-gray-100">{item.label}</p>
                <StatusPill size="sm" tone="info" icon={false}>云端</StatusPill>
              </div>
              <p className="mb-0 mt-2 text-[12px] leading-5 text-[#7a7c70] dark:text-gray-400">
                {item.id === 'x-publish'
                  ? '定时生成并发布短帖，走网站侧 X API。'
                  : '录入目标帖、准备短回复，人工确认后再走 X API。'}
              </p>
              <div className="mt-3">
                <AdminButton size="sm" variant="ghost" onClick={() => onOpenMode('cloud', item.id)}>进入</AdminButton>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        title="模型 API 密钥"
        description="查看、复制和管理模型服务密钥及站点任务密钥。"
        actions={<AdminButton size="sm" variant="primary" onClick={() => onOpenMode('api')}>打开密钥管理</AdminButton>}
      >
        <p className="mb-0 text-[13px] leading-6 text-[#5f6156] dark:text-gray-300">数据库密钥与当前 Admin 环境变量可按需查看和复制；云端任务与站内互动照常使用。</p>
      </Section>
    </div>
  )
}

export default function CommunityActionsClient() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const view = resolveView(searchParams)

  const openMode = useCallback((mode, panel = 'x-publish') => {
    const params = new URLSearchParams(searchParams.toString())
    params.delete('panel')
    if (mode === 'overview') {
      params.delete('tab')
    } else if (mode === 'plan') {
      params.set('tab', 'plan')
    } else if (mode === 'extension') {
      params.set('tab', 'extension')
    } else if (mode === 'api') {
      params.set('tab', 'api')
    } else if (CLOUD_PANEL_IDS.has(panel)) {
      params.set('tab', panel)
    } else {
      params.set('tab', 'cloud')
    }
    const query = params.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }, [pathname, router, searchParams])

  return (
    <AdminPage
      title="社区动作"
      description="浏览器插件已归档；日常任务走智能体、纯云端或模型密钥。"
    >
      <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="社区动作执行方式">
        {MODE_TABS.map((item) => {
          const active = view.mode === item.id
          return (
            <AdminButton
              key={item.id}
              type="button"
              role="tab"
              variant={active ? 'default' : 'ghost'}
              aria-selected={active}
              onClick={() => openMode(item.id)}
            >
              {item.label}
            </AdminButton>
          )
        })}
      </div>

      {view.mode === 'overview' ? (
        <OverviewPanel onOpenMode={openMode} />
      ) : null}

      {view.mode === 'plan' ? <CommunityOperationsPlan /> : null}

      {view.mode === 'extension' ? <ArchivedExtensionsPanel /> : null}

      {view.mode === 'api' ? <DeepSeekKeysPanel /> : null}


      {view.mode === 'cloud' ? (
        <div className="grid min-w-0 gap-4">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="纯云端任务">
            {CLOUD_PANELS.map((item) => {
              const active = view.panel === item.id
              return (
                <AdminButton
                  key={item.id}
                  type="button"
                  role="tab"
                  size="sm"
                  variant={active ? 'default' : 'ghost'}
                  aria-selected={active}
                  onClick={() => openMode('cloud', item.id)}
                >
                  {item.label}
                </AdminButton>
              )
            })}
          </div>
          <p className="mb-0 text-[13px] leading-6 text-[#5f6156] dark:text-gray-300">
            这些任务不依赖本机插件。页面关掉后，定时发布仍会按计划跑；回复仍需人工确认后才发。
          </p>
          {view.panel === 'x-publish' ? <MorningGreetingClient embedded /> : null}
          {view.panel === 'x-reply' ? <XReplyTasksClient embedded /> : null}
        </div>
      ) : null}
    </AdminPage>
  )
}
