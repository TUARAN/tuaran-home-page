import { HOME_ARTICLE_SCOPE_META, HOME_ARTICLE_SCOPE_TAB_KEYS } from '../../../lib/home/homeRecommendationEngine'
import HomeReadingListSkeleton from './HomeReadingListSkeleton'

/** 首页推荐 Slot 流式渲染前的占位：保留与真实列表相近的版面高度。 */
export default function HomeFeaturedReadingFallback() {
  return (
    <section
      id="articles"
      className="home-featured-reading home-section scroll-mt-24"
      aria-busy="true"
      aria-label="正在加载文章精选"
    >
      <div className="home-article-scopes">
        <h2 className="h5-feed-label md:hidden">文章精选</h2>
        <nav className="home-section-tabs" aria-hidden="true">
          {HOME_ARTICLE_SCOPE_TAB_KEYS.map((key, index) => (
            <span key={key} className={index === 0 ? 'home-tab-link is-active' : 'home-tab-link'}>
              {HOME_ARTICLE_SCOPE_META[key].label}
            </span>
          ))}
        </nav>
      </div>
      <div className="relative home-article-list-pending">
        <div id="home-article-list" className="home-reading-list">
          <HomeReadingListSkeleton />
        </div>
      </div>
    </section>
  )
}