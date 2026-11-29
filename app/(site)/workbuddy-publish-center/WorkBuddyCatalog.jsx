'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { IconArrowUpRight, IconDownload, IconPackage, IconShieldCheck } from '@tabler/icons-react'

import AgentCenterControls, { AgentCenterEmpty } from '../components/AgentCenterControls'
import AgentAccessGate from '../components/AgentAccessGate'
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
  catalogActionGhostClass,
  catalogActionPrimaryClass,
  catalogGridClass,
} from '../components/AgentCatalogCard'
import { agentWorkbuddyResourceKey } from '../../../lib/agentCenters/accessKeys.mjs'

const TABS = [
  { id: 'all', label: '全部能力包' },
  { id: 'Skill', label: 'Skill' },
  { id: 'MCP', label: 'MCP' },
  { id: 'ready', label: '可测试 / 可上传' },
]

function formatBytes(bytes) {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`
}

function PackageCard({ artifact }) {
  const ready = artifact.readiness === 'ready'
  return (
    <AgentCatalogCard id={artifact.id}>
      <AgentCatalogCardBody>
        <AgentCatalogCardHeader
          icon={<AgentCatalogIcon tone="workbuddy"><IconPackage size={19} stroke={1.7} /></AgentCatalogIcon>}
          badges={<AgentCatalogPill variant={ready ? 'ready' : 'review'}>{artifact.readinessLabel}</AgentCatalogPill>}
        />
        <AgentCatalogSlug>
          {artifact.kind} · {artifact.id}
        </AgentCatalogSlug>
        <AgentCatalogTitle as="h3">{artifact.title}</AgentCatalogTitle>
        <AgentCatalogDesc className="mb-1">{artifact.note}</AgentCatalogDesc>
        <AgentCatalogFooter className="mt-4">
          <Link href={artifact.sourceUrl} className={catalogActionGhostClass}>
            查看详情 <IconArrowUpRight size={14} />
          </Link>
          <AgentAccessGate resourceKey={agentWorkbuddyResourceKey(artifact.id)} unitLabel="WorkBuddy 能力包" variant="inline">
            <a href={artifact.downloadUrl} download className={catalogActionPrimaryClass}>
              <IconDownload size={14} /> 下载 ZIP · {formatBytes(artifact.bytes)}
            </a>
          </AgentAccessGate>
        </AgentCatalogFooter>
      </AgentCatalogCardBody>
    </AgentCatalogCard>
  )
}

export default function WorkBuddyCatalog({ artifacts, sectionId = 'items', embedded = false }) {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState('all')
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return artifacts.filter((artifact) => {
      const tabMatch = tab === 'all' || artifact.kind === tab || (tab === 'ready' && artifact.readiness === 'ready')
      const text = `${artifact.kind} ${artifact.id} ${artifact.title} ${artifact.note} ${artifact.readinessLabel}`.toLowerCase()
      return tabMatch && (!needle || text.includes(needle))
    })
  }, [artifacts, query, tab])

  return (
    <section id={sectionId} className={`scroll-mt-28 ${embedded ? 'embedded-agent-catalog' : ''}`}>
      <AgentCatalogSectionLead
        kicker={embedded ? 'WORKBUDDY' : 'Install packages'}
        title={embedded ? 'WorkBuddy 能力包' : '找到适合 WorkBuddy 的能力包'}
        description="按包类型和可用状态筛选，查看来源后下载。"
        aside={(
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--site-faint)]">
            <IconShieldCheck size={16} /> 状态与风险已标注
          </span>
        )}
      />
      <AgentCenterControls
        query={query}
        onQueryChange={setQuery}
        placeholder="搜索能力包、用途或状态"
        tabs={TABS}
        activeTab={tab}
        onTabChange={setTab}
        count={filtered.length}
        countLabel="个能力包"
        onClear={() => { setQuery(''); setTab('all') }}
      />
      <div className={catalogGridClass}>
        {filtered.length ? filtered.map((artifact) => <PackageCard key={artifact.id} artifact={artifact} />) : <AgentCenterEmpty noun="能力包" />}
      </div>
      <p className="mb-0 mt-6 rounded-xl bg-[#f2f1ec] px-4 py-3 text-[11px] leading-5 text-[var(--site-muted)] dark:bg-[#1b2530]">
        “需复核”或“测试”状态的包仍可下载，但不代表已通过市场审核。安装或提交前，请在详情页核对适用范围、授权和配置要求。
      </p>
    </section>
  )
}