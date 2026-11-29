'use client'

import { useMemo, useState } from 'react'
import { IconBraces, IconSparkles } from '@tabler/icons-react'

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
import PromptCopyButton, { PromptDetailButton } from './PromptCopyButton'

const TABS = [
  { id: 'all', label: '全部模板' },
  { id: '入门', label: '快速上手' },
  { id: '进阶', label: '进阶任务' },
  { id: '工程化', label: '工程化' },
]

function PromptCard({ item }) {
  return (
    <AgentCatalogCard id={item.id}>
      <AgentCatalogCardBody>
        <AgentCatalogCardHeader
          icon={<AgentCatalogIcon tone="prompt"><IconBraces size={19} stroke={1.35} /></AgentCatalogIcon>}
          badges={<AgentCatalogPill variant="prompt">{item.level}</AgentCatalogPill>}
        />
        <AgentCatalogSlug>
          {item.category} · {item.name}
        </AgentCatalogSlug>
        <AgentCatalogTitle>{item.title}</AgentCatalogTitle>
        <AgentCatalogDesc className="mb-1">{item.desc}</AgentCatalogDesc>
        <AgentCatalogFooter className="mt-4">
          <PromptDetailButton id={item.id} title={item.title} description={item.desc} prompt={item.prompt} />
          <PromptCopyButton prompt={item.prompt} promptId={item.id} />
        </AgentCatalogFooter>
      </AgentCatalogCardBody>
    </AgentCatalogCard>
  )
}

export default function PromptCatalog({ prompts, sectionId = 'items', embedded = false }) {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState('all')
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return prompts.filter((item) => {
      const tabMatch = tab === 'all' || item.level === tab
      const text = `${item.name} ${item.title} ${item.category} ${item.level} ${item.desc}`.toLowerCase()
      return tabMatch && (!needle || text.includes(needle))
    })
  }, [prompts, query, tab])

  return (
    <section id={sectionId} className={`scroll-mt-28 ${embedded ? 'embedded-agent-catalog' : ''}`}>
      <AgentCatalogSectionLead
        kicker={embedded ? 'PROMPT' : 'Explore prompts'}
        title={embedded ? '可复制的任务模板' : '从真实任务开始'}
        description="按难度和用途找到模板，预览后复制并替换占位内容。"
        aside={(
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--site-faint)]">
            <IconSparkles size={16} /> 含输入与验收约束
          </span>
        )}
      />
      <AgentCenterControls
        query={query}
        onQueryChange={setQuery}
        placeholder="搜索任务、场景或模板名"
        tabs={TABS}
        activeTab={tab}
        onTabChange={setTab}
        count={filtered.length}
        countLabel="个可复制模板"
        onClear={() => { setQuery(''); setTab('all') }}
      />
      <div className={catalogGridClass}>
        {filtered.length ? filtered.map((item) => <PromptCard key={item.id} item={item} />) : <AgentCenterEmpty noun="Prompt 模板" />}
      </div>
      <div className="mt-6 grid gap-2 rounded-2xl bg-[#f2f1ec] p-4 dark:bg-[#1b2530] sm:grid-cols-3 sm:p-5">
        {['替换方括号里的任务信息', '补上模型无法自行获得的资料', '用验收标准检查结果'].map((text, index) => (
          <div key={text} className="flex gap-2.5">
            <span className="font-mono text-[10px] font-bold text-[#8b682c] dark:text-[#e0cc94]">0{index + 1}</span>
            <span className="text-[11px] leading-5 text-[var(--site-muted)]">{text}</span>
          </div>
        ))}
      </div>
    </section>
  )
}