'use client'

import { useEffect, useId, useRef, useState } from 'react'

export default function ArticleActionsDropdown({
  label = '更多',
  children,
  placement = 'bottom',
  align = 'end',
  closeOnSelect = false,
  triggerClassName = '',
}) {
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const rootRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined

    function onPointerDown(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }

    function onKeyDown(event) {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div ref={rootRef} className="article-actions-dropdown" data-open={open ? 'true' : 'false'}>
      <button
        type="button"
        className={`article-action-button px-3 py-1 text-xs ${triggerClassName}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <svg
          viewBox="0 0 14 14"
          aria-hidden="true"
          className="article-actions-dropdown-chevron h-3.5 w-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 5.5 7 9.5l4-4" />
        </svg>
        <span>{label}</span>
      </button>
      <div
        id={menuId}
        role="menu"
        className={`article-actions-dropdown-menu${placement === 'top' ? ' article-actions-dropdown-menu-top' : ''}${align === 'start' ? ' article-actions-dropdown-menu-start' : ''}`}
        onClick={closeOnSelect ? (event) => {
          if (event.target.closest('button, a')) setOpen(false)
        } : undefined}
      >
        {children}
      </div>
    </div>
  )
}
