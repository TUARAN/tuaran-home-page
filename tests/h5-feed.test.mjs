import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { getPullRefreshDistance, shouldTriggerPullRefresh } from '../lib/site/h5PullRefresh.js'

test('pull-to-refresh only counts downward overscroll at the top', () => {
  assert.equal(getPullRefreshDistance(40, 120, 0), 80)
  assert.equal(getPullRefreshDistance(40, 120, 12), 0)
  assert.equal(getPullRefreshDistance(80, 40, 0), 0)
  assert.equal(shouldTriggerPullRefresh(55), false)
  assert.equal(shouldTriggerPullRefresh(56), true)
})

test('H5 feed hides search and batch buttons in favor of pull-to-refresh', async () => {
  const [readingSource, pageSource, headerSource, articlesSource, directorySource, listSource, communitySource, accountSource] = await Promise.all([
    readFile(new URL('../app/(site)/components/HomeFeaturedReadingClient.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/(site)/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/(site)/components/SiteHeader.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/(site)/articles/ArticlesIndexClient.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/(site)/components/ShowcaseDirectory.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/(site)/articles/ArticleListItem.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/(site)/community/DiscussionHubClient.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/(site)/account/AccountClient.jsx', import.meta.url), 'utf8'),
  ])
  assert.match(readingSource, /H5PullToRefresh/)
  assert.match(readingSource, /home-primary-heading hidden md:grid/)
  assert.match(readingSource, /h5-batch-more[\s\S]*hidden[\s\S]*md:flex/)
  assert.match(readingSource, /home-reading-meta \$\{isPinned \? '' : 'hidden md:flex'\}/)
  assert.doesNotMatch(pageSource, /HomeQuickNav|首页快捷入口/)
  assert.match(headerSource, /HEADER_RECOMMENDATIONS/)
  assert.match(headerSource, /href: '\/books\/llm-underlying-logic'/)
  assert.match(headerSource, /href: 'https:\/\/x\.2aran\.com\/theory', label: '大互动理论'/)
  assert.doesNotMatch(headerSource, /大互动理论绿皮书/)
  const drawerStart = headerSource.indexOf('site-mobile-drawer-stack')
  const drawerEnd = headerSource.indexOf('</div>\n      </div>\n    </>', drawerStart)
  const drawer = headerSource.slice(drawerStart, drawerEnd)
  assert.match(drawer, /site-mobile-drawer-search-field[\s\S]*<SiteSearch mobile/)
  assert.ok(drawer.indexOf('<MobileAccountPanel') < drawer.indexOf('HEADER_RECOMMENDATIONS.map'))
  assert.ok(drawer.indexOf('<MobileDrawerDisplaySettings') < drawer.indexOf('HEADER_RECOMMENDATIONS.map'))
  assert.ok(drawer.indexOf('<MobileDrawerRssRow') < drawer.indexOf('HEADER_RECOMMENDATIONS.map'))
  assert.ok(drawer.indexOf('HEADER_RECOMMENDATIONS.map') < drawer.indexOf("pick(locale, '频道', 'Channels')"))
  const authorityIdx = drawer.indexOf('<AuthorityDrawerLinks')
  assert.ok(authorityIdx > drawer.indexOf('<MobileDrawerRssRow'))
  assert.doesNotMatch(drawer.slice(authorityIdx), /<MobileDrawerRssRow/)
  assert.doesNotMatch(readingSource, /加载更多|Load more/)
  assert.match(articlesSource, /h5-article-chips/)
  assert.match(articlesSource, /hidden space-y-2.5[\s\S]*搜索标题、主题或对象/)
  assert.match(listSource, /h5-feed-row/)
  assert.match(listSource, /grid-cols-\[minmax\(0,1fr\)_72px\]/)
  assert.match(directorySource, /sm:grid-cols-2 lg:grid-cols-3/)
  assert.match(directorySource, /flex-col gap-3 lg:flex-row/)
  assert.match(directorySource, /searchPlaceholder/)
  assert.match(directorySource, /clearFilters/)
  assert.match(readingSource, /h5-feed-row home-reading-item/)
  assert.match(communitySource, /community-page/)
  assert.match(communitySource, /community-feed-filters/)
  assert.match(communitySource, /community-stats/)
  assert.match(accountSource, /h5-account-page/)
  assert.match(accountSource, /styles\.statCard/)
})

test('unlocked resources and claim history live in their own profile tab', async () => {
  const [accountSource, panelSource, ranbiSource] = await Promise.all([
    readFile(new URL('../app/(site)/account/AccountClient.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/(site)/account/AccountUnlocksPanel.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/(site)/ranbi/page.jsx', import.meta.url), 'utf8'),
  ])
  assert.match(accountSource, /id: 'unlocks', label: '我已解锁'/)
  assert.match(accountSource, /activeTab === 'unlocks'[\s\S]*?<AccountUnlocksPanel loaded=\{pointsLoaded\} data=\{pointsInfo\}/)
  assert.match(accountSource, /onClick=\{\(\) => setActiveTab\('unlocks'\)\}/)
  assert.doesNotMatch(accountSource, /unlocks\.slice|unlocks\.map/)
  assert.match(panelSource, /unlocks\.map/)
  assert.match(panelSource, /我的领取记录[\s\S]*resourceEvents\.map/)
  assert.doesNotMatch(panelSource, /fetch\(/)
  assert.doesNotMatch(ranbiSource, /UnlocksPanel|我已解锁|我的领取记录<\/h/)
  assert.match(ranbiSource, /<RanbiBalance/)
})
