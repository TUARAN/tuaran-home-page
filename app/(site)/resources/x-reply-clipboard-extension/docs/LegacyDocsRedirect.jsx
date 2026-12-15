'use client'

import { useEffect } from 'react'
import { legacyDocsTarget } from '../../../../../lib/interaction/interactionBook.mjs'

export default function LegacyDocsRedirect() {
  useEffect(() => {
    window.location.replace(legacyDocsTarget(window.location.hash))
  }, [])
  return <p>智能体手册已并入《大互动理论》。<a href="https://x.2aran.com/theory#quick-start">阅读实践篇</a></p>
}
