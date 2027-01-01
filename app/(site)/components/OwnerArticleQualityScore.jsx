'use client'

import { useEffect, useState } from 'react'

import { adminSiteUrl } from '../../../lib/admin/publicAdminOrigin'
import { useSessionAccount } from './SessionProvider'

function formatRatedAt(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return ''
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(ms)
}

export default function OwnerArticleQualityScore({ contentKey = '' }) {
  const { loading, isOwner } = useSessionAccount()
  const [score, setScore] = useState(null)
  const [loadedKey, setLoadedKey] = useState('')

  useEffect(() => {
    const key = String(contentKey || '').trim()
    if (loading || !isOwner || !key) {
      setScore(null)
      setLoadedKey('')
      return undefined
    }
    let cancelled = false
    ;(async () => {
      try {
        const endpoint = adminSiteUrl(
          `/api/admin/article-quality-scores?contentKey=${encodeURIComponent(key)}`,
          window.location.hostname,
        )
        const response = await fetch(endpoint, { credentials: 'include', cache: 'no-store' })
        const data = await response.json().catch(() => null)
        if (cancelled) return
        if (!response.ok || !data?.score) {
          setScore(null)
          setLoadedKey(key)
          return
        }
        setScore(data.score)
        setLoadedKey(key)
      } catch {
        if (!cancelled) {
          setScore(null)
          setLoadedKey(key)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [contentKey, isOwner, loading])

  const key = String(contentKey || '').trim()
  if (loading || !isOwner || !key || loadedKey !== key || !score) return null

  return (
    <section className="article-owner-quality-score" aria-label="文章质量评分">
      <div className="article-owner-quality-score-head">
        <p className="article-owner-quality-score-total">
          <span className="article-owner-meta-label">总分</span>
          <span className="article-owner-quality-score-total-value">
            {score.totalScore}
            <span className="article-owner-quality-score-scale"> / {score.scale}</span>
          </span>
        </p>
        <p className="article-owner-quality-score-meta">
          标准 {score.rubricVersion}
          {score.rubricUpdatedAt ? ` · 更新 ${score.rubricUpdatedAt}` : ''}
        </p>
      </div>
      <dl className="article-owner-quality-score-grid">
        {score.dimensions.map((item) => (
          <div key={item.id} className="article-owner-quality-score-row" title={item.hint}>
            <dt className="article-owner-quality-score-dim">
              <span>{item.label}</span>
              <span className="article-owner-quality-score-points">{item.score}</span>
            </dt>
            <dd className="article-owner-quality-score-reason">{item.reason}</dd>
          </div>
        ))}
      </dl>
      <p className="article-owner-quality-score-foot">
        评分：{score.rater.label}
        {score.rater.model ? ` · ${score.rater.model}` : ''}
        {score.ratedAt ? ` · ${formatRatedAt(score.ratedAt)}` : ''}
      </p>
    </section>
  )
}