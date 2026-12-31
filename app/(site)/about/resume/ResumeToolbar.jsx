'use client'

import Link from 'next/link'

import { editions } from '../../../../lib/site/resume'
import SharePageButton from '../../components/SharePageButton'

export default function ResumeToolbar({ edition, title, text, url }) {
  return (
    <div className="resume-chrome flex flex-wrap items-center gap-2">
      <nav aria-label="简历版本" className="flex flex-wrap gap-1">
        {Object.entries(editions).map(([key, item]) => (
          <Link
            key={key}
            href={item.path}
            aria-current={edition === key ? 'page' : undefined}
            className={`rounded-md px-3 py-1.5 text-sm font-medium no-underline ${edition === key ? 'bg-teal-300 text-slate-950' : 'text-slate-200 hover:bg-slate-700'}`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <a className="article-action-button px-3.5 py-1.5 no-underline" href={`/resumes/${edition}.pdf`} download={`涂阿燃-${editions[edition].label}.pdf`}>
        {edition === 'general' ? '下载精简 PDF' : '下载 PDF'}
      </a>
      <Link href="/about" className="article-action-button px-3.5 py-1.5 text-sm no-underline">
        返回介绍
      </Link>
      <button
        type="button"
        onClick={() => window.print()}
        className="article-action-button px-3.5 py-1.5 text-sm"
      >
        打印网页
      </button>
      <SharePageButton
        title={title}
        text={text}
        url={url}
        exactUrl
        size="md"
        idleLabel="分享"
      />
    </div>
  )
}
