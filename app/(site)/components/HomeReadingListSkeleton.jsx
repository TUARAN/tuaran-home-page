const HOME_PREVIEW_COUNT = 6
const HOME_DESKTOP_RECOMMENDED_COUNT = 10

export default function HomeReadingListSkeleton({
  previewCount = HOME_PREVIEW_COUNT,
  totalCount = HOME_DESKTOP_RECOMMENDED_COUNT,
}) {
  return (
    <div
      className="home-reading-skeleton home-reading-list loading-skeleton-scope divide-y"
      aria-hidden="true"
    >
      {Array.from({ length: totalCount }, (_, index) => (
        <article
          key={index}
          className={`home-reading-skeleton-item h5-feed-row${index >= previewCount ? ' max-lg:hidden' : ''}`}
          style={{ '--skeleton-index': index }}
        >
          <div className="home-reading-skeleton-meta hidden md:flex">
            <span className="home-skeleton-block w-12 loading-skeleton loading-skeleton-item" />
            <span className="home-skeleton-block w-20 loading-skeleton loading-skeleton-item" />
            <span className="home-skeleton-block w-16 loading-skeleton loading-skeleton-item" />
          </div>
          <span className="home-skeleton-block home-skeleton-title loading-skeleton loading-skeleton-item" />
          <span className="home-skeleton-block home-skeleton-summary loading-skeleton loading-skeleton-item" />
          <span className="home-skeleton-block mt-1 h-3 w-20 md:hidden loading-skeleton loading-skeleton-item" />
        </article>
      ))}
    </div>
  )
}