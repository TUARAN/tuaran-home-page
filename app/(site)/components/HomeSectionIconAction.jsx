import Link from 'next/link'

const ICON_ACTION_CLASS =
  'home-section-more home-section-icon-action inline-flex h-9 w-9 shrink-0 items-center justify-center border-0 bg-transparent p-0 no-underline focus-visible:rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-45'

export function homeSectionIconActionClass(extra = '') {
  return extra ? `${ICON_ACTION_CLASS} ${extra}` : ICON_ACTION_CLASS
}

const DEFAULT_ICON_SIZE = 23

export function HomeSectionIconGlyph({ icon: Icon, size = DEFAULT_ICON_SIZE, className = '', ...props }) {
  return <Icon size={size} stroke={1.5} className={className} aria-hidden="true" {...props} />
}

export function HomeSectionIconLink({ href, ariaLabel, title, children, className = '', ...props }) {
  return (
    <Link
      href={href}
      className={homeSectionIconActionClass(className)}
      aria-label={ariaLabel}
      title={title || ariaLabel}
      {...props}
    >
      {children}
    </Link>
  )
}

export function HomeSectionIconButton({ ariaLabel, title, children, className = '', type = 'button', ...props }) {
  return (
    <button
      type={type}
      className={homeSectionIconActionClass(className)}
      aria-label={ariaLabel}
      title={title || ariaLabel}
      {...props}
    >
      {children}
    </button>
  )
}