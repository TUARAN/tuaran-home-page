import Link from 'next/link'

const ACCENT = '#c8323f'

function pad(n) {
  return String(n).padStart(2, '0')
}

function ArrowIcon({ className = '' }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.6">
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 15 15 5M7 5h8v8" />
    </svg>
  )
}

function Seal({ size = 'md' }) {
  const box = size === 'lg' ? 'h-14 w-14 text-[22px]' : 'h-10 w-10 text-[16px]'
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-[10px] border-2 font-serif font-bold leading-none ${box}`}
      style={{ borderColor: ACCENT, color: ACCENT }}
    >
      燃
    </span>
  )
}

function ResourceCard({ item, index }) {
  const placeholder = item.status === 'placeholder' || !item.href
  const number = pad(index)

  const body = (
    <>
      <span className="flex items-center justify-between gap-3">
        <span className="font-serif text-[13px] tabular-nums tracking-[0.2em] text-[#a8a29e]">No.{number}</span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium tracking-wide ${
            placeholder ? 'border border-dashed border-[#d6d3d1] text-[#a8a29e]' : 'bg-[#f5efe6] text-[#57534e]'
          }`}
        >
          {placeholder ? '陆续补充' : item.kicker}
        </span>
      </span>
      <h3
        className={`mb-0 mt-3 font-serif text-[1.15rem] sm:mt-5 font-semibold leading-snug tracking-tight ${
          placeholder ? 'text-[#a8a29e]' : 'text-[#1c1917]'
        }`}
      >
        {item.title}
      </h3>
      <span className={`mt-2 block text-[13.5px] leading-6 ${placeholder ? 'text-[#b8b2ad]' : 'text-[#57534e]'}`}>
        {item.note}
      </span>
      <span className="mt-auto flex items-center justify-between pt-4 text-[12px] sm:pt-5">
        {placeholder ? (
          <span className="text-[#b8b2ad]">整理中，补齐后群内同步</span>
        ) : (
          <>
            <span className="font-medium tracking-wide text-[#1c1917]">打开领取</span>
            <span className="inline-flex h-7 w-7 items-center sm:h-8 sm:w-8 justify-center rounded-full border border-[#e7e0d6] text-[#1c1917] transition group-hover:border-[#1c1917] group-hover:bg-[#1c1917] group-hover:text-[#faf7f2]">
              <ArrowIcon className="h-3.5 w-3.5" />
            </span>
          </>
        )}
      </span>
    </>
  )

  const base = 'flex h-full flex-col rounded-2xl px-5 py-4 no-underline sm:p-6'
  if (placeholder) {
    return (
      <article className={`${base} border border-dashed border-[#e2dbd0] bg-[#faf7f2]/60`} aria-label={`${item.title}，陆续补充`}>
        {body}
      </article>
    )
  }

  const linkClass = `group ${base} border border-[#ebe4d9] bg-white text-inherit shadow-[0_1px_0_rgba(28,25,23,0.04)] transition duration-300 hover:-translate-y-0.5 hover:border-[#d6cec2] hover:shadow-[0_18px_40px_-18px_rgba(28,25,23,0.25)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1c1917]`
  if (item.href.startsWith('http')) {
    return (
      <a href={item.href} className={linkClass} target="_blank" rel="noreferrer">
        {body}
      </a>
    )
  }
  return (
    <Link href={item.href} className={linkClass}>
      {body}
    </Link>
  )
}

export default function XiaohongshuCommunityView({ page, shareSlot = null }) {
  const allItems = page.sections.flatMap((section) => section.items)
  const liveCount = allItems.filter((item) => item.status === 'live' && item.href).length
  let running = 0

  return (
    <div className="text-[#1c1917]">
      <p className="mb-0 flex flex-wrap items-center gap-2 text-[12px] tracking-wide text-[#78716c]">
        <Link href="/resources" className="no-underline hover:text-[#1c1917]">资源</Link>
        <span aria-hidden="true">/</span>
        <span>小红书社群</span>
      </p>

      {/* 福利卡 */}
      <header className="relative mt-4 overflow-hidden rounded-[28px] bg-[#1c1917] px-6 py-8 text-[#faf7f2] shadow-[0_30px_80px_-30px_rgba(28,25,23,0.55)] sm:px-10 sm:py-12">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-40 blur-3xl"
          style={{ background: `radial-gradient(circle, ${ACCENT} 0%, transparent 70%)` }}
        />
        <span aria-hidden="true" className="pointer-events-none absolute inset-3 rounded-[22px] border border-white/10 sm:inset-4" />

        <div className="relative flex items-start justify-between gap-4">
          <p className="mb-0 text-[11px] font-medium uppercase tracking-[0.32em] text-[#d6c7b0]">
            Members Only · 群友福利
          </p>
          <p className="mb-0 font-serif text-[13px] tracking-[0.2em] text-[#d6c7b0]">{page.edition}</p>
        </div>

        <div className="relative mt-8 flex items-center gap-4">
          <span
            aria-hidden="true"
            className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-[12px] border-2 font-serif text-[22px] font-bold"
            style={{ borderColor: '#e5484d', color: '#e5484d' }}
          >
            燃
          </span>
          <div className="min-w-0">
            <p className="mb-0 text-[13px] tracking-[0.3em] text-[#a8a29e]">小红书社群</p>
            <p className="mb-0 mt-1 font-serif text-[1.4rem] font-semibold tracking-[0.12em] text-white">{page.groupName}</p>
          </div>
        </div>

        <h1 className="relative mb-0 mt-8 max-w-2xl font-serif text-[1.85rem] font-semibold leading-[1.25] tracking-tight text-white sm:text-[2.6rem]">
          {page.title}
        </h1>
        <p className="relative mb-0 mt-4 max-w-xl text-[15px] leading-7 text-[#d6d3d1]">{page.purpose}</p>

        <dl className="relative mt-8 grid max-w-lg grid-cols-3 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10">
          {[
            { label: '可领取', value: liveCount, unit: '份' },
            { label: '分区', value: page.sections.length, unit: '个' },
            { label: '更新', value: page.date.slice(5).replace('-', '.'), unit: '' },
          ].map((stat) => (
            <div key={stat.label} className="bg-[#1c1917] px-4 py-3">
              <dt className="text-[11px] tracking-[0.2em] text-[#a8a29e]">{stat.label}</dt>
              <dd className="mb-0 mt-1 font-serif text-[1.35rem] font-semibold tabular-nums text-white">
                {stat.value}
                {stat.unit ? <span className="ml-0.5 text-[12px] font-normal text-[#a8a29e]">{stat.unit}</span> : null}
              </dd>
            </div>
          ))}
        </dl>

        <div className="relative mt-8 flex flex-wrap items-center gap-3">
          <a
            href={`#${page.sections[0].id}`}
            className="inline-flex items-center gap-2 rounded-full bg-[#faf7f2] px-5 py-2.5 text-[14px] font-medium text-[#1c1917] no-underline transition hover:bg-white"
          >
            开始领取
            <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 4v12m0 0-5-5m5 5 5-5" />
            </svg>
          </a>
          <time dateTime={page.date} className="text-[12px] tracking-wide text-[#a8a29e]">
            {page.date} 起持续更新
          </time>
        </div>
      </header>

      {/* 目录 */}
      <nav aria-label="页内分区" className="mt-8 grid gap-px overflow-hidden rounded-2xl border border-[#ebe4d9] bg-[#ebe4d9] sm:grid-cols-3">
        {page.sections.map((section, i) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            className="group flex items-center justify-between gap-3 bg-[#fffdf9] px-5 py-4 no-underline transition hover:bg-white"
          >
            <span className="flex items-baseline gap-3">
              <span className="font-serif text-[13px] tabular-nums text-[#a8a29e]">{pad(i + 1)}</span>
              <span className="text-[15px] font-medium text-[#1c1917]">{section.title}</span>
            </span>
            <span className="text-[12px] text-[#a8a29e] group-hover:text-[#1c1917]">{section.items.length} 份</span>
          </a>
        ))}
      </nav>

      <div className="mt-14 space-y-16">
        {page.sections.map((section, sectionIndex) => (
          <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="scroll-mt-24">
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-[#e7e0d6] pb-4">
              <div className="flex items-end gap-4">
                <span aria-hidden="true" className="font-serif text-[2.75rem] font-semibold leading-none tabular-nums" style={{ color: ACCENT }}>
                  {pad(sectionIndex + 1)}
                </span>
                <div>
                  <h2 id={`${section.id}-title`} className="mb-0 font-serif text-[1.5rem] font-semibold tracking-tight text-[#1c1917]">
                    {section.title}
                  </h2>
                  <p className="mb-0 mt-1 text-[13.5px] text-[#78716c]">{section.note}</p>
                </div>
              </div>
              <span className="text-[12px] tracking-wide text-[#a8a29e]">{section.items.length} 份资源</span>
            </div>
            <ul className="mt-6 grid list-none gap-4 p-0 sm:grid-cols-2">
              {section.items.map((item) => {
                running += 1
                return (
                  <li key={item.id} className="m-0">
                    <ResourceCard item={item} index={running} />
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>

      {/* 收尾：转发 */}
      <footer className="mt-16 rounded-[24px] border border-[#ebe4d9] bg-[#fffdf9] px-6 py-8 sm:flex sm:items-center sm:justify-between sm:gap-8 sm:px-10">
        <div className="flex items-start gap-4">
          <Seal />
          <div>
            <p className="mb-0 font-serif text-[1.15rem] font-semibold text-[#1c1917]">觉得有用，转给群里的朋友</p>
            <p className="mb-0 mt-1 text-[13.5px] leading-6 text-[#78716c]">{page.honesty}</p>
          </div>
        </div>
        <div className="mt-5 flex shrink-0 flex-wrap items-center gap-3 sm:mt-0">
          {shareSlot}
          <Link
            href="/resources"
            className="inline-flex items-center rounded-full border border-[#e7e0d6] px-4 py-2 text-[13px] text-[#57534e] no-underline transition hover:border-[#1c1917] hover:text-[#1c1917]"
          >
            更多资源
          </Link>
        </div>
      </footer>
    </div>
  )
}
