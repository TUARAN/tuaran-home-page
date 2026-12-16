import Image from 'next/image'

import { getSiteHonorProvider, listSiteHonorsSorted } from '../../../lib/site/siteHonors'

function HonorCard({ honor }) {
  const provider = getSiteHonorProvider(honor.providerId)

  return (
    <article
      id={honor.id}
      className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#dfe0d8] bg-white shadow-sm dark:border-[#232c36] dark:bg-[#121821]"
    >
      {honor.image ? (
        <a
          href={honor.image}
          target="_blank"
          rel="noopener noreferrer"
          className="group relative block bg-[#f8f9fa] dark:bg-[#0d1219]"
        >
          <Image
            src={honor.image}
            alt={honor.imageAlt || honor.title}
            width={honor.imageWidth || 800}
            height={honor.imageHeight || 1000}
            className="mx-auto h-auto w-full max-w-[360px] object-contain transition group-hover:opacity-95"
            sizes="(max-width: 640px) 100vw, 360px"
          />
        </a>
      ) : (
        <div
          className="flex min-h-[220px] flex-col items-center justify-center px-6 py-10"
          style={{ background: `linear-gradient(180deg, ${provider?.accent || '#e8eaed'}22 0%, transparent 100%)` }}
        >
          {honor.metric ? (
            <p className="font-serif text-4xl font-semibold tracking-tight text-[#1a73e8] dark:text-[#8ab4f8]">
              {honor.metric}
            </p>
          ) : null}
          {honor.metricLabel ? (
            <p className="mt-1 text-sm text-[#5f6368] dark:text-gray-400">{honor.metricLabel}</p>
          ) : null}
        </div>
      )}

      <div className="flex flex-1 flex-col gap-3 border-t border-[#eceee8] px-4 py-4 dark:border-[#232c36]">
        <div className="flex flex-wrap items-center gap-2">
          {provider ? (
            <span className="rounded-full border border-[#dadce0] bg-[#f8f9fa] px-2.5 py-0.5 text-[11px] font-medium text-[#3c4043] dark:border-[#3c4043] dark:bg-[#1e242c] dark:text-gray-200">
              {provider.name} · {provider.program}
            </span>
          ) : null}
          <time
            dateTime={honor.date}
            className="font-mono text-[11px] text-[#858876] dark:text-[#8e9ab0]"
          >
            {honor.dateLabel}
          </time>
        </div>
        <h2 className="text-[15px] font-semibold leading-snug text-[#15140f] dark:text-gray-100">
          {honor.title}
        </h2>
        <p className="text-[13px] leading-6 text-[#51514a] dark:text-gray-300">{honor.summary}</p>
        {honor.periodDays ? (
          <p className="mt-auto font-mono text-[10px] uppercase tracking-[0.14em] text-[#858876] dark:text-[#8e9ab0]">
            统计窗口 · 过去 {honor.periodDays} 天
          </p>
        ) : null}
      </div>
    </article>
  )
}

export default function HonorWallGrid() {
  const honors = listSiteHonorsSorted()

  if (!honors.length) {
    return (
      <p className="rounded-xl border border-dashed border-[#dfe0d8] px-4 py-8 text-center text-sm text-[#666] dark:border-gray-700 dark:text-gray-400">
        还没有收录的里程碑。
      </p>
    )
  }

  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {honors.map((honor) => (
        <li key={honor.id} className="min-w-0">
          <HonorCard honor={honor} />
        </li>
      ))}
    </ul>
  )
}