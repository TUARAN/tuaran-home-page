'use client'

import { useMemo, useState } from 'react'
import { IconCloud, IconPlugConnected, IconShieldCheck, IconTerminal2 } from '@tabler/icons-react'

import AgentCenterControls, { AgentCenterEmpty } from '../components/AgentCenterControls'
import {
  AgentCatalogCard,
  AgentCatalogCardBody,
  AgentCatalogCardHeader,
  AgentCatalogDesc,
  AgentCatalogFooter,
  AgentCatalogIcon,
  AgentCatalogPill,
  AgentCatalogSectionLead,
  AgentCatalogSlug,
  AgentCatalogTitle,
  catalogGridClass,
} from '../components/AgentCatalogCard'
import McpConfigActions from './McpConfigActions'

const TABS = [
  { id: 'all', label: '全部服务' },
  { id: 'remote', label: '远程 HTTP' },
  { id: 'local', label: '本地 stdio' },
]

function ServiceCard({ service }) {
  const prompts = service.prompts || [service.prompt]
  const local = service.kind === 'local'
  const Icon = local ? IconTerminal2 : IconCloud

  return (
    <AgentCatalogCard id={service.name}>
      <AgentCatalogCardBody>
        <AgentCatalogCardHeader
          icon={<AgentCatalogIcon tone={local ? 'mcpLocal' : 'mcp'}><Icon size={19} stroke={1.7} /></AgentCatalogIcon>}
          badges={<AgentCatalogPill>{service.transport}</AgentCatalogPill>}
        />
        <AgentCatalogSlug>{service.name}</AgentCatalogSlug>
        <AgentCatalogTitle>{service.title}</AgentCatalogTitle>
        <AgentCatalogDesc className="mb-3">{service.desc}</AgentCatalogDesc>
        <div className="mb-3 flex flex-wrap gap-1">{service.tags.map((tag) => <AgentCatalogPill key={tag}>{tag}</AgentCatalogPill>)}</div>
        <h3 className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--site-faint)]">
          可调用工具 · {service.tools.length}
        </h3>
        <div className="mb-3 flex max-h-14 flex-wrap gap-1 overflow-hidden">
          {service.tools.map((tool) => (
            <code
              key={tool}
              className="rounded-md bg-[#f3f4ef] px-1.5 py-0.5 font-mono text-[10px] text-[#555640] dark:bg-[#25303a] dark:text-gray-300"
            >
              {tool}
            </code>
          ))}
        </div>
        <details className="mb-1 rounded-xl bg-[#f5f3ee] p-3 dark:bg-[#1a2530]">
          <summary className="cursor-pointer text-[11px] font-semibold text-[var(--site-muted)]">查看调用示例</summary>
          {prompts.length > 1 ? (
            <ol className="mb-0 mt-2 grid gap-1 pl-4 text-[11px] leading-5 text-[#34362e] dark:text-gray-200">
              {prompts.map((prompt) => <li key={prompt}>{prompt}</li>)}
            </ol>
          ) : (
            <p className="mb-0 mt-2 text-[11px] leading-5 text-[#34362e] dark:text-gray-200">{prompts[0]}</p>
          )}
        </details>
        {service.guide ? (
          <p className="mb-0 text-[11px] leading-5 text-[var(--site-muted)]">本地路径和环境变量需要按当前设备修改。</p>
        ) : null}
        <AgentCatalogFooter className="mt-3">
          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--site-faint)]">
            <IconPlugConnected size={14} /> 配置后可调用
          </span>
          <McpConfigActions title={service.title} config={service.config} codexConfig={service.codexConfig} serviceName={service.name} />
        </AgentCatalogFooter>
      </AgentCatalogCardBody>
    </AgentCatalogCard>
  )
}

export default function McpCatalog({ services, sectionId = 'items', embedded = false }) {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState('all')
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return services.filter((service) => {
      const tabMatch = tab === 'all' || service.kind === tab
      const text = `${service.name} ${service.title} ${service.desc} ${service.tags.join(' ')} ${service.tools.join(' ')}`.toLowerCase()
      return tabMatch && (!needle || text.includes(needle))
    })
  }, [query, services, tab])

  return (
    <section id={sectionId} className={`scroll-mt-28 ${embedded ? 'embedded-agent-catalog' : ''}`}>
      <AgentCatalogSectionLead
        kicker={embedded ? 'MCP' : 'Explore services'}
        title={embedded ? '可连接的 MCP 服务' : '选择要连接的服务'}
        description="先确认运行位置和权限边界，再复制客户端配置。"
        aside={(
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--site-faint)]">
            <IconShieldCheck size={16} /> 权限已标注
          </span>
        )}
      />
      <AgentCenterControls
        query={query}
        onQueryChange={setQuery}
        placeholder="搜索服务、工具或用途"
        tabs={TABS}
        activeTab={tab}
        onTabChange={setTab}
        count={filtered.length}
        countLabel="个可连接服务"
        onClear={() => { setQuery(''); setTab('all') }}
      />
      <div className={catalogGridClass}>
        {filtered.length ? filtered.map((service) => <ServiceCard key={service.name} service={service} />) : <AgentCenterEmpty noun="MCP 服务" />}
      </div>
    </section>
  )
}