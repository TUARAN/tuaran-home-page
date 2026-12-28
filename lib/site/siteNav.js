/**
 * 站点导航分类（6 频道 + /help 站点指南共享数据源）
 *
 * 一级频道：内容 / 工具 / 产品 / 圈子 / 燃币 / 关于（资源归入对应频道）
 * 内容频道按“入口 / 按体裁 / 按时间 / 更多观察”组织。
 * 主线专题总入口在内容下拉「入口」区，与「全部内容」并列。
 * 每个 channel 含 sections（折叠分组）和扁平 routes 列表（站点帮助与后台使用）
 *
 * external: true 表示外链；tag 用于少量精选菜单角标
 * featured: true 表示频道总入口元数据，不代表当前页选中态
 * nav: false 表示不出现在主导航，但仍保留在 /help#site-map 全站导航
 * 注意：section 的中文 title 是 SiteHeader TIER_SECTION_STYLES 的样式键，改名要同步
 */

import { INTERACTIVE_DIRECTORY_PATHS, INTERACTIVE_DIRECTORY_WORKS } from './engineeringWorks'
import { COMMUNITY_TOPICS, COMMUNITY_TOPIC_NAV_ITEMS } from '../content/communityTopics'

const TOOL_RESOURCE_PATHS = new Set([
  '/resources/protal-todo-assistant',
  '/resources/x-reply-clipboard-extension',
  '/resources/2aran-desktop',
  '/resources/codex-model-switcher',
])

function isToolResourcePath(pathname) {
  const path = String(pathname || '')
  return TOOL_RESOURCE_PATHS.has(path)
}

function isInteractiveDirectoryPath(pathname) {
  const path = String(pathname || '').replace(/\/+$/, '') || '/'
  return INTERACTIVE_DIRECTORY_PATHS.some((entry) => {
    const href = String(entry || '').replace(/\/+$/, '')
    return href && (path === href || path.startsWith(`${href}/`))
  })
}

export const SITE_CHANNELS = [
  {
    key: 'content',
    label: '内容',
    labelEn: 'Content',
    href: '/articles',
    match: (p) =>
      (p?.startsWith('/articles') && !p?.startsWith('/articles/creation-calendar')) ||
      p?.startsWith('/feed') ||
      p?.startsWith('/frontend-weekly') ||
      p?.startsWith('/originals') ||
      p?.startsWith('/diary') ||
      p?.startsWith('/people') ||
      p?.startsWith('/dad-stack') ||
      p?.startsWith('/bookmarks') ||
      (p?.startsWith('/resources') && !isToolResourcePath(p)) ||
      p?.startsWith('/reading') ||
      p?.startsWith('/history') ||
      p?.startsWith('/classical-masterpieces') ||
      p?.startsWith('/ru-shi-dao') ||
      p?.startsWith('/rich-pages') ||
      p?.startsWith('/x-automation-retrospective') ||
      p?.startsWith('/web3') ||
      p?.startsWith('/a-share-research') ||
      p?.startsWith('/crypto-research') ||
      p?.startsWith('/adsense-content-check') ||
      p?.startsWith('/china-politics') ||
      p?.startsWith('/onchain-blog') ||
      p?.startsWith('/proofs') ||
      p?.startsWith('/topics/') ||
      isInteractiveDirectoryPath(p),
    sections: [
      {
        title: '入口',
        titleEn: 'Start',
        items: [
          { href: '/articles', label: '全部内容', labelEn: 'All Content', desc: '搜索，并按体裁、时间继续缩小', descEn: 'Search, then narrow by form or time' },
          {
            href: '/topics/ai-agents',
            label: '主线',
            labelEn: 'Core',
            desc: 'AI 智能体落地、开源与著作',
            descEn: 'AI agent deployment, open source, and books',
            authorityHub: true,
          },
          { href: '/onchain-blog', label: '链上作品', labelEn: 'Onchain Works', desc: '可直接使用并可核对的链上作品合集', descEn: 'Usable, verifiable works published onchain', nav: false },
          { href: '/onchain-blog/whitepaper', label: 'CNT 白皮书', labelEn: 'CNT Whitepaper', desc: '内容生态代币经济正式完整版', descEn: 'CNT content token economy whitepaper', nav: false },
          { href: '/web3/us-stocks', label: '美股走势', labelEn: 'US Stock Tape', desc: '苹果、SpaceX、特斯拉、Cloudflare、Twilio 的日 K 与名义占比', descEn: 'Daily candles and notional weights for five US stocks', nav: false },
          { href: '/a-share-research', label: 'A股调研', labelEn: 'A-Share Research', desc: '每天一家 A 股上市公司', descEn: 'One listed company at a time', tag: 'Auto', nav: false },
          { href: '/crypto-research', label: '加密调研', labelEn: 'Crypto Research', desc: '按市值观察加密资产', descEn: 'Crypto assets observed by market cap', tag: 'Auto', nav: false },
          { href: '/crypto-research/rss', label: 'RSS 订阅', labelEn: 'RSS Feeds', desc: '订阅本站，并阅读已收录源的更新', descEn: 'Subscribe here and read curated feed updates', nav: false },
        ],
      },
      {
        title: '内容主题',
        titleEn: 'By Topic',
        items: [
          { href: '/topics/ai-agents', label: 'AI 智能体', labelEn: 'AI Agents', desc: '智能体实践、记忆机制与 OpenClaw', descEn: 'Agent practice, memory and OpenClaw', nav: false },
          { href: '/topics/architecture-cloud', label: '架构与云', labelEn: 'Architecture & Cloud', desc: 'Next.js、Cloudflare 与站点工程', descEn: 'Next.js, Cloudflare and site engineering', nav: false },
          { href: '/topics/books', label: '著作', labelEn: 'Books', desc: '已出版图书与电子小册', descEn: 'Published books and guides', nav: false },
          { href: '/topics/openclaw', label: 'OpenClaw', labelEn: 'OpenClaw', desc: '已合并到主分支的贡献', descEn: 'Contributions merged into main', nav: false },
          { href: '/topics/editorial', label: '内容说明', labelEn: 'Editorial', desc: '作者、选题、核对、更正与 AI 协助', descEn: 'Authorship, topics, review, corrections and AI assistance', nav: false },
          { href: '/articles?subject=ai_dev', label: 'AI 与开发', labelEn: 'AI & Development', desc: '模型、Agent、AI 编程与工具', descEn: 'Models, agents, coding and tools', tag: 'Hot', nav: false },
          { href: '/articles?subject=web_cloud', label: 'Web 与云', labelEn: 'Web & Cloud', desc: '架构、网络与平台', descEn: 'Architecture, network and platforms', nav: false },
          { href: '/articles?subject=site_engineering', label: '站点工程', labelEn: 'Site Engineering', desc: '2aran.com 的架构、发布、运维与复盘', descEn: 'Architecture, delivery, operations and retrospectives for 2aran.com', nav: false },
          { href: '/articles?subject=workbuddy', label: 'WorkBuddy', labelEn: 'WorkBuddy', desc: '产品、平台、教程与接入实践', descEn: 'Product, platform, guides and integrations', tag: 'New', nav: false },
          { href: '/articles?subject=web3', label: 'Web3 内容', labelEn: 'Web3 Content', desc: '公链、钱包、加密资产与链上应用', descEn: 'Chains, wallets, crypto and onchain apps', nav: false },
          { href: '/articles?subject=content_creation', label: '内容创作', labelEn: 'Content Creation', desc: '写作、传播、视觉与创作者', descEn: 'Writing, distribution, visuals and creators', nav: false },
          { href: '/articles?subject=workplace_org', label: '职场与组织', labelEn: 'Work & Organizations', desc: '团队、社区与职业观察', descEn: 'Teams, communities and work', nav: false },
          // 以下为固定系列与具体内容页，保留在 /map 站点地图，不进主导航下拉。
          { href: '/rich-pages', label: '互动专题', labelEn: 'Interactives', desc: '可阅读、可筛选、可操作', descEn: 'Readable and interactive content', nav: false },
          { href: '/resources/rss', label: 'RSS 订阅', labelEn: 'RSS Feeds', desc: '订阅墙、推荐源与站内阅读器', descEn: 'Feed directory and reader', nav: false },
          { href: '/resources/wallpapers', label: '壁纸下载', labelEn: 'Wallpapers', desc: '可下载视觉素材', descEn: 'Downloadable visuals', nav: false },
          { href: '/resources/ai-learning-library', label: '安东尼学 AI', labelEn: 'AI Learning', desc: 'AI 书目与学习资料', descEn: 'AI books and learning resources', nav: false },
          { href: '/dad-stack', label: 'Dad Stack', labelEn: 'Dad Stack', desc: 'AI、工程与育儿系列', descEn: 'AI, engineering and parenting', audience: 'owner', nav: false },
          { href: '/diary', label: '浮生日记', labelEn: 'Weblog', desc: '阶段总结与生活记录', descEn: 'Reviews and life notes', nav: false },
          { href: '/resources/codex-learning-resource-map-yichen', label: 'Codex 学习', labelEn: 'Codex Learning', desc: '逸尘 X 链接帖归档', descEn: 'Curated Codex resource map', nav: false },
          { href: '/resources/cz-memoirs', label: '币安人生', labelEn: 'CZ Memoir', desc: '赵长鹏自传简体中文全文', descEn: 'CZ memoir in simplified Chinese', nav: false },
          { href: '/resources/jianguo-fanglye', label: '建国方略', labelEn: 'Jianguo Fanglue', desc: '孙文学说、实业计划、民权初步全文', descEn: 'Sun Yat-sen’s three reconstruction books', nav: false },
          { href: '/onchain-blog/whitepaper', label: 'CNT 白皮书', labelEn: 'CNT Whitepaper', desc: '内容生态代币经济正式完整版', descEn: 'CNT content token economy whitepaper', nav: false },
          { href: '/resources/ethereum-whitepaper', label: '以太坊白皮书', labelEn: 'Ethereum Whitepaper', desc: 'Vitalik Buterin 2014 年白皮书中文全文', descEn: '2014 Ethereum white paper in Chinese', nav: false },
          { href: 'https://x.2aran.com/', label: '大互动智能体', labelEn: 'Big interaction agents', desc: '智能体日报、插件现场与互动记录', descEn: 'Agent reports, plugin activity and interaction records', external: true, nav: false },
          { href: '/resources/shen-zhi-ding-nei', label: '置身 X 内', labelEn: 'Workplace Archive', desc: '大厂职场文本合集', descEn: 'Workplace text archive', nav: false },
          { href: '/bookmarks/llm-tutorials', label: '大模型教程', labelEn: 'LLM Tutorials', desc: 'LLM 教程与技术文档', descEn: 'LLM guides & docs', nav: false },
          { href: '/bookmarks/twitter', label: '推特资讯', labelEn: 'X Notes', desc: 'X/Twitter 前沿动态与观点', descEn: 'X/Twitter signals & notes', nav: false },
          { href: '/reading', label: '书目索引', labelEn: 'Reading List', desc: '阅读计划与笔记', descEn: 'Plans & notes', nav: false },
          { href: '/classical-masterpieces', label: '古典名篇', labelEn: 'Classics', desc: '单篇作品谱系', descEn: 'Single-work lineage', nav: false },
          { href: '/china-politics', label: '政经资料', labelEn: 'Politics & Economy', desc: '当代中国研究', descEn: 'Contemporary China studies', nav: false },
          { href: '/bookmarks/youtube', label: 'YouTube 收藏', labelEn: 'YouTube', desc: '影像、纪录片与延伸资料', descEn: 'Video archive & references', nav: false },
          { href: '/bookmarks/ai-tools', label: 'AI 工具', labelEn: 'AI Tools', desc: 'AI 工具与产品推荐', descEn: 'AI tools & products', nav: false },
          { href: '/bookmarks/dev-resources', label: '开发资源', labelEn: 'Dev Resources', desc: 'Web、后端与 DevOps 工具链', descEn: 'Web, backend & DevOps', nav: false },
          { href: '/history/ming-qing', label: '历史笔记', labelEn: 'History Notes', desc: '明清、三国与长篇笔记', descEn: 'Ming-Qing, Three Kingdoms & more', nav: false },
          { href: '/ru-shi-dao', label: '儒释道', labelEn: 'Ru-Shi-Dao', desc: '思想体系笔记', descEn: 'Notes on thought systems', nav: false },
        ],
      },
      {
        title: '更多观察',
        titleEn: 'More notes',
        items: [
          { href: '/web3', label: '市场与 Web3', labelEn: 'Markets & Web3', desc: 'A 股、加密与链上内容的统一入口', descEn: 'A-share, crypto and onchain content in one place' },
          { href: '/articles?subject=business_market', label: '商业与市场', labelEn: 'Business & Markets', desc: '行业、市场、增长与投资', descEn: 'Industries, markets, growth and investment' },
          { href: '/articles?subject=company_research', label: '公司调研', labelEn: 'Company Research', desc: '公司画像、业务与竞争位置', descEn: 'Company profiles, businesses and positioning' },
          { href: '/articles?subject=product_experience', label: '产品与体验', labelEn: 'Product & Experience', desc: '产品、用户、需求与体验', descEn: 'Products, users, needs and experience' },
          { href: '/articles?subject=life_family', label: '生活与家庭', labelEn: 'Life & Family', desc: '生活记录、育儿与长期选择', descEn: 'Life, parenting and long-term choices' },
          { href: '/articles?subject=humanities_history', label: '人文与历史', labelEn: 'Humanities & History', desc: '人物、制度、思想与历史资料', descEn: 'People, institutions, ideas and history' },
        ],
      },
      {
        title: '按体裁',
        titleEn: 'By form',
        items: [
          { href: '/articles?group=article', label: '原创', labelEn: 'Original', desc: '观点、记录与长文', descEn: 'Essays, notes and long-form writing' },
          { href: '/articles?group=analysis', label: '分析', labelEn: 'Analysis', desc: '深度分析、核验与对象档案', descEn: 'Analysis, verification and profiles' },
          { href: '/articles?group=practice', label: '实践', labelEn: 'Practice', desc: '工程案例、实作记录与指南', descEn: 'Cases, build logs and guides' },
          { href: '/rich-pages', label: '互动', labelEn: 'Interactives', desc: '可阅读、可筛选、可操作', descEn: 'Readable, filterable and interactive', tag: '新体验' },
          { href: '/resources', label: '资源', labelEn: 'Resources', desc: '档案、下载、订阅与收藏', descEn: 'Archives, downloads and subscriptions' },
          { href: '/resources/books', label: '书籍馆藏', labelEn: 'Library', desc: '已出版图书与站内可读资源', descEn: 'Published and online books' },
        ],
      },
      {
        title: '按时间',
        titleEn: 'By time',
        items: [
          { href: '/feed', label: '最新灵感', labelEn: 'Latest notes', desc: '按时间排列的短记录', descEn: 'Short notes in time order' },
          { href: '/frontend-weekly', label: '前端周看', labelEn: 'Frontend Weekly', desc: '按周更新的前端与工程情报', descEn: 'Weekly frontend and engineering notes', tag: 'Auto' },
        ],
      },
    ],
  },
  {
    key: 'tools',
    label: '工具',
    labelEn: 'Tools',
    href: '/tools',
    direct: true,
    match: (p) =>
      (p?.startsWith('/tools') && !/^\/tools\/aran-distributor(?:\/|$)/.test(p)) ||
      p?.startsWith('/browser-extensions') ||
      p?.startsWith('/desktop-apps') ||
      isToolResourcePath(p) ||
      p?.startsWith('/web-llm') ||
      p?.startsWith('/public-opinion') ||
      p?.startsWith('/codex-reset') ||
      p === '/gpt' ||
      p?.startsWith('/grok-status') ||
      p?.startsWith('/voice-tasks') ||
      p?.startsWith('/downloads'),
    sections: [
      {
        title: '工具',
        titleEn: 'Tools',
        items: [
          { href: '/tools', label: '工具与下载', labelEn: 'Tools & Downloads', desc: '在线工具、扩展、应用与开发实验', descEn: 'Online tools, extensions, apps & experiments', featured: true },
          { href: '/tools/workbuddy-desktop-pet', label: '鹿鹿精灵', labelEn: 'Lulu Desktop Pet', desc: '长颈鹿桌宠与网页互动演示', descEn: 'Desktop pet and interactive web preview', nav: false },
          { href: '/tools#x-platform', label: '推特工具', labelEn: 'X Platform', desc: '内容与账号辅助工具', descEn: 'Content and account utilities', nav: false },
        ],
      },
      {
        title: '分析',
        titleEn: 'Analysis',
        items: [
          { href: '/tools#analysis', label: '监测分析', labelEn: 'Analysis Tools', desc: '监测与研判目录', descEn: 'Monitoring and insights', nav: false },
          { href: '/gpt', label: 'GPT 充值', labelEn: 'GPT Plus Top-up', desc: 'ChatGPT Plus 国内开通与代充', descEn: 'ChatGPT Plus access from China', tag: 'New' },
          { href: '/codex-reset', label: 'Codex 重置', labelEn: 'Codex Reset', desc: '额度重置与发卡日历', descEn: 'Quota reset and credit calendar', tag: 'New' },
          { href: '/grok-status', label: 'Grok 状态', labelEn: 'Grok Status', desc: 'xAI 官方故障与恢复日历', descEn: 'xAI outage and recovery calendar', tag: 'New' },
          { href: '/tools/github-trending', label: 'GitHub 热门', labelEn: 'GitHub Trending', desc: '每日热门仓库清单', descEn: 'Daily trending repositories', tag: 'New' },
          { href: '/public-opinion', label: '舆情分析', labelEn: 'Public Opinion', desc: '公开内容与趋势', descEn: 'Public signals and trends' },
        ],
      },
      {
        title: '开发',
        titleEn: 'Build',
        items: [
          { href: '/tools#ai-dev', label: '开发工具', labelEn: 'Dev Tools', desc: 'AI 工程与工作流目录', descEn: 'AI engineering workflows', nav: false },
          { href: '/tools/code-miner', label: '代码矿工', labelEn: 'Code Miner', desc: '开发者工具集合', descEn: 'Developer tool collection' },
          { href: '/web-llm', label: '端侧大模型', labelEn: 'On-device LLM', desc: '浏览器端大模型实验', descEn: 'In-browser LLM lab' },
        ],
      },
      {
        title: '互动专题',
        titleEn: 'Interactives',
        items: INTERACTIVE_DIRECTORY_WORKS.map((work) => ({
          href: work.href,
          label: work.title,
          desc: work.kind || work.summary,
          audience: work.audience,
          nav: false,
        })),
      },
    ],
  },
  {
    key: 'systems',
    label: '产品',
    labelEn: 'Products',
    href: '/works',
    match: (p) =>
      p?.startsWith('/works') ||
      p?.startsWith('/capabilities') ||
      p?.startsWith('/skill-center') ||
      p?.startsWith('/mcp-center') ||
      p?.startsWith('/prompt-center') ||
      p?.startsWith('/workbuddy-publish-center') ||
      p?.startsWith('/context-memory'),
    sections: [
      {
        title: '产品与能力',
        titleEn: 'Products & Capabilities',
        items: [
          { href: '/works', label: '产品集', labelEn: 'Portfolio', desc: '独立产品、站内工具与工程作品全览', descEn: 'Products, built-in tools & engineering works', featured: true },
          { href: '/skill-center', label: '智能应用中心', labelEn: 'Intelligent App Center', desc: 'Skill、MCP、Prompt 与 WorkBuddy 统一入口', descEn: 'Skills, MCP, prompts & WorkBuddy in one place' },
          { href: '/context-memory', label: '上下文记忆', labelEn: 'Context Memory', desc: '我的工作记忆架构', descEn: 'My working-memory architecture', nav: false },
        ],
      },
    ],
  },
  {
    key: 'community',
    label: '圈子',
    labelEn: 'Community',
    href: '/circles',
    match: (p) =>
      p?.startsWith('/circles') ||
      /^\/tools\/aran-distributor(?:\/|$)/.test(p) ||
      p?.startsWith('/community') ||
      p?.startsWith('/messages') ||
      p?.startsWith('/donate') ||
      p?.startsWith('/services') ||
      p?.startsWith('/project-manager') ||
      COMMUNITY_TOPICS.some((topic) => p?.startsWith(topic.href)) ||
      p?.startsWith('/writing-monetization-2026'),
    sections: [
      {
        title: '参与',
        titleEn: 'Participate',
        items: [
          { href: '/circles', label: '圈子', labelEn: 'Circles', desc: '主题介绍、参与规则与加群方式', descEn: 'Topics, participation rules & how to join', featured: true },
          { href: '/community', label: '交流广场', labelEn: 'Community', desc: '公开话题与文章评论', descEn: 'Public topics & article comments' },
          { href: '/donate', label: '支持本站', labelEn: 'Support This Site', desc: '支持维护，也可私聊调整燃币', descEn: 'Support maintenance & Ranbi top-up', nav: false },
        ],
      },
      {
        title: '专题圈子',
        titleEn: 'Topic Circles',
        items: COMMUNITY_TOPIC_NAV_ITEMS,
      },
      {
        title: '合作',
        titleEn: 'Collaborate',
        items: [
          { href: '/services', label: '合作说明', labelEn: 'Collaboration', desc: '咨询、分析与内容协作', descEn: 'Consulting, analysis & content' },
          { href: 'https://blogger-alliance.cn/', label: '博主联盟', labelEn: 'Blogger Alliance', desc: 'AI 产品方与技术博主', descEn: 'AI products ↔ tech bloggers', external: true },
          { href: 'https://frontendnext.com/', label: '前端周看', labelEn: 'Frontend Weekly', desc: '前端与 AI Agent 情报站', descEn: 'Frontend & AI Agent intel', external: true, nav: false },
          { href: '/tools/aran-distributor', label: '东尼分发 Skill', labelEn: 'Tony Distributor', desc: 'ego lite + skill 发到你的内容平台', descEn: 'Publish to your platforms with ego lite + skill', tag: 'New' },
          { href: '/project-manager', label: '项目经理视角', labelEn: 'PM Perspective', desc: '团队、协作与交付', descEn: 'Team, collaboration & delivery', nav: false },
        ],
      },
    ],
  },
  {
    key: 'ranbi',
    label: '燃币',
    labelEn: 'Ranbi',
    href: '/ranbi',
    match: (p) => p?.startsWith('/ranbi') || p?.startsWith('/checkin'),
    sections: [
      {
        title: '燃币',
        titleEn: 'Ranbi',
        items: [
          { href: '/checkin', label: '每日签到', labelEn: 'Daily Check-in', desc: '打开本页即领燃币，每天一次', descEn: 'Visit once per day to earn Ranbi', featured: true },
          { href: '/ranbi', label: '燃币说明', labelEn: 'Ranbi Guide', desc: '固定总量、分配、获取、使用与销毁', descEn: 'Supply, allocation, earning, usage & burn' },
          { href: '/ranbi/ledger', label: '燃币账本', labelEn: 'Ranbi Ledger', desc: '公开总额、转账和快照哈希', descEn: 'Public supply, transfers and snapshot hash' },
          { href: '/ranbi/ledger/onchain', label: '账本链上记录', labelEn: 'On-chain anchor', desc: 'BNB Chain 摘要锚点与核验', descEn: 'BNB Chain manifest anchor' },
        ],
      },
    ],
  },
  {
    key: 'about',
    label: '关于',
    labelEn: 'About',
    href: '/help',
    match: (p) =>
      p?.startsWith('/site') ||
      p?.startsWith('/help') ||
      p?.startsWith('/about') ||
      p?.startsWith('/privacy') ||
      p?.startsWith('/editorial') ||
      p?.startsWith('/contact') ||
      p?.startsWith('/traffic') ||
      p?.startsWith('/honors') ||
      p?.startsWith('/changelog') ||
      p?.startsWith('/map') ||
      p?.startsWith('/articles/creation-calendar'),
    sections: [
      {
        title: '站点',
        titleEn: 'Site',
        items: [
          { href: '/help', label: '站点帮助', labelEn: 'Site Help', desc: '关于、导航、使用、规则与联系', descEn: 'About, navigation, usage, policies & contact', featured: true },
          { href: '/changelog', label: '更新记录', labelEn: 'Changelog', desc: '按周、月、季、年查看本站演进', descEn: 'Site evolution by week, month, quarter, or year' },
          { href: '/articles/creation-calendar', label: '创作日历', labelEn: 'Writing Calendar', desc: '本站与掘金写作节奏', descEn: 'Cadence on this site & Juejin' },
          { href: '/about', label: '关于站长', labelEn: 'About the Owner', desc: '站长介绍 / 履历 / 微信', descEn: 'Owner bio, résumé and WeChat' },
          { href: '/contact', label: '联系', labelEn: 'Contact', desc: '微信、邮箱与社交平台', descEn: 'WeChat, email and social profiles' },
          { href: '/editorial', label: '内容说明', labelEn: 'Editorial', desc: '作者、选题、核对、更正与 AI 协助', descEn: 'Authorship, topics, review, corrections and AI assistance' },
          { href: '/about/resume', label: '求职简历', labelEn: 'Resume', desc: '一页式履历，可打印', descEn: 'One-page printable résumé', nav: false },
          { href: '/traffic', label: '流量', labelEn: 'Traffic', desc: '本站访问数据', descEn: 'Site visit stats', nav: false },
          { href: '/honors', label: '荣誉墙', labelEn: 'Honors', desc: '平台里程碑与外部认可', descEn: 'Platform milestones and badges', nav: false },
        ],
      },
    ],
  },
]

/** 内容频道旁的两个直达入口；沿用内容目录，不另建重复目录。 */
export const SITE_CONTENT_SHORTCUTS = [
  {
    key: 'interactive',
    href: '/rich-pages',
    label: '互动',
    labelEn: 'Interactives',
    match: (pathname) => pathname?.startsWith('/rich-pages') || isInteractiveDirectoryPath(pathname),
  },
  {
    key: 'resources',
    href: '/resources',
    label: '资源',
    labelEn: 'Resources',
    match: (pathname, searchParams) =>
      pathname === '/resources' ||
      (pathname === '/articles' && searchParams?.get('group') === 'resource') ||
      (pathname?.startsWith('/resources') && !isToolResourcePath(pathname) && !isInteractiveDirectoryPath(pathname)),
  },
]

/**
 * 主线专题目录（移动侧滑 hub 卡片与专题页侧栏仍引用）。
 * 桌面入口在内容下拉的「入口」区；推荐打分在 lib/home/homeAuthority.js。
 */
export const SITE_AUTHORITY_LINKS = [
  { href: '/topics/ai-agents', label: 'AI 智能体', labelEn: 'AI agents', desc: '智能体实践、记忆机制与 OpenClaw', descEn: 'Agent practice, memory and OpenClaw' },
  { href: '/topics/architecture-cloud', label: '架构与云', labelEn: 'Architecture & cloud', desc: 'Next.js、Cloudflare 与站点工程', descEn: 'Next.js, Cloudflare and site engineering' },
  { href: '/topics/books', label: '著作', labelEn: 'Books', desc: '已出版图书与电子小册', descEn: 'Published books and guides' },
  { href: '/topics/openclaw', label: 'OpenClaw', labelEn: 'OpenClaw', desc: '已合并到主分支的贡献记录', descEn: 'Contributions merged into main' },
  { href: '/topics/editorial', label: '内容说明', labelEn: 'Editorial', desc: '作者、选题、核对、更正与 AI 协助', descEn: 'Authorship, topics, review, corrections and AI assistance' },
]

export const SITE_AUTHORITY_SUMMARY = {
  label: '主线',
  labelEn: 'Core',
  href: '/topics/ai-agents',
  desc: 'AI 智能体落地、开源与著作',
  descEn: 'AI agent deployment, open source, and books',
}

/** 顶部主导航「关于」频道之后的站长入口（非下拉频道）。 */
export const SITE_ADMIN_NAV_LINK = {
  href: '/admin',
  label: '后台管理',
  labelEn: 'Admin',
  desc: '站长控制台 · D1 / Ops / 配置',
  descEn: 'Owner console · D1 / Ops / Config',
  audience: 'owner',
}

/** 按当前语言取导航项 label（en 缺省回落中文）。 */
export function navLabel(item, locale) {
  return locale === 'en' && item?.labelEn ? item.labelEn : item?.label
}

/** 从可见菜单中选出最具体的当前入口；筛选链接优先于同路径总入口。 */
export function getActiveNavHref(sections, pathname, searchParams = new URLSearchParams()) {
  if (!pathname) return null
  const currentPath = pathname.replace(/\/+$/, '') || '/'
  // 旧分区页与 Skill 目录保留路由，菜单选中态统一归到智能应用中心。
  if (sections.some((section) => section.items.some((item) => item.href === '/skill-center')) &&
    ['/skill-center', '/capabilities', '/mcp-center', '/prompt-center', '/workbuddy-publish-center'].some((path) =>
      currentPath === path || currentPath.startsWith(`${path}/`))) return '/skill-center'
  let activeHref = null
  let bestPathLength = -1
  let bestQueryCount = -1
  for (const item of sections.flatMap((section) => section.items)) {
    if (item.external || !item.href?.startsWith('/') || item.href.startsWith('//')) continue
    const url = new URL(item.href, 'https://2aran.com')
    if (url.hash) continue
    const path = url.pathname.replace(/\/+$/, '') || '/'
    if (currentPath !== path && !(path !== '/' && currentPath.startsWith(`${path}/`))) continue
    const query = [...url.searchParams.entries()]
    if (query.length && (currentPath !== path || !query.every(([key, value]) => searchParams.getAll(key).includes(value)))) continue
    if (path.length > bestPathLength || (path.length === bestPathLength && query.length > bestQueryCount)) {
      activeHref = item.href
      bestPathLength = path.length
      bestQueryCount = query.length
    }
  }
  if (!activeHref) {
    const mapsToRichPages = sections.some((section) =>
      section.items.some((item) => item.href === '/rich-pages'))
    if (mapsToRichPages && INTERACTIVE_DIRECTORY_WORKS.some((work) => {
      const href = String(work.href || '').replace(/\/+$/, '')
      return href && (currentPath === href || currentPath.startsWith(`${href}/`))
    })) {
      return '/rich-pages'
    }
  }
  return activeHref
}

/** 按当前语言取导航项 desc（en 缺省回落中文）。 */
export function navDesc(item, locale) {
  return locale === 'en' && item?.descEn ? item.descEn : item?.desc
}

/** 按当前语言取分组标题（en 缺省回落中文；中文标题仍是样式/匹配键）。 */
export function navSectionTitle(section, locale) {
  return locale === 'en' && section?.titleEn ? section.titleEn : section?.title
}

export function isAdminNavPath(pathname) {
  return pathname?.startsWith('/admin') || pathname?.startsWith('/agent-ops')
}

export function isAdminNavVisible(account, overrides = null) {
  if (!account || account.loading) return false
  return isItemVisibleForAccount(SITE_ADMIN_NAV_LINK, account, overrides)
}

/**
 * 页脚分栏：从上到下的列式页脚，每栏一个标题。
 * SITE_FOOTER_LINKS 的 group 指向这里的 id；顺序即页面上从左到右的顺序。
 */
export const SITE_FOOTER_GROUPS = [
  { id: 'about', title: '关于', titleEn: 'About' },
  { id: 'community', title: '社区', titleEn: 'Community' },
  { id: 'more', title: '更多', titleEn: 'More' },
  { id: 'policy', title: '说明', titleEn: 'Policies' },
]

/**
 * 页脚链接：和主导航共用同一套 audience + overrides 体系，
 * 也会出现在后台管理面板里，可被站长按需调整可见性。
 */
export const SITE_FOOTER_LINKS = [
  { href: '/help', label: '站点帮助', labelEn: 'Site Help', desc: '关于 / 导航 / 使用', descEn: 'About / navigation / usage', group: 'about' },
  { href: '/about', label: '关于站长', labelEn: 'About the Owner', desc: '站长介绍 / 履历', descEn: 'Owner bio & résumé', group: 'about' },
  { href: '/editorial', label: '内容说明', labelEn: 'Editorial Policy', desc: '作者责任 / 工具 / 更正', descEn: 'Authorship / tools / corrections', group: 'policy' },
  { href: '/help#privacy', label: '隐私政策', labelEn: 'Privacy', desc: '数据 / Cookie / 广告', descEn: 'Data / cookies / ads', group: 'policy' },
  { href: '/contact', label: '联系', labelEn: 'Contact', desc: '微信 / 邮箱 / 社交平台', descEn: 'WeChat / email / social profiles', dialog: true, group: 'community' },
  { href: '/services', label: '聊合作', labelEn: 'Collaborate', desc: '咨询 / 写作 / 推广', descEn: 'Consulting / writing / promotion', group: 'community' },
  { href: '/community', label: '交流广场', labelEn: 'Community', desc: '话题 / 评论', descEn: 'Topics / comments', group: 'community' },
  { href: '/circles', label: '圈子', labelEn: 'Circles', desc: '主题介绍 / 加群方式', descEn: 'Topics / how to join', group: 'community' },
  { href: '/rss.xml', label: 'RSS', labelEn: 'RSS', desc: '订阅 RSS', descEn: 'Subscribe via RSS', external: true, group: 'community' },
  { href: '/donate', label: '支持本站', labelEn: 'Support This Site', desc: '维护成本 / 燃币调整', descEn: 'Maintenance & Ranbi top-up', group: 'more' },
  { href: '/traffic', label: '流量统计', labelEn: 'Traffic', desc: '本站访问数据', descEn: 'Site visit stats', group: 'about' },
  { href: '/honors', label: '荣誉墙', labelEn: 'Honors', desc: '平台里程碑与认可', descEn: 'Platform milestones', group: 'about' },
  { href: '/articles/creation-calendar', label: '创作日历', labelEn: 'Writing Calendar', desc: '个人创作实验', descEn: 'Personal writing experiment', group: 'more' },
  { href: '/changelog', label: '更新记录', labelEn: 'Changelog', desc: '站点迭代归档', descEn: 'Site iteration archive', group: 'about' },
  { href: '/context-memory', label: '上下文记忆', labelEn: 'Context Memory', desc: '个人智能体实验', descEn: 'Personal agent experiment', audience: 'owner', group: 'more' },
]

/**
 * 解析单项最终生效的 audience：
 *  1. 优先 overrides[href]（站长后台 D1 覆盖）
 *  2. 否则用 item.audience
 *  3. 默认 'public'
 */
export function resolveItemAudience(item, overrides) {
  const fromOverride = overrides && item?.href ? overrides[item.href] : null
  return fromOverride || item?.audience || 'public'
}

/**
 * 判定某个导航 item 是否对当前 account 可见。
 * - audience 缺省 / 'public'：所有访客可见
 * - audience: 'owner'：仅站长（account.isOwner）可见
 * - audience: 'authed'：任意登录用户（account.user）可见
 *
 * 设计原则：菜单和站点地图都按用户身份过滤，不向普通访客暴露他们点进去也只会被
 * gate 拦截的私域入口；站长登录后这些入口才出现。
 */
export function isItemVisibleForAccount(item, account, overrides = null) {
  const audience = resolveItemAudience(item, overrides)
  if (audience === 'public') return true
  if (!account) return false
  if (audience === 'owner') return Boolean(account.isOwner)
  if (audience === 'authed') return Boolean(account.user)
  return true
}

/** 扁平展开所有路由，供站点指南与后台使用；传入 account 时按身份过滤。 */
export function flattenChannelRoutes(account = null, overrides = null) {
  const fromChannels = SITE_CHANNELS.flatMap((channel) =>
    channel.sections.flatMap((section) =>
      section.items
        .filter((item) => isItemVisibleForAccount(item, account, overrides))
        .map((item) => ({
          channel: channel.label,
          section: section.title,
          ...item,
          effectiveAudience: resolveItemAudience(item, overrides),
        }))
    )
  )
  if (!isItemVisibleForAccount(SITE_ADMIN_NAV_LINK, account, overrides)) return fromChannels
  return [
    ...fromChannels,
    {
      channel: '顶部导航',
      section: '站长',
      ...SITE_ADMIN_NAV_LINK,
      effectiveAudience: resolveItemAudience(SITE_ADMIN_NAV_LINK, overrides),
    },
  ]
}

/** 不做身份过滤，专给后台/调试列出全部 item + 生效 audience 用。 */
export function flattenChannelRoutesRaw(overrides = null) {
  const fromChannels = SITE_CHANNELS.flatMap((channel) =>
    channel.sections.flatMap((section) =>
      section.items.map((item) => ({
        scope: 'channel',
        channel: channel.label,
        channelKey: channel.key,
        section: section.title,
        href: item.href,
        label: item.label,
        desc: item.desc || '',
        tag: item.tag || '',
        external: Boolean(item.external),
        navHidden: item.nav === false,
        defaultAudience: item.audience || 'public',
        effectiveAudience: resolveItemAudience(item, overrides),
        overridden: Boolean(overrides && overrides[item.href]),
      }))
    )
  )
  const fromTopNav = [
    {
      scope: 'top-nav',
      channel: '顶部导航',
      channelKey: 'admin',
      section: '站长',
      href: SITE_ADMIN_NAV_LINK.href,
      label: SITE_ADMIN_NAV_LINK.label,
      desc: SITE_ADMIN_NAV_LINK.desc || '',
      tag: '',
      external: false,
      navHidden: false,
      defaultAudience: SITE_ADMIN_NAV_LINK.audience || 'public',
      effectiveAudience: resolveItemAudience(SITE_ADMIN_NAV_LINK, overrides),
      overridden: Boolean(overrides && overrides[SITE_ADMIN_NAV_LINK.href]),
    },
  ]
  const fromFooter = SITE_FOOTER_LINKS.map((item) => ({
    scope: 'footer',
    channel: '页脚',
    channelKey: 'footer',
    section: '页脚链接',
    href: item.href,
    label: item.label,
    desc: item.desc || '',
    tag: item.tag || '',
    external: Boolean(item.external),
    navHidden: false,
    defaultAudience: item.audience || 'public',
    effectiveAudience: resolveItemAudience(item, overrides),
    overridden: Boolean(overrides && overrides[item.href]),
  }))
  return [...fromChannels, ...fromTopNav, ...fromFooter]
}

/** 页脚链接按 account/overrides 过滤后输出。 */
export function getFooterLinks(account = null, overrides = null) {
  return SITE_FOOTER_LINKS.filter((item) =>
    isItemVisibleForAccount(item, account, overrides)
  )
}

/**
 * 主导航只展示精选入口；/help#site-map 展示完整公开入口。
 * 传入 account 时按身份再过滤一层（owner-only 项目仅对站长展示）。
 */
export function getChannelNavSections(channel, account = null, overrides = null) {
  return channel.sections
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) =>
          item.nav !== false
          && isItemVisibleForAccount(item, account, overrides)
      ),
    }))
    .filter((section) => section.items.length > 0)
}

/** 完整导航需要保留 nav:false 项目，但仍按 account 过滤可见性。 */
export function getChannelAllSections(channel, account = null, overrides = null) {
  return channel.sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) =>
        isItemVisibleForAccount(item, account, overrides)
      ),
    }))
    .filter((section) => section.items.length > 0)
}
