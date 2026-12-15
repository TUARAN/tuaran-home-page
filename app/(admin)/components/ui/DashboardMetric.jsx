import Link from 'next/link'
import { IconArrowRight } from '@tabler/icons-react'
import { AdminIcon } from '../../../../lib/admin/adminIcons'

const toneClasses = {
  success: 'text-emerald-600 dark:text-emerald-400',
  warning: 'text-amber-600 dark:text-amber-400',
  danger: 'text-rose-600 dark:text-rose-400',
  neutral: 'text-[#15140f] dark:text-gray-100',
}

export default function DashboardMetric({ label, value, sub, icon, tone = 'neutral', href, index }) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-2 text-[11.5px] font-medium text-[#77796d] dark:text-gray-400">
        <span className="flex min-w-0 items-center gap-2">
          <AdminIcon name={icon} size={15} className={toneClasses[tone]} />
          {label}
        </span>
        {href ? (
          <IconArrowRight
            size={14}
            className="shrink-0 text-[#b0b2a6] transition-transform group-hover:translate-x-0.5 group-hover:text-[#67695d] group-focus-visible:translate-x-0.5 group-focus-visible:text-[#15140f] dark:text-gray-600 dark:group-hover:text-gray-300 dark:group-focus-visible:text-gray-100"
            aria-hidden="true"
          />
        ) : null}
      </span>
      <span className={`mt-2 block text-[1.45rem] font-semibold leading-none tabular-nums ${toneClasses[tone]}`}>
        {value}
      </span>
      <span className="mt-1.5 block truncate text-[11px] text-[#929487] dark:text-gray-500">{sub}</span>
    </>
  )
  const dividerClass =
    index === 0
      ? ''
      : index % 2 === 1
        ? 'border-l border-[#e6e7df] dark:border-[#1b2430]'
        : 'border-t border-[#e6e7df] dark:border-[#1b2430] md:border-l md:border-t-0'
  const className = `group min-w-0 px-4 py-3.5 transition hover:bg-[#f8f8f4] focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600 dark:hover:bg-[#131b25] ${dividerClass}`

  return href ? (
    <Link href={href} className={className} aria-label={`查看${label}`}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  )
}
