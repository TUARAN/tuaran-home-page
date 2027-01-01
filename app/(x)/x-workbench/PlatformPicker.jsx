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
    if (next !== 'x') url.searchParams.delete('account')
    window.history.replaceState({}, '', url)
    setPlatformState(next)
  }, [platform])

  return [platform, setPlatform]
}

const PLATFORM_COPY = {
  x: { mark: 'X', detail: '评论 · 点赞 · 互关 · 发帖 · 社群' },
  juejin: { mark: '掘', detail: '签到补签 · 沸点 · 文章草稿' },
  xhs: { mark: '红', detail: '评论推荐页 · 发布笔记 · 调整笔记可见' },
  github: { mark: 'GH', detail: 'Star 仓库 · 创建 Issue' },
  csdn: { mark: 'C', detail: '群发粉丝私信' },
  zhihu: { mark: '知', detail: '点赞 · 评论 · 关注' },
  toutiao: { mark: '头', detail: '点赞 · 评论 · 关注' },
}

export default function PlatformPicker({ platform, onChange }) {
  return (
    <div className={s.platformPicker} role="tablist" aria-label="平台">
      {WORKBENCH_PLATFORMS.map((item) => {
        const on = item.id === platform
        const copy = PLATFORM_COPY[item.id] || { mark: item.label.slice(0, 1), detail: item.intro }
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={on}
            data-platform={item.id}
            className={`${s.platformTab} ${on ? s.platformTabOn : ''}`}
            onClick={() => onChange(item.id)}
          >
            <span className={s.platformMark} aria-hidden="true">{copy.mark}</span>
            <span className={s.platformCopy}>
              <span className={s.platformName}>
                {item.label}
                {item.beta ? <span className={`${u.chip} ${u.chipSm}`}>beta</span> : null}
              </span>
              <span className={s.platformDetail}>{copy.detail}</span>
            </span>
            <span className={s.platformState} aria-hidden="true">{on ? '当前' : '切换'}</span>
          </button>
        )
      })}
    </div>
  )
}