'use client'

import { useEffect, useState } from 'react'

export default function useDeskData(url) {
  const [result, setResult] = useState(null)
  useEffect(() => {
    const controller = new AbortController()
    setResult(null)
    fetch(url, { cache: 'no-store', signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error()
        return response.json()
      })
      .then(data => setResult({ url, data }))
      .catch(() => {
        if (!controller.signal.aborted) setResult({ url, error: '数据加载失败，请刷新重试。' })
      })
    return () => controller.abort()
  }, [url])
  return result?.url === url ? result : {}
}
