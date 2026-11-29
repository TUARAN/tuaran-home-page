/** 智能应用中心目录卡片：Skill / MCP / Prompt / WorkBuddy 共用骨架与字号。 */

export const catalogGridClass =
  'agent-catalog-grid grid gap-3 sm:grid-cols-2 xl:grid-cols-3'

export const catalogCardClass =
  'group flex min-w-0 scroll-mt-28 flex-col overflow-hidden rounded-[18px] border border-[#d8d3c9] bg-white/95 transition duration-200 hover:-translate-y-0.5 hover:border-[#c8c1b7] hover:shadow-[0_12px_28px_rgba(54,47,38,0.08)] dark:border-[#2b333e] dark:bg-[#111821]/95 dark:hover:border-[#4d5967]'

export function AgentCatalogCard({ id, children, className = '' }) {
  return (
    <article id={id} className={`${catalogCardClass} ${className}`.trim()}>
      {children}
    </article>
  )
}

export function AgentCatalogCardBody({ children, className = '' }) {
  return <div className={`flex flex-1 flex-col p-4 ${className}`.trim()}>{children}</div>
}

export function AgentCatalogCardTop({ children, className = '' }) {
  return <div className={`px-4 pt-4 ${className}`.trim()}>{children}</div>
}

export function AgentCatalogCardHeader({ icon, badges }) {
  return (
    <div className="mb-2.5 flex items-start justify-between gap-2">
      {icon}
      {badges ? <div className="flex max-w-[58%] flex-wrap items-center justify-end gap-1">{badges}</div> : null}
    </div>
  )
}

const ICON_TONES = {
  neutral: 'bg-[#efece5] text-[#5c574f] dark:bg-[#24303c] dark:text-[#c9d6e5]',
  mcp: 'bg-[#e6ecf0] text-[#42617a] dark:bg-[#20313e] dark:text-[#b9d0de]',
  mcpLocal: 'bg-[#e8efe4] text-[#4d6b4a] dark:bg-[#1e3328] dark:text-[#b9d8bd]',
  prompt: 'bg-[#efe9dc] text-[#6a5a42] dark:bg-[#2b2418] dark:text-[#e0cc94]',
  workbuddy: 'bg-[#e4eee8] text-[#356451] dark:bg-[#1e352e] dark:text-[#b7d9c5]',
}

export function AgentCatalogIcon({ children, tone = 'neutral' }) {
  return (
    <span
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] transition group-hover:scale-[1.02] ${ICON_TONES[tone] || ICON_TONES.neutral}`}
    >
      {children}
    </span>
  )
}

const PILL_VARIANTS = {
  neutral: 'bg-[#eeefe9] text-[#626653] dark:bg-[#25303a] dark:text-[#c9d6e5]',
  prompt: 'bg-[#f2ecdc] text-[#78612f] dark:bg-[#332b1d] dark:text-[#e0cc94]',
  ready: 'bg-[#e3efe5] text-[#376344] dark:bg-[#1e3627] dark:text-[#b9d8bd]',
  review: 'bg-[#f5ead5] text-[#825f27] dark:bg-[#3b2e19] dark:text-[#e5ca94]',
  install: 'bg-[#edff64] text-[#242418]',
}

export function AgentCatalogPill({ children, variant = 'neutral' }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold leading-4 ${PILL_VARIANTS[variant] || PILL_VARIANTS.neutral}`}
    >
      {children}
    </span>
  )
}

export function AgentCatalogSlug({ children }) {
  return <p className="mb-1 truncate font-mono text-[10px] text-[var(--site-faint)]">{children}</p>
}

export function AgentCatalogTitle({ children, as: Tag = 'h2' }) {
  return (
    <Tag className="mb-1.5 border-b-0 pb-0 text-[15px] font-bold leading-snug tracking-[-0.02em] text-[var(--site-ink)]">
      {children}
    </Tag>
  )
}

export function AgentCatalogDesc({ children, className = '' }) {
  return (
    <p className={`mb-0 line-clamp-2 text-xs leading-5 text-[var(--site-muted)] ${className}`.trim()}>
      {children}
    </p>
  )
}

export function AgentCatalogFooter({ children, className = '' }) {
  return (
    <div
      className={`mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[#e8e3da] pt-3 dark:border-[#2a333d] ${className}`.trim()}
    >
      {children}
    </div>
  )
}

export const catalogActionPrimaryClass =
  'inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-full bg-[#171717] px-3 text-[11px] font-semibold text-white no-underline transition-colors hover:bg-[#424242] dark:bg-[#d9deca] dark:text-[#151713] dark:hover:bg-white'

export const catalogActionGhostClass =
  'inline-flex items-center gap-1 text-[11px] font-medium text-[var(--site-muted)] no-underline transition-colors hover:text-[var(--site-ink)] hover:!no-underline'

export function AgentCatalogSectionLead({ kicker, title, description, aside }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        {kicker ? (
          <p className="mb-1 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#9b634d] dark:text-[#c4a78a]">
            {kicker}
          </p>
        ) : null}
        <h2 className="mb-1 border-b-0 pb-0 text-[clamp(1.5rem,2.4vw,2rem)] font-black tracking-[-0.04em] text-[var(--site-ink)]">
          {title}
        </h2>
        {description ? <p className="mb-0 text-xs leading-5 text-[var(--site-muted)]">{description}</p> : null}
      </div>
      {aside || null}
    </div>
  )
}