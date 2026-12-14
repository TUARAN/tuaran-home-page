import { Suspense } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
  IconBrandBaidu,
  IconBrandJuejin,
  IconBrandTopbuzz,
  IconBrandWeibo,
  IconBrandX,
  IconBrandZhihu,
  IconArchive,
  IconBuildingSkyscraper,
  IconBulb,
  IconCalendarEvent,
  IconCloud,
  IconCode,
  IconCodeCircle,
  IconCoin,
  IconEye,
  IconFeather,
  IconFileText,
  IconHeartHandshake,
  IconMessages,
  IconNews,
  IconPointer,
  IconRobot,
  IconSchool,
  IconShare3,
  IconTools,
  IconUserCircle,
  IconUsers,
  IconBraces,
} from '@tabler/icons-react'

import DaysSince from './components/DaysSince'
import LibraryMark from './components/LibraryMark'
import HomeSpacexEgg from './components/HomeSpacexEgg'
import { HomeBookCards, HomeDownloadCards, HomeOpenClawCards } from './components/HomeWorkCards'
import { T } from './components/LocaleProvider'
import SiteFooter, { OnlinePresenceStatus } from './components/SiteFooter'
import { ContactDialogButton } from './components/ContactCards'
import { WECHAT_CONTACT } from '../../lib/site/contactChannels'
import { SitePresenceProvider } from './components/SitePresenceProvider'
import HomeDiscoveryPanel from './components/HomeDiscoveryPanel'
import HomePrimaryColumnsClient, { HomeInspirations } from './components/HomePrimaryColumnsClient'
import HomeMasonry from './components/HomeMasonry'
import HomeFilm from './components/HomeFilm'
import styles from './components/HomeFilm.module.css'
import { AVATAR_PATH } from '../../lib/auth/avatar'
import HomeFeaturedReadingFallback from './components/HomeFeaturedReadingFallback'
import HomeFeaturedReadingSlot from './components/HomeFeaturedReadingSlot'
import { getLatestFeedItems } from './feed/data'
import { SECONDARY_SITES } from '../../lib/site/secondarySites'
import HomeCodexResetCard from './components/HomeCodexResetCard'
import HomeGrokStatusCard from './components/HomeGrokStatusCard'
import HomeOpinionSignals from './components/HomeOpinionSignals'
import HomeRuanYifengFeed from './components/HomeRuanYifengFeed'
import FestivalBanner from './components/FestivalBanner'
import HomeAllianceBanner from './components/HomeAllianceBanner'
import HomeDiarySeries from './components/HomeDiarySeries'
import HomeYearSummaryCard from './components/HomeYearSummaryCard'
import HomeGithubTrending from './components/HomeGithubTrending'
import HomeFrontendWeekly from './components/HomeFrontendWeekly'
import { getFrontendWeeklyData } from '../../lib/page-data/frontendWeekly'
import { selectHomeFrontendWeeklyPreview } from '../../lib/home/homeFrontendWeekly.mjs'
import HomeBranchEvolution from './components/HomeBranchEvolution'
import HomeSectionCouplet from './components/HomeSectionCouplet'
import { HomeSectionIconGlyph, HomeSectionIconLink } from './components/HomeSectionIconAction'
import archivedDiary from '../../public/data/article-archive/diary-self-reflection.json'
import { previewFromDiary } from '../../lib/diary/diarySeries.mjs'

const syncblogSite = SECONDARY_SITES.find((site) => site.id === 'syncblog')

export const revalidate = 60

// 首页 canonical 单独声明：根 layout 不设 canonical，避免被未声明的子页继承。
export const metadata = {
  alternates: { canonical: '/' },
}

const HOME_EXPLORE_GROUPS = [
  {
    id: 'read',
    label: '内容与研究',
    labelEn: 'Read & research',
    tone: 'knowledge',
    items: [
      { id: 'learn-ai', href: '/articles?subject=ai_dev', title: 'AI 与开发', titleEn: 'AI & development', desc: '模型、Agent 与开发工具', descEn: 'Models, agents and developer tools', icon: IconRobot },
      { id: 'practice', href: '/articles?group=practice', title: '工程实践', titleEn: 'Engineering practice', desc: '案例、实作与指南', descEn: 'Cases, build logs and guides', icon: IconTools },
      { id: 'subscribe', href: '/frontend-weekly', title: '前端周看', titleEn: 'Frontend Weekly', desc: '前端与 AI 工程情报', descEn: 'Frontend and AI engineering briefings', icon: IconNews },
      { id: 'books', href: '/resources/books', title: '图书馆', titleEn: 'Library', desc: '已出版图书与站内可读资源', descEn: 'Published and online books', icon: LibraryMark },
    ],
  },
  {
    id: 'observe',
    label: '更多观察',
    labelEn: 'More notes',
    tone: 'knowledge',
    items: [
      { id: 'agents', href: '/topics/ai-agents', title: 'AI 智能体', titleEn: 'AI agents', desc: '智能体实践与 OpenClaw', descEn: 'Agent practice and OpenClaw', icon: IconRobot },
      { id: 'cloud', href: '/topics/frontend-cloud', title: '前端与云', titleEn: 'Frontend and cloud', desc: 'Next.js、Cloudflare 与站点工程', descEn: 'Next.js, Cloudflare and site engineering', icon: IconCloud },
      { id: 'companies', href: '/articles?subject=company_research', title: '公司调研', titleEn: 'Company research', desc: '公司画像与商业分析', descEn: 'Companies and business analysis', icon: IconBuildingSkyscraper },
      { id: 'markets', href: '/web3', title: '市场与 Web3', titleEn: 'Markets and Web3', desc: 'A 股、加密与链上内容', descEn: 'A-share, crypto and onchain notes', icon: IconCoin },
    ],
  },
  {
    id: 'make',
    label: '作品与资源',
    labelEn: 'Works & resources',
    tone: 'works',
    items: [
      { id: 'codex-reset', href: '/codex-reset', title: 'Codex 重置', titleEn: 'Codex reset', desc: '额度重置与发卡日历', descEn: 'Quota reset and credit calendar', icon: IconCalendarEvent },
      { id: 'skill-center', href: '/skill-center', title: '智能应用中心', titleEn: 'App center', desc: 'Skill、MCP、Prompt 与 WorkBuddy', descEn: 'Skills, MCP, prompts and WorkBuddy', icon: IconBraces },
      { id: 'aran-distributor', href: '/tools/aran-distributor', title: '东尼分发 Skill', titleEn: 'Tony Distributor', desc: syncblogSite.desc, descEn: syncblogSite.descEn, icon: IconShare3 },
      { id: 'interactive', href: '/rich-pages', title: '互动专题', titleEn: 'Interactives', desc: '可筛选、可操作的内容', descEn: 'Filterable, interactive stories', icon: IconPointer },
      { id: 'works', href: '/works', title: '原创项目', titleEn: 'Original projects', desc: '产品、工具与实验作品', descEn: 'Products, tools and experiments', icon: IconBulb },
      { id: 'resources', href: '/resources', title: '资源', titleEn: 'Resources', desc: '档案、下载与收藏', descEn: 'Archives, downloads and bookmarks', icon: IconArchive },
      { id: 'workbuddy', href: 'https://workbuddy.2aran.com/', title: 'WorkBuddy 学习手册', titleEn: 'WorkBuddy guides', desc: '手册、案例与课程', descEn: 'Guides, cases and courses', icon: IconSchool, external: true, analyticsId: 'workbuddy' },
    ],
  },
  {
    id: 'connect',
    label: '关于与连接',
    labelEn: 'About & connect',
    tone: 'collaborate',
    items: [
      { id: 'about', href: '/about', title: '了解作者', titleEn: 'About the author', desc: '经历与长期方向', descEn: 'Background and long-term direction', icon: IconUserCircle },
      { id: 'community', href: '/circles', title: '交友进社群', titleEn: 'Join the community', desc: '认识同行、交流实践', descEn: 'Meet peers and share practice', icon: IconMessages },
      { id: 'blogger-alliance', href: 'https://blogger-alliance.cn/', title: '合作推广', titleEn: 'Collaboration', desc: '博主联盟与项目合作', descEn: 'Blogger Alliance and partnerships', icon: IconHeartHandshake, external: true, analyticsId: 'blogger-alliance' },
    ],
  },
  {
    id: 'more',
    label: '其他站点',
    labelEn: 'More sites',
    tone: 'external',
    items: [
      { id: 'poetry', href: 'https://poemcn.2aran.com/', title: '阿燃学诗', titleEn: 'Aran Learns Poetry', desc: '古典诗词作品', descEn: 'Classical Chinese poetry', icon: IconFeather, external: true },
      { id: 'codex-credit', href: 'https://gptplus.2aran.com', title: '低价 Codex 直充', titleEn: 'Codex credits', desc: '独立服务入口', descEn: 'Independent service', icon: IconCoin, external: true },
    ],
  },
]

const SOCIAL_MEDIA_LINKS = [
  {
    href: 'https://juejin.cn/user/1521379823340792',
    label: '掘金',
    labelEn: 'Juejin',
    followers: '1.2w',
    followersCount: 12003,
    reads: '251w',
    icon: IconBrandJuejin,
    accounts: [{ label: '掘金安东尼', href: 'https://juejin.cn/user/1521379823340792' }],
  },
  {
    href: 'https://www.xiaohongshu.com/user/profile/68b313f9000000001901d07e',
    label: '小红书',
    labelEn: 'RedNote',
    followers: '1.2w',
    followersCount: 12000,
    reads: '200w+',
    icon: IconFileText,
    accounts: [{ label: '掘金安东尼', href: 'https://www.xiaohongshu.com/user/profile/68b313f9000000001901d07e' }],
  },
  {
    href: 'https://x.com/tarsixseveneig1',
    label: 'X 平台',
    labelEn: 'X',
    followers: '1.3w',
    followersCount: 12640,
    reads: '200w',
    icon: IconBrandX,
    accounts: [
      { label: '矿工阿三', href: 'https://x.com/tarsixseveneig1' },
      { label: '矿长阿富', href: 'https://x.com/TuaranX' },
    ],
  },
  {
    href: 'https://blog.csdn.net/aifs2025',
    label: 'CSDN',
    labelEn: 'CSDN',
    followers: '6.3k',
    followersCount: 6278,
    reads: '55.6w',
    icon: IconCode,
    accounts: [
      { label: '掘金安东尼', href: 'https://blog.csdn.net/Anthony1453' },
      { label: '安东尼与AI', href: 'https://blog.csdn.net/aifs2025' },
    ],
  },
  {
    href: 'https://weibo.com/',
    label: '微博',
    labelEn: 'Weibo',
    followers: '3k',
    followersCount: 3014,
    reads: '<2w',
    icon: IconBrandWeibo,
  },
  {
    href: 'https://www.toutiao.com/',
    label: '今日头条',
    labelEn: 'Toutiao',
    followers: '<1k',
    followersCount: 709,
    reads: '12.9w',
    icon: IconBrandTopbuzz,
  },
  {
    href: 'https://www.zhihu.com/',
    label: '知乎',
    labelEn: 'Zhihu',
    followers: '<1k',
    followersCount: 345,
    reads: '38w',
    icon: IconBrandZhihu,
  },
  {
    href: 'https://www.oschina.net/',
    label: '开源中国',
    labelEn: 'OSChina',
    followers: '<1k',
    followersCount: 100,
    reads: '<2w',
    icon: IconCodeCircle,
  },
  {
    href: 'https://www.infoq.cn/',
    label: 'InfoQ',
    labelEn: 'InfoQ',
    followers: '<1k',
    followersCount: 100,
    reads: '<2w',
    icon: IconFileText,
  },
  {
    href: 'https://baijiahao.baidu.com/',
    label: '百家号',
    labelEn: 'Baijiahao',
    followers: '<1k',
    followersCount: 100,
    reads: '<2w',
    icon: IconBrandBaidu,
  },
  {
    href: 'https://cloud.tencent.com/developer',
    label: '腾讯云',
    labelEn: 'Tencent Cloud',
    followers: '<1k',
    followersCount: 100,
    reads: '<2w',
    icon: IconCloud,
  },
  {
    href: 'https://developer.aliyun.com/',
    label: '阿里云',
    labelEn: 'Alibaba Cloud',
    followers: '<1k',
    followersCount: 100,
    reads: '<2w',
    icon: IconCloud,
  },
  {
    href: 'https://developer.huaweicloud.com/',
    label: '华为云',
    labelEn: 'Huawei Cloud',
    followers: '<1k',
    followersCount: 100,
    reads: '<2w',
    icon: IconCloud,
  },
  {
    href: 'https://segmentfault.com/',
    label: '思否',
    labelEn: 'SegmentFault',
    followers: '<1k',
    followersCount: 100,
    reads: '<2w',
    icon: IconCode,
  },
  {
    href: 'https://blog.51cto.com/u_15298598',
    label: '51CTO',
    labelEn: '51CTO',
    followers: '<1k',
    followersCount: 21,
    reads: '17.1w',
    icon: IconCode,
  },
]

const PRIMARY_PLATFORM_LINKS = SOCIAL_MEDIA_LINKS.slice(0, 4)

const SOCIAL_MEDIA_TOTALS = {
  followers: '4.3w+',
  reads: '700w+',
}

function SocialPlatformRow({ item }) {
  const Icon = item.icon
  const accounts = item.accounts?.length ? item.accounts : [{ label: item.label, href: item.href }]
  const singleAccount = accounts.length === 1
  const showFollowers = !item.followers.startsWith('<')
  const showReads = !item.reads.startsWith('<')
  const ariaLabel = [item.label, ...accounts.map((account) => account.label)].join(' · ')

  const row = (
    <>
      <span className="home-platform-icon" aria-hidden="true">
        <Icon size={20} stroke={1.7} />
      </span>
      <span className="home-platform-body">
        <span className="home-platform-head">
          <span className="home-platform-name"><T zh={item.label} en={item.labelEn} /></span>
          {showFollowers || showReads ? (
            <span className="home-platform-metrics" aria-hidden="true">
              {showFollowers ? <span><IconUsers size={11} stroke={1.8} />{item.followers}</span> : null}
              {showReads ? <span><IconEye size={11} stroke={1.8} />{item.reads}</span> : null}
            </span>
          ) : null}
        </span>
        <span className="home-platform-accounts">
          {accounts.map((account) => (
            singleAccount ? (
              <span key={account.href} className="home-platform-account">{account.label}</span>
            ) : (
              <a
                key={account.href}
                href={account.href}
                target="_blank"
                rel="noreferrer"
                className="home-platform-account no-external-arrow"
              >
                {account.label}
              </a>
            )
          ))}
        </span>
      </span>
    </>
  )

  if (singleAccount) {
    return (
      <a
        href={accounts[0].href}
        target="_blank"
        rel="noreferrer"
        className="home-platform-row no-external-arrow"
        aria-label={ariaLabel}
      >
        {row}
      </a>
    )
  }

  return (
    <div className="home-platform-row is-multi" role="group" aria-label={ariaLabel}>
      {row}
    </div>
  )
}

function HomeOpinionPanel() {
  return (
    <section className="home-section home-opinion-panel min-w-0 self-start">
      <HomeOpinionSignals />
    </section>
  )
}

function BuilderPanel() {
  return (
    <section className="home-section home-builder-panel">
      <div className="home-builder-group">
        <div className="home-builder-heading home-heading-with-couplet mb-2 flex items-end justify-between gap-3 border-b pb-3">
          <p className="home-builder-subtitle mb-0">
            <T zh={`主要平台 · ${SOCIAL_MEDIA_TOTALS.followers} 关注`} en={`Main channels · ${SOCIAL_MEDIA_TOTALS.followers} followers`} />
          </p>
          <HomeSectionCouplet section="platforms" />
          <HomeSectionIconLink href="/about/resume" tone="platforms" aria-label="查看求职简历" title="履历">
            <HomeSectionIconGlyph icon={IconFileText} />
          </HomeSectionIconLink>
        </div>
        <div className="home-platform-list">
          {PRIMARY_PLATFORM_LINKS.map((item) => (
            <SocialPlatformRow key={item.label} item={item} />
          ))}
        </div>
      </div>
    </section>
  )
}

function ProfileCard() {
  return (
    <section id="personal" className="home-profile scroll-mt-24" aria-label="Profile">
      <div className="home-profile-inner">
        <div className="home-profile-spacex-bg" aria-hidden="true">
          <Image
            src="/images/brand/spacex-logo.webp"
            alt=""
            width={3840}
            height={480}
            unoptimized
            className="home-profile-spacex-mark"
          />
        </div>
        <div className="home-profile-heading home-heading-with-couplet">
          <div>
            <p className="home-kicker">03 · About</p>
            <h2 className="home-section-title"><T zh="站长" en="Site owner" /></h2>
          </div>
          <HomeSectionCouplet section="profile" />
          <HomeSectionIconLink href="/about" tone="profile" aria-label="查看站长详情" title="更多">
            <HomeSectionIconGlyph icon={IconUserCircle} />
          </HomeSectionIconLink>
        </div>
        <div className="home-profile-top">
          <Link
            href="/about"
            className="home-profile-person"
            data-analytics-event="entry_click"
            data-analytics-surface="home_profile"
            data-analytics-destination-kind="page"
            data-analytics-destination-id="/about"
          >
            <div className="home-avatar-wrap">
              <Image
                src={AVATAR_PATH}
                alt="TUARAN"
                width={160}
                height={200}
                priority
                unoptimized
                sizes="112px"
                className="h-auto w-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="home-profile-name"><T zh="涂阿燃" en="TUARAN" /></p>
              <p className="home-profile-role">
                <T
                  zh={<span className="home-profile-role-zh">输入决定输出，输出暴露输入</span>}
                  en="Input shapes output; output reveals input"
                />
              </p>
            </div>
          </Link>
          <HomeSpacexEgg />
        </div>
        <div className="home-profile-days">
          <DaysSince compact />
        </div>
      </div>
    </section>
  )
}

function PolishedHomePage({ featuredReading, inspirations, diaryPreview, frontendWeeklyPreview }) {
  return (
    <main className="home-polished-root home-page">
      <script
        dangerouslySetInnerHTML={{
          __html: `(function(){try{var t='';var e=performance.getEntriesByType&&performance.getEntriesByType('navigation');if(e&&e[0])t=e[0].type;else if(performance.navigation&&performance.navigation.type===1)t='reload';if(t==='reload')document.documentElement.setAttribute('data-home-batch-reload','1');}catch(err){}})();`,
        }}
      />
      <div className="home-backdrop" aria-hidden="true" />
      <header className={styles.masthead}>
        <h1 className="font-serif">
          <span className="sr-only"><T zh="涂阿燃的网络日志 · " en="TUARAN’s Weblog · " /></span>
          <T zh="探索 AI、前端工程与独立开发" en="AI, frontend engineering and independent projects" />
        </h1>
        <div className={styles.branch} aria-hidden="true">
          <svg viewBox="0 0 400 64" fill="none" stroke="currentColor">
            <path d="M0 32H370M42 32c24 0 24-18 48-18h86c24 0 24 18 48 18" />
            <path d="M144 32c24 0 24 18 48 18h70c24 0 24-18 48-18" />
            <g fill="var(--site-panel-strong)" strokeWidth="1.5">
              <circle cx="42" cy="32" r="3" /><circle cx="115" cy="14" r="3" />
              <circle cx="144" cy="32" r="3" /><circle cx="224" cy="32" r="3" />
              <circle cx="262" cy="50" r="3" /><circle cx="310" cy="32" r="3" />
            </g>
            <path className={styles.trace} pathLength="1" strokeWidth="2"
              d="M0 32h42c24 0 24-18 48-18h86c24 0 24 18 48 18h146" />
            <circle cx="370" cy="32" r="19" strokeDasharray="1 4" />
            <ellipse cx="370" cy="32" rx="29" ry="8" transform="rotate(-32 370 32)" />
            <circle cx="370" cy="32" r="7" fill="var(--orbit-accent)" stroke="none" />
          </svg>
        </div>
      </header>
      <HomeAllianceBanner />
      <FestivalBanner />
      <HomeMasonry>
        <div className="home-masonry-item">
          {/* 让短片跟着精选列表排版，避免多栏瀑布流将它提前填入首屏。 */}
          <div className="flex min-w-0 flex-col gap-4">
            <HomePrimaryColumnsClient featuredReading={featuredReading} />
            <HomeFilm />
          </div>
        </div>
        <div className="home-masonry-item lg:hidden">
          <HomeCodexResetCard />
        </div>
        <div className="home-masonry-item lg:hidden">
          <HomeGrokStatusCard />
        </div>
        <div className="home-masonry-item"><HomeBookCards /></div>
        <div className="home-masonry-item">
          <HomeOpinionPanel />
        </div>
        <div className="home-masonry-item">
          <HomeRuanYifengFeed />
        </div>
        <div className="home-masonry-item">
          <HomeInspirations items={inspirations} />
        </div>
        <div className="home-masonry-item"><HomeOpenClawCards /></div>
        <div className="home-masonry-item">
          <HomeDownloadCards />
        </div>
        <div className="home-masonry-item">
          <HomeDiarySeries preview={diaryPreview} />
        </div>
        <div className="home-masonry-item">
          <HomeYearSummaryCard />
        </div>
        <div className="home-masonry-item">
          <HomeBranchEvolution />
        </div>
        <HomeFrontendWeekly initial={frontendWeeklyPreview} />
        <HomeGithubTrending />

        <aside className="home-masonry-item home-side-stack hidden lg:block">
          <ProfileCard />
        </aside>

        <aside className="home-masonry-item home-side-stack hidden lg:block">
          <HomeCodexResetCard />
        </aside>

        <aside className="home-masonry-item home-side-stack hidden lg:block">
          <HomeGrokStatusCard />
        </aside>

        <aside className="home-masonry-item home-side-stack hidden lg:block">
          <BuilderPanel />
        </aside>

        <aside className="home-masonry-item home-side-stack hidden lg:block">
          <HomeDiscoveryPanel groups={HOME_EXPLORE_GROUPS} />
        </aside>

        <aside className="home-masonry-item home-side-stack hidden lg:block">
          <section className="home-contact-panel">
            <div>
              <p className="home-kicker">Contact</p>
              <h2><T zh="保持联系" en="Keep in touch" /></h2>
              <p>
                <T
                  zh={<>项目合作、产品交流，加微信 <span className="font-mono">{WECHAT_CONTACT.value}</span>。</>}
                  en={<>For collaboration and product talk, add <span className="font-mono">{WECHAT_CONTACT.value}</span> on WeChat.</>}
                />
              </p>
              <HomeSectionCouplet section="contact" />
              <ContactDialogButton className="mt-3 inline-flex min-h-10 items-center rounded-full border border-[var(--site-line)] bg-white/80 px-3 text-[12px] font-semibold text-[var(--site-ink)] dark:border-[#303947] dark:bg-[#151c25] dark:text-gray-100">
                <T zh="全部渠道" en="All channels" />
              </ContactDialogButton>
            </div>
          </section>
        </aside>
      </HomeMasonry>

      <div className="home-footer flex justify-center pb-20 text-xs md:hidden">
        <OnlinePresenceStatus />
      </div>
      <SiteFooter className="home-footer hidden md:block" />
    </main>
  )
}

export default function HomePage() {
  const inspirations = getLatestFeedItems(8)
  const diaryPreview = previewFromDiary(archivedDiary)
  const frontendWeeklyPreview = selectHomeFrontendWeeklyPreview(getFrontendWeeklyData().weekly)

  return (
    <SitePresenceProvider>
      <PolishedHomePage
        featuredReading={(
          <Suspense fallback={<HomeFeaturedReadingFallback />}>
            <HomeFeaturedReadingSlot />
          </Suspense>
        )}
        inspirations={inspirations}
        diaryPreview={diaryPreview}
        frontendWeeklyPreview={frontendWeeklyPreview}
      />
    </SitePresenceProvider>
  )
}
