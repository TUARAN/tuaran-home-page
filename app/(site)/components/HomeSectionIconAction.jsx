import Link from 'next/link'

const ICON_ACTION_CLASS =
  'home-section-more home-section-icon-action inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border p-0 no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-45'

export function homeSectionIconActionClass(extra = '', tone = '') {
  const toneClass = tone ? `home-section-icon-action--${tone}` : ''
  return [ICON_ACTION_CLASS, toneClass, extra].filter(Boolean).join(' ')
}

const DEFAULT_ICON_SIZE = 23

export function HomeSectionIconGlyph({ icon: Icon, size = DEFAULT_ICON_SIZE, className = '', ...props }) {
  return <Icon size={size} stroke={1.5} className={className} aria-hidden="true" {...props} />
}

export function HomeSectionIconLink({ href, ariaLabel, title, children, className = '', tone = '', ...props }) {
  return (
    <Link
      href={href}
      className={homeSectionIconActionClass(className, tone)}
      aria-label={ariaLabel}
      title={title || ariaLabel}
      {...props}
    >
      {children}
    </Link>
  )
}

export function HomeSectionIconButton({ ariaLabel, title, children, className = '', tone = '', type = 'button', ...props }) {
  return (
    <button
      type={type}
      className={homeSectionIconActionClass(className, tone)}
      aria-label={ariaLabel}
      title={title || ariaLabel}
      {...props}
    >
      {children}
    </button>
  )
}