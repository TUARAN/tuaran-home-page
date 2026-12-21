import Image from 'next/image'
import Link from 'next/link'
import { IconBrandGithub, IconDownload } from '@tabler/icons-react'
import LibraryMark from './LibraryMark'

import { getDownloadItemsByDate } from '../../../lib/site/downloadItems'
import { getOpenClawContributionLabel, OPENCLAW_ACHIEVEMENTS, OPENCLAW_ACHIEVEMENT_COUNT } from '../../../lib/site/openClawAchievements'
import { PUBLISHED_WORKS } from '../../../lib/site/publishedWorks'
import HomeSectionCouplet from './HomeSectionCouplet'
import { HomeSectionIconGlyph, HomeSectionIconLink } from './HomeSectionIconAction'
import { T } from './LocaleProvider'

const DOWNLOAD_KIND = {
  extension: { zh: '浏览器扩展', en: 'Browser extension' },
  desktop: { zh: '桌面应用', en: 'Desktop app' },
}

function CardLink({ href, children, className }) {
  if (href.startsWith('http')) {
    return <a href={href} target="_blank" rel="noopener noreferrer" className={`${className} no-external-arrow`}>{children}</a>
  }
  return <Link href={href} className={className}>{children}</Link>
}

const llmBookHref = '/books/llm-underlying-logic'
const homeBooks = [...PUBLISHED_WORKS].sort(
  (a, b) => Number(b.href === llmBookHref) - Number(a.href === llmBookHref),
)

export function HomeBookCards() {
  return (
    <section className="home-work-stack home-book-stack" aria-labelledby="home-books-title">
      <div className="home-work-heading home-heading-with-couplet">
        <div>
          <p className="home-kicker hidden md:block">Books</p>
          <h2 id="home-books-title" className="home-section-title"><T zh="站长著作" en="Published books" /></h2>
        </div>
        <HomeSectionCouplet section="books" />
        <HomeSectionIconLink href="/resources/books" tone="books" aria-label="进入图书馆" title="进入图书馆">
          <LibraryMark size={23} stroke={1.5} aria-hidden="true" />
        </HomeSectionIconLink>
      </div>
      <div className="home-work-card-list">
        {homeBooks.map((book) => (
          <CardLink key={book.title} href={book.href} className="home-work-card home-book-card">
            <span className="home-book-cover">
              <Image
                src={book.image}
                alt={`${book.title}封面`}
                fill
                sizes="(max-width: 640px) 56px, 92px"
                className={book.href === llmBookHref ? 'object-cover' : 'object-contain'}
              />
            </span>
            <span className="home-work-copy">
              <span className="home-work-meta">{book.year} · {book.type}{book.publisher ? ` · ${book.publisher}` : ''} · {book.status}</span>
              <strong>{book.title}</strong>
              <small>{book.description}</small>
            </span>
            <span className="home-work-arrow" aria-hidden="true">↗</span>
          </CardLink>
        ))}
      </div>
    </section>
  )
}

export function HomeOpenClawCards() {
  const featured = OPENCLAW_ACHIEVEMENTS.slice(0, 3)
  return (
    <section className="home-work-stack" aria-labelledby="home-openclaw-title">
      <div className="home-work-heading home-heading-with-couplet">
        <div>
          <p className="home-kicker">OpenClaw · {OPENCLAW_ACHIEVEMENT_COUNT} merged</p>
          <h2 id="home-openclaw-title" className="home-section-title"><T zh="开源贡献" en="Open source" /></h2>
        </div>
        <HomeSectionCouplet section="openSource" />
        <HomeSectionIconLink href="/about#openclaw-contributions" tone="openSource" aria-label="查看全部开源贡献 PR" title="全部 PR">
          <HomeSectionIconGlyph icon={IconBrandGithub} />
        </HomeSectionIconLink>
      </div>
      <div className="home-work-card-list">
        {featured.map((pr, index) => (
          <CardLink key={pr.number} href={pr.url} className={`home-work-card home-pr-card ${index === 0 ? 'is-featured' : ''}`}>
            {index === 0 ? (
              <span className="home-pr-preview">
                <Image src={pr.image} alt={`OpenClaw PR #${pr.number} 合并记录`} fill sizes="(max-width: 1024px) 100vw, 36vw" className="object-cover object-top" />
              </span>
            ) : null}
            <span className="home-work-copy">
              <span className="home-work-meta">{getOpenClawContributionLabel(pr)} · MERGED · PR #{pr.number}</span>
              <strong>{pr.title.split(' · ')[1] || pr.title}</strong>
              <small>{pr.summary}</small>
            </span>
            <span className="home-work-arrow" aria-hidden="true">↗</span>
          </CardLink>
        ))}
      </div>
    </section>
  )
}

export function HomeDownloadCards() {
  const allItems = getDownloadItemsByDate()
  const items = allItems.slice(0, 3)
  return (
    <section className="home-work-stack home-download-stack" aria-labelledby="home-downloads-title">
      <div className="home-work-heading home-heading-with-couplet">
        <div>
          <p className="home-kicker">Downloads · {allItems.length}</p>
          <h2 id="home-downloads-title" className="home-section-title"><T zh="应用下载" en="App downloads" /></h2>
        </div>
        <HomeSectionCouplet section="downloads" />
        <HomeSectionIconLink href="/tools#downloads" tone="downloads" aria-label="查看全部应用下载" title="查看全部">
          <HomeSectionIconGlyph icon={IconDownload} />
        </HomeSectionIconLink>
      </div>
      <div className="home-work-card-list">
        {items.map((item) => {
          const kind = DOWNLOAD_KIND[item.downloadType] || DOWNLOAD_KIND.desktop
          const platforms = Array.isArray(item.platforms) ? item.platforms.slice(0, 3).join(' / ') : ''
          return (
            <CardLink key={item.id} href={item.href} className="home-work-card home-download-card">
              <span className="home-work-copy">
                <span className="home-work-meta">
                  <T zh={kind.zh} en={kind.en} />
                  {platforms ? ` · ${platforms}` : ''}
                </span>
                <strong>{item.title}</strong>
                <small>{item.summary}</small>
              </span>
              <span className="home-work-arrow" aria-hidden="true">↗</span>
            </CardLink>
          )
        })}
      </div>
    </section>
  )
}
