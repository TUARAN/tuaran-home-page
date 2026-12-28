export function bindDrawer(drawer, opener, close, doc = document, desktop = window.matchMedia('(min-width: 1280px)')) {
  const original = doc.body.style.overflow
  const controls = () => Array.from(drawer.querySelectorAll('a[href],button,input,select,textarea,[tabindex]'))
    .filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length)
  const onResize = () => { if (desktop.matches) close() }
  const onKey = e => {
    if (e.defaultPrevented || e.isComposing) return
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
    }
    if (e.key !== 'Tab') return
    const items = controls()
    const first = items[0] || drawer
    const last = items.at(-1) || drawer
    if (!items.includes(doc.activeElement) || doc.activeElement === (e.shiftKey ? first : last)) {
      e.preventDefault()
      ;(e.shiftKey ? last : first).focus()
    }
  }
  doc.body.style.overflow = 'hidden'
  doc.addEventListener('keydown', onKey)
  desktop.addEventListener('change', onResize)
  const first = controls()[0] || drawer
  first.focus({ preventScroll: true })
  onResize()
  return () => {
    doc.removeEventListener('keydown', onKey)
    desktop.removeEventListener('change', onResize)
    doc.body.style.overflow = original
    if (opener?.isConnected && !desktop.matches) opener.focus({ preventScroll: true })
  }
}
