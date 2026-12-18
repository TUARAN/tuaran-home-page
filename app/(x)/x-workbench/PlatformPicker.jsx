'use client'

import { useCallback, useEffect, useState } from 'react'

import { WORKBENCH_PLATFORMS, isWorkbenchPlatform } from '../../../lib/x/workbench/platforms.mjs'
import u from './ui.module.css'
import s from './board.module.css'

const STORAGE_KEY = 'xWorkbenchPlatformV1'

function readPlatform() {
  if (typeof window === 'undefined') return 'x'
  const fromUrl = new URLSearchParams(window.location.search).get('platform')
  if (isWorkbenchPlatform(fromUrl)) return fromUrl
  try {
    const stored = window.sessionStorage.getItem(STORAGE_KEY)
    if (isWorkbenchPlatform(stored)) return stored
  } catch { /* ignore */ }
  return 'x'
}

export function useWorkbenchPlatform() {
  const [platform, setPlatformState] = useState('x')

  useEffect(() => {
    setPlatformState(readPlatform())
    const onPop = () => setPlatformState(readPlatform())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const setPlatform = useCallback((next) => {
    if (!isWorkbenchPlatform(next) || next === platform) return
    try { window.sessionStorage.setItem(STORAGE_KEY, next) } catch { /* ignore */ }
    const url = new URL(window.location.href)
    url.searchParams.set('platform', next)
    window.history.replaceState({}, '', url)
    setPlatformState(next)
  }, [platform])

  return [platform, setPlatform]
}

export default function PlatformPicker({ platform, onChange }) {
  return (
    <div className={s.platformPicker} role="tablist" aria-label="平台">
      {WORKBENCH_PLATFORMS.map((item) => {
        const on = item.id === platform
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={on}
            className={`${s.platformTab} ${on ? s.platformTabOn : ''}`}
            onClick={() => onChange(item.id)}
          >
            {item.label}
            {item.beta ? <span className={`${u.chip} ${u.chipSm}`}>beta</span> : null}
          </button>
        )
      })}
    </div>
  )
}