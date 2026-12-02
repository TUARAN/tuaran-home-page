'use client'

import Link from 'next/link'
import { IconRefresh } from '@tabler/icons-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import {
  chooseHomeRecommendationBatch,
  DEFAULT_HOME_RECOMMENDATION_CLIENT_SETTINGS,
  getHomeRecommendationBatchNumber,
  getHomeRecommendationNavigationType,
  getHomeRecommendationRotateDelayMs,
  HOME_ARTICLE_HOME_VISIBLE_COUNT,
  HOME_ARTICLE_SCOPE_META,
  HOME_ARTICLE_SCOPE_TAB_KEYS,
  chooseHomeLatestInitialBatch,
  orderHomeLatestCatalogWithPins,
  HOME_RECOMMENDATION_RELOAD_GUARD,
  homeArticleScopeSurface,
  listHomeArticleScopeCatalog,
  mergeHomeRecommendationSettings,
  nextHomeRecommendationBatchOffset,
  readHomeRecommendationBatchOffset,
  reconcilePaintedHomeRecommendationLatest,
  reconcilePaintedHomeRecommendationPins,
  selectHomeRecommendationItems,
  sameHomeRecommendationSettings,
  sliceHomeArticleScopeItems,
  writeHomeRecommendationBatchOffset,
} from '../../../lib/home/homeRecommendationEngine'
import { HOME_OBSERVATION_ENTRY_LINKS } from '../../../lib/home/homeAuthority'
import { trackSiteEvent } from '../../../lib/site/siteAnalytics'
import HomeSectionCouplet from './HomeSectionCouplet'
import { HomeSectionIconButton, HomeSectionIconGlyph } from './HomeSectionIconAction'
import H5PullToRefresh from './H5PullToRefresh'
import HomeReadingListSkeleton from './HomeReadingListSkeleton'
import { T } from './LocaleProvider'

const CHANGE_BATCH_MS = 260
const HOME_PREVIEW_COUNT = 6
const HOME_DESKTOP_RECOMMENDED_COUNT = HOME_ARTICLE_HOME_VISIBLE_COUNT

function clearHomeBatchReloadHint() {
  if (typeof document === 'undefined') return
  delete document.documentElement.dataset.homeBatchReload
}

const SECTION_BADGE_CLASS = {
  column: 'home-badge home-badge-column',
  research: 'home-badge home-badge-research',
  resources: 'home-badge home-badge-resource',
}

function FeaturedLink({ item, isPinned, desktopOnly = false, position = 0, surface = 'home_recommendation' }) {
  const content = (
    <>
      <div className={`home-reading-meta ${isPinned ? '' : 'hidden md:flex'}`}>
        {isPinned ? <span className="home-badge home-badge-pinned"><T zh="置顶" en="Pinned" /></span> : null}
        <span className={`hidden md:inline-flex ${SECTION_BADGE_CLASS[item.section] || SECTION_BADGE_CLASS.column}`}>{item.sectionLabel}</span>
        {item.tagLabel ? <span className="home-badge home-badge-muted hidden md:inline-flex">{item.tagLabel}</span> : null}
        {item.date ? <time className="home-item-date hidden md:inline">{item.date}</time> : null}
      </div>
      <p className="h5-feed-title mb-0 line-clamp-2 text-[16px] font-semibold leading-snug text-[var(--site-ink)] transition-colors group-hover:text-[var(--site-accent-strong)] md:text-[20px] md:leading-7">{item.title}</p>
      {item.summary ? <p className="h5-feed-summary mb-0 mt-1 line-clamp-1 text-[13px] leading-5 text-[var(--site-muted)] md:mt-1.5 md:line-clamp-2 md:text-[15px] md:leading-6">{item.summary}</p> : null}
      {item.date ? <time className="h5-feed-meta mt-1 block text-[11px] text-[var(--site-faint)] md:hidden">{item.date}</time> : null}
    </>
  )
  const className = `h5-feed-row home-reading-item group no-underline${desktopOnly ? ' max-lg:hidden' : ''}`
  const analyticsProps = {
    'data-analytics-event': 'entry_click',
    'data-analytics-surface': surface,
    'data-analytics-destination-kind': item.section || 'content',
    'data-analytics-destination-id': item.id,
    'data-analytics-position': position,
  }
  return item.external || item.href?.startsWith('http')
    ? <a href={item.href} target="_blank" rel="noreferrer" className={`no-external-arrow ${className}`} {...analyticsProps}>{content}</a>
    : <Link href={item.href} className={className} {...analyticsProps}>{content}</Link>
}

export default function HomeFeaturedReadingClient({
  catalog: initialCatalog = [],
  initialSettings,
  initialRuntimeCatalogReady = false,
  recommendationPrimed = false,
  initialItems,
}) {
  const [latestPreview, setLatestPreview] = useState(null)
  const [latestReady, setLatestReady] = useState(false)
  const [latestError, setLatestError] = useState(false)
  const [catalog, setCatalog] = useState(initialCatalog)
  const firstBatchLockedRef = useRef(true)
  const firstBatchItemsRef = useRef(
    Array.isArray(initialItems) && initialItems.length ? initialItems : null,
  )
  const recommendationPrimedRef = useRef(recommendationPrimed)
  const [settings, setSettings] = useState(() => mergeHomeRecommendationSettings(
    initialSettings || DEFAULT_HOME_RECOMMENDATION_CLIENT_SETTINGS,
  ))
  const [runtimeCatalogReady, setRuntimeCatalogReady] = useState(initialRuntimeCatalogReady)
  const [automaticBatchNumber, setAutomaticBatchNumber] = useState(0)
  const [batchOffset, setBatchOffset] = useState(0)
  const [changing, setChanging] = useState(false)
  const [scope, setScope] = useState('latest')
  const [recommendationSynced, setRecommendationSynced] = useState(
    recommendationPrimed && Array.isArray(initialItems) && initialItems.length > 0,
  )
  const batchNumber = automaticBatchNumber + batchOffset
  const previousIds = useMemo(
    () => {
      if (batchNumber <= 0) return []
      if (batchOffset === 1 && firstBatchItemsRef.current) {
        return firstBatchItemsRef.current.map((item) => item.id)
      }
      return chooseHomeRecommendationBatch(
        catalog,
        settings,
        batchNumber - 1,
        [],
        { includeHighlights: batchOffset === 1 },
      ).map((item) => item.id)
    },
    [batchNumber, batchOffset, catalog, settings],
  )
  const computedItems = useMemo(
    () => chooseHomeRecommendationBatch(
      catalog,
      settings,
      batchNumber,
      previousIds,
      { includeHighlights: batchOffset === 0 },
    ),
    [batchNumber, batchOffset, catalog, previousIds, settings],
  )
  if (!firstBatchItemsRef.current && Array.isArray(initialItems) && initialItems.length) {
    firstBatchItemsRef.current = initialItems
  } else if (!firstBatchItemsRef.current && computedItems.length) {
    firstBatchItemsRef.current = computedItems
  }
  if (firstBatchLockedRef.current && firstBatchItemsRef.current && !recommendationPrimedRef.current) {
    firstBatchItemsRef.current = reconcilePaintedHomeRecommendationPins(
      firstBatchItemsRef.current,
      catalog,
      settings,
    )
  }
  if (
    firstBatchLockedRef.current
    && firstBatchItemsRef.current
    && runtimeCatalogReady
    && !recommendationPrimedRef.current
  ) {
    firstBatchItemsRef.current = reconcilePaintedHomeRecommendationLatest(
      firstBatchItemsRef.current,
      catalog,
      settings,
      runtimeCatalogReady,
    )
  }
  const items = selectHomeRecommendationItems(
    computedItems,
    firstBatchItemsRef.current,
    firstBatchLockedRef.current,
  )
  const scopeCatalog = useMemo(
    () => listHomeArticleScopeCatalog(catalog, settings, scope),
    [catalog, settings, scope],
  )
  const latestWithPins = useMemo(
    () => orderHomeLatestCatalogWithPins(catalog, settings),
    [catalog, settings],
  )
  const displayedItems = useMemo(() => {
    if (scope === 'recommended') {
      return items.slice(0, HOME_DESKTOP_RECOMMENDED_COUNT)
    }
    if (scope === 'latest') {
      return latestPreview || sliceHomeArticleScopeItems(latestWithPins, HOME_DESKTOP_RECOMMENDED_COUNT)
    }
    return sliceHomeArticleScopeItems(scopeCatalog, HOME_PREVIEW_COUNT)
  }, [items, latestPreview, latestWithPins, scope, scopeCatalog])
  const listPending = scope === 'latest' ? !latestReady : !recommendationSynced
  const analyticsSurface = homeArticleScopeSurface(scope)
  const pinnedIds = useMemo(() => new Set(settings.pinnedIds), [settings.pinnedIds])
  useEffect(() => {
    let alive = true
    fetch('/api/recommendations/home?view=latest-preview', { cache: 'no-store', signal: AbortSignal.timeout(15000) })
      .then((response) => { if (!response.ok) throw new Error('preview failed'); return response.json() })
      .then((data) => {
        if (!alive) return
        if (!Array.isArray(data.catalog)) throw new Error('invalid preview')
        setLatestPreview(data.catalog)
        setLatestReady(true)
        if (data.settings) setSettings(mergeHomeRecommendationSettings(data.settings))
      })
      .catch(() => {})
      .then(() => alive ? fetch('/api/recommendations/home', { cache: 'no-store', signal: AbortSignal.timeout(15000) }) : null)
      .then((response) => response?.ok ? response.json() : null)
      .then((data) => {
        if (!alive) return
        if (!data || !Array.isArray(data.catalog)) {
          setLatestError(true)
          if (!recommendationPrimedRef.current) setRecommendationSynced(true)
          return
        }
        setLatestPreview(null)
        setLatestReady(true)
        const wasUnprimed = !recommendationPrimedRef.current
        if (wasUnprimed) {
          const nextCatalog = Array.isArray(data.catalog)
            ? data.catalog
            : initialCatalog
          const nextSettings = mergeHomeRecommendationSettings(
            data.settings || initialSettings || DEFAULT_HOME_RECOMMENDATION_CLIENT_SETTINGS,
          )
          firstBatchItemsRef.current = chooseHomeLatestInitialBatch(nextCatalog, nextSettings)
          firstBatchLockedRef.current = true
          recommendationPrimedRef.current = true
          setCatalog(nextCatalog)
          setSettings(nextSettings)
          setRuntimeCatalogReady(true)
          setRecommendationSynced(true)
          return
        }
        if (Array.isArray(data.catalog)) {
          setCatalog(data.catalog)
        }
        if (data.settings) {
          const next = mergeHomeRecommendationSettings(data.settings)
          setSettings((current) => {
            if (sameHomeRecommendationSettings(current, next)) return current
            recommendationPrimedRef.current = false
            return next
          })
        }
      })
      .catch(() => {
        if (alive) {
          setLatestError(true)
          if (!recommendationPrimedRef.current) setRecommendationSynced(true)
        }
      })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    let timer
    const scheduleRotate = () => {
      timer = window.setTimeout(() => {
        firstBatchLockedRef.current = false
        setAutomaticBatchNumber(getHomeRecommendationBatchNumber(settings.autoRotateHours))
        scheduleRotate()
      }, getHomeRecommendationRotateDelayMs(settings.autoRotateHours))
    }
    scheduleRotate()
    return () => window.clearTimeout(timer)
  }, [settings.autoRotateHours])

  useLayoutEffect(() => {
    const stored = readHomeRecommendationBatchOffset(window.sessionStorage)
    const navigationType = getHomeRecommendationNavigationType()
    let next = stored
    if (navigationType === 'reload') {
      if (!window[HOME_RECOMMENDATION_RELOAD_GUARD]) {
        window[HOME_RECOMMENDATION_RELOAD_GUARD] = true
        next = nextHomeRecommendationBatchOffset(stored, navigationType)
        writeHomeRecommendationBatchOffset(window.sessionStorage, next)
      } else {
        next = readHomeRecommendationBatchOffset(window.sessionStorage)
      }
    }

    if (next <= 0) {
      clearHomeBatchReloadHint()
      return undefined
    }

    firstBatchLockedRef.current = false
    setBatchOffset(next)
    if (navigationType !== 'reload') {
      clearHomeBatchReloadHint()
      return undefined
    }

    setChanging(true)
    const timer = window.setTimeout(() => {
      setChanging(false)
      clearHomeBatchReloadHint()
    }, CHANGE_BATCH_MS)
    return () => window.clearTimeout(timer)
  }, [])

  const changeBatch = useCallback(() => {
    firstBatchLockedRef.current = false
    setChanging(true)
    setBatchOffset((value) => {
      const next = value + 1
      writeHomeRecommendationBatchOffset(window.sessionStorage, next)
      return next
    })
    return new Promise((resolve) => {
      window.setTimeout(() => {
        setChanging(false)
        resolve()
      }, CHANGE_BATCH_MS)
    })
  }, [])

  const selectScope = useCallback((next) => {
    if (next === scope) return
    setScope(next)
    trackSiteEvent('filter_apply', {
      facet: 'home_scope',
      value: next,
      result_count: next === 'recommended'
        ? items.length
        : listHomeArticleScopeCatalog(catalog, settings, next).length,
    })
  }, [catalog, items.length, scope, settings])

  const observationPreview = useMemo(
    () => sliceHomeArticleScopeItems(listHomeArticleScopeCatalog(catalog, settings, 'observation'), 4),
    [catalog, settings],
  )
  const eligibleCount = catalog.filter((item) => settings.sources[item.section]?.enabled === true).length
  const canRotateRecommended = scope === 'recommended' && eligibleCount > items.length

  useEffect(() => {
    const handlePageKeyDown = (event) => {
      if (
        event.key !== 'Enter'
        || event.repeat
        || event.defaultPrevented
        || event.metaKey
        || event.ctrlKey
        || event.altKey
        || event.shiftKey
        || !canRotateRecommended
        || changing
      ) return

      const target = event.target
      if (target instanceof Element && target.closest('a, button, input, textarea, select, [contenteditable="true"], [role="button"]')) return

      event.preventDefault()
      changeBatch()
    }

    window.addEventListener('keydown', handlePageKeyDown)
    return () => window.removeEventListener('keydown', handlePageKeyDown)
  }, [canRotateRecommended, changeBatch, changing])

  if (!settings.enabled || (!catalog.length && !items.length)) return null

  return (
    <H5PullToRefresh onRefresh={changeBatch} disabled={changing || scope !== 'recommended'}>
    <section id="articles" className="home-featured-reading home-section scroll-mt-24">
      <div className="home-primary-heading hidden md:grid">
        <p className="home-kicker">01 · Articles</p>
        <h2 className="home-section-title"><T zh="文章精选" en="Selected articles" /></h2>
        <div className="home-primary-heading-actions">
          {canRotateRecommended ? (
            <HomeSectionIconButton
              onClick={changeBatch}
              disabled={changing}
              className="group"
              tone="articles"
              aria-label="换一批首页推荐内容"
              title="换一批"
            >
              <HomeSectionIconGlyph
                icon={IconRefresh}
                className={`transition-transform duration-300 ${changing ? 'rotate-180' : 'group-hover:rotate-45'}`}
              />
            </HomeSectionIconButton>
          ) : null}
        </div>
        <div className="home-primary-heading-copy">
          <HomeSectionCouplet section="articles" />
        </div>
      </div>
      <div className="home-article-scopes">
        <h2 className="h5-feed-label md:hidden"><T zh="文章精选" en="Selected articles" /></h2>
        <div className="md:hidden">
          <HomeSectionCouplet section="articles" />
        </div>
        <nav className="home-section-tabs" role="tablist" aria-label="首页文章范围">
          {HOME_ARTICLE_SCOPE_TAB_KEYS.map((key) => {
            const active = scope === key
            const meta = HOME_ARTICLE_SCOPE_META[key]
            return (
              <button
                key={key}
                type="button"
                role="tab"
                id={`home-article-scope-${key}`}
                aria-selected={active}
                aria-controls="home-article-list"
                className={`home-tab-link ${active ? 'is-active' : ''}`}
                onClick={() => selectScope(key)}
              >
                <T zh={meta.label} en={meta.labelEn} />
              </button>
            )
          })}
        </nav>
      </div>
      <div className={`relative${listPending ? ' home-article-list-pending' : ''}`}>
        <div
          id="home-article-list"
          role="tabpanel"
          aria-labelledby={`home-article-scope-${scope}`}
          className={`home-reading-list transition-opacity duration-200 ${changing && scope === 'recommended' ? 'opacity-55' : 'opacity-100'}`}
          aria-live="polite"
          aria-busy={listPending ? 'true' : undefined}
        >
          {listPending ? (
            latestError && scope === 'latest' ? <p role="status">最新文章暂时加载失败，请刷新重试。</p> : <HomeReadingListSkeleton />
          ) : null}
          {(!listPending) ? displayedItems.map((item, index) => (
            <FeaturedLink
              key={item.id}
              item={item}
              isPinned={(scope === 'recommended' || scope === 'latest') && pinnedIds.has(item.id)}
              desktopOnly={scope === 'recommended' && index >= HOME_PREVIEW_COUNT}
              position={index + 1}
              surface={analyticsSurface}
            />
          )) : null}
          {!listPending && !displayedItems.length ? (
            <div className="py-10 text-center text-[14px] text-[#77746a] dark:text-[#98a3b1]">
              {scope === 'resources' ? '暂时没有可展示的资源' : '暂时没有可展示的内容'}
            </div>
          ) : null}
        </div>

      </div>
      {scope === 'recommended' && observationPreview.length ? (
        <div className="mt-8 border-t border-[#ded9cc] pt-6 dark:border-[#2c3540]">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
            <h3 className="mb-0 text-[16px] font-semibold text-[var(--site-ink)]"><T zh="更多观察" en="More notes" /></h3>
            <button type="button" className="text-[12px] text-[var(--site-muted)] underline-offset-4 hover:underline" onClick={() => selectScope('observation')}>
              <T zh="查看这一栏" en="Show this list" />
            </button>
          </div>
          <div className="mb-3 flex flex-wrap gap-2">
            {HOME_OBSERVATION_ENTRY_LINKS.map((link) => (
              <Link key={link.href} href={link.href} className="rounded-full border border-[var(--site-line)] px-2.5 py-1 text-[12px] text-[var(--site-muted)] no-underline hover:text-[var(--site-ink)]">
                <T zh={link.label} en={link.labelEn} />
              </Link>
            ))}
          </div>
          {observationPreview.map((item, index) => (
            <FeaturedLink
              key={item.id}
              item={item}
              position={index + 1}
              surface="home_observation"
            />
          ))}
        </div>
      ) : null}
      {canRotateRecommended ? (
        <div className="h5-batch-more mt-6 hidden flex-col items-center gap-3 border-t border-[#ded9cc] pt-6 dark:border-[#2c3540] md:flex">
          <p className="mb-0 text-[12px] font-medium tracking-[0.08em] text-[#77746a] dark:text-[#98a3b1]">
            <T zh="已经看到这里了，再发现一些内容" en="You made it here. Discover something else" />
          </p>
          <button
            type="button"
            onClick={changeBatch}
            disabled={changing}
            className="group inline-flex h-10 items-center gap-2 rounded-full border border-[#cfc7b6] bg-[#fffaf0] px-5 text-[13px] font-semibold text-[#5f563f] shadow-[0_5px_18px_rgba(56,49,38,0.08)] transition hover:-translate-y-0.5 hover:border-[#9e8c68] hover:text-[#2c2a23] disabled:cursor-wait disabled:opacity-45 dark:border-[#3a4654] dark:bg-[#18212c] dark:text-[#c2ccd8] dark:shadow-[0_5px_18px_rgba(0,0,0,0.2)] dark:hover:border-[#69788a] dark:hover:text-white"
            aria-label="换一批首页推荐内容"
          >
            <IconRefresh size={16} className={`transition-transform duration-300 ${changing ? 'rotate-180' : 'group-hover:rotate-45'}`} aria-hidden="true" />
            <T zh="换一批" en="Show me more" />
          </button>
        </div>
      ) : null}
    </section>
    </H5PullToRefresh>
  )
}
