'use client'

import { useState } from 'react'

import { GEO_CITATION_PROMPTS } from '../../../../lib/site/geoGovernance'

export default function GeoCitationPrompts() {
  const [copied, setCopied] = useState('')

  async function copyGroup(group) {
    const text = group.prompts.join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(group.id)
      window.setTimeout(() => setCopied((current) => (current === group.id ? '' : current)), 1800)
    } catch {
      setCopied('')
    }
  }

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {GEO_CITATION_PROMPTS.map((group) => (
        <article key={group.id} className="rounded-lg border border-[#e2e3da] p-4 dark:border-[#243040]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-semibold text-[#15140f] dark:text-gray-100">{group.label}</h3>
              <p className="mb-0 mt-0.5 text-[11.5px] leading-5 text-[#67695d] dark:text-gray-400">{group.note}</p>
            </div>
            <button
              type="button"
              onClick={() => copyGroup(group)}
              className="shrink-0 rounded-md border border-[#d8dad0] bg-white px-2.5 py-1 text-[11px] text-[#55574f] transition hover:border-[#aaa99d] dark:border-[#293545] dark:bg-[#111821] dark:text-gray-400"
            >
              {copied === group.id ? '已复制' : `复制 ${group.prompts.length} 条`}
            </button>
          </div>
          <ul className="mb-0 mt-3 space-y-1.5 text-[12px] leading-5 text-[#55574f] dark:text-gray-400">
            {group.prompts.map((prompt) => (
              <li key={prompt} className="flex gap-1.5">
                <span className="shrink-0 text-[#9a9c8e] dark:text-[#5d6b80]" aria-hidden="true">·</span>
                <span>{prompt}</span>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  )
}
