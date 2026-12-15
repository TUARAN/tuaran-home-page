'use client'

import Image from 'next/image'

import { pick } from '../../../lib/site/i18n'
import { T, useLocale } from './LocaleProvider'

const MATRIXLINK_URL = 'https://matrixlink.tech/'

const SLOGAN_GROUPS = [
  ['矩', '阵', '联', '合'],
  ['科', '创', '技', '联'],
]

function SloganMark() {
  return (
    <span className="home-matrixlink-slogan">
      {SLOGAN_GROUPS.map((group) => (
        <span key={group.join('')} className="home-matrixlink-slogan-group">
          {group.map((char, index) => (
            <span key={`${group[0]}-${char}`} className={index % 2 === 0 ? 'is-accent' : 'is-paper'}>
              {char}
            </span>
          ))}
        </span>
      ))}
    </span>
  )
}

export default function HomeMatrixLink({ inMasonry = false }) {
  const { locale } = useLocale()
  const imageAlt = pick(
    locale,
    '矩联科技版图：ToB 博主联盟、ToC 个人网站与前端周刊、ToX 社交网络、ToG 开源、ToP 出版、ToS 数字员工',
    'MatrixLink map: ToB creator alliance, ToC personal site and weekly, ToX social network, ToG open source, ToP publishing, ToS enterprise AI',
  )

  return (
    <section className="home-matrixlink" style={inMasonry ? { width: '100%', margin: 0 } : undefined} aria-label={pick(locale, '矩联科技', 'MatrixLink')}>
      <div className="home-matrixlink-intro">
        <h2 className="home-matrixlink-title"><T zh="矩联科技 · 业务与项目" en="MatrixLink · Businesses & projects" /></h2>
        <p className="home-matrixlink-description"><T zh="围绕内容、技术与 AI，连接博主合作、开源项目、出版资源和企业服务。" en="Connecting creator partnerships, open-source projects, publishing and enterprise services through content, technology and AI." /></p>
      </div>
      <a
        href={MATRIXLINK_URL}
        target="_blank"
        rel="noreferrer"
        className="home-matrixlink-link no-external-arrow"
        data-analytics-event="entry_click"
        data-analytics-surface="home_matrixlink"
        data-analytics-destination-kind="external"
        data-analytics-destination-id="matrixlink"
      >
        <div className="home-matrixlink-head">
          <p className="home-matrixlink-kicker">
            <T zh="矩联科技" en="MatrixLink" />
          </p>
          <p className="home-matrixlink-slogan">
            <T zh={<SloganMark />} en="Matrix united, innovation linked" />
          </p>
        </div>
        <Image
          src="/images/home/matrixlink-ecosystem.jpg"
          alt={imageAlt}
          width={1024}
          height={480}
          unoptimized
          className="home-matrixlink-image"
        />
        <span className="home-matrixlink-cta"><T zh="了解业务与合作" en="Explore businesses & partnerships" /> <span aria-hidden="true">↗</span></span>
      </a>
    </section>
  )
}
