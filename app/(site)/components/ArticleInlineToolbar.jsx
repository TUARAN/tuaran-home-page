'use client'

import { Children, Fragment, isValidElement, useLayoutEffect, useMemo, useRef, useState } from 'react'

import ArticleActionsDropdown from './ArticleActionsDropdown'

const GAP_PX = 8

export function ArticleInlineToolbarItem({ children, keep = false }) {
  return (
    <span className="article-inline-toolbar__item" data-keep={keep ? 'true' : undefined}>
      {children}
    </span>
  )
}

function flattenToolbarChildren(children) {
  const items = []

  Children.forEach(children, (child) => {
    if (!child) return
    if (isValidElement(child) && child.type === Fragment) {
      Children.forEach(child.props.children, (nested) => {
        if (nested) items.push(nested)
      })
      return
    }
    items.push(child)
  })

  return items
}

function getItemKeep(child) {
  return isValidElement(child) && child.type === ArticleInlineToolbarItem && Boolean(child.props.keep)
}

function unwrapItem(child) {
  if (isValidElement(child) && child.type === ArticleInlineToolbarItem) {
    return {
      keep: Boolean(child.props.keep),
      content: child.props.children,
    }
  }
  return { keep: false, content: child }
}

export default function ArticleInlineToolbar({
  children,
  className = '',
  menuLabel = '更多',
  menuAlign = 'start',
}) {
  const rawItems = useMemo(() => flattenToolbarChildren(children), [children])
  const parsedItems = useMemo(() => rawItems.map(unwrapItem), [rawItems])
  const rootRef = useRef(null)
  const measureRef = useRef(null)
  const moreMeasureRef = useRef(null)
  const [overflowCount, setOverflowCount] = useState(0)

  useLayoutEffect(() => {
    const root = rootRef.current
    const measure = measureRef.current
    if (!root || !measure) return undefined

    function measureWidths() {
      const itemEls = measure.querySelectorAll('.article-inline-toolbar__item')
      return Array.from(itemEls, (el) => el.getBoundingClientRect().width)
    }

    function totalWidth(widths, count) {
      let sum = 0
      for (let i = 0; i < count; i += 1) {
        sum += widths[i] || 0
        if (i > 0) sum += GAP_PX
      }
      return sum
    }

    function run() {
      const widths = measureWidths()
      const totalItems = parsedItems.length
      const trackWidth = root.clientWidth
      const moreWidth = moreMeasureRef.current?.getBoundingClientRect().width ?? 52
      let visible = totalItems

      while (visible > 0) {
        const needsMenu = visible < totalItems
        const budget = trackWidth - (needsMenu ? moreWidth + GAP_PX : 0)
        if (totalWidth(widths, visible) <= budget) break

        let next = visible - 1
        while (next >= 0 && parsedItems[next].keep) next -= 1
        if (next < 0) break
        visible = next
      }

      const nextOverflow = totalItems - visible
      setOverflowCount((value) => (value === nextOverflow ? value : nextOverflow))
    }

    const observer = new ResizeObserver(() => run())
    observer.observe(root)
    run()

    return () => observer.disconnect()
  }, [parsedItems])

  const visibleCount = Math.max(0, parsedItems.length - overflowCount)
  const visibleItems = parsedItems.slice(0, visibleCount)
  const overflowItems = parsedItems.slice(visibleCount)

  return (
    <div ref={rootRef} className={`article-inline-toolbar ${className}`.trim()}>
      <div className="article-inline-toolbar__track">
        <div className="article-inline-toolbar__visible">
          {visibleItems.map((item, index) => (
            <span
              key={`visible-${index}`}
              className="article-inline-toolbar__item"
              data-keep={item.keep ? 'true' : undefined}
            >
              {item.content}
            </span>
          ))}
        </div>
        {overflowCount > 0 ? (
          <ArticleActionsDropdown label={menuLabel} align={menuAlign}>
            {overflowItems.map((item, index) => (
              <div key={`overflow-${index}`} className="article-inline-toolbar__menu-row">
                {item.content}
              </div>
            ))}
          </ArticleActionsDropdown>
        ) : null}
      </div>
      <div ref={measureRef} className="article-inline-toolbar__measure" aria-hidden="true">
        {parsedItems.map((item, index) => (
          <span key={`measure-${index}`} className="article-inline-toolbar__item">
            {item.content}
          </span>
        ))}
        <span ref={moreMeasureRef} className="article-inline-toolbar__more-measure">
          <span className="article-action-button px-3 py-1 text-xs">{menuLabel}</span>
        </span>
      </div>
    </div>
  )
}