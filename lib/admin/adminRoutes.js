/** 旧 /agent-ops/* → /admin/* 映射（middleware 301 用） */
export const ADMIN_LEGACY_REDIRECTS = {
  '/agent-ops': '/admin',
  '/agent-ops/nav-admin': '/admin/nav',
  '/agent-ops/db-admin': '/admin/db',
  '/agent-ops/share-admin': '/admin/soft-sticker?tab=notion',
  '/agent-ops/ops-console': '/admin/ops',
  '/agent-ops/project-portfolio': '/admin/portfolio',
  '/admin/ai-workspace': '/admin/projects',
  '/admin/data': '/admin/operations',
  '/admin/access': '/admin/operations',
  '/admin/private-data': '/admin/personal',
  '/admin/life': '/admin/personal',
  '/admin/content-index': '/admin/articles',
  '/admin/model-dispatch': '/admin/planning?tab=dispatch',
  '/admin/person-strawberry': '/admin/soft-sticker?tab=strawberry',
  '/admin/self-regulation': '/admin/soft-sticker?tab=self-regulation',
  '/admin/long-compass': '/admin/soft-sticker?tab=notion',
  '/admin/system': '/admin/projects',
  '/admin/portfolio': '/admin/planning?tab=portfolio',
  '/admin/integrations': '/admin/settings?tab=integrations',
  '/admin/deepseek-tasks': '/admin/settings?tab=models',
  '/admin/site-status': '/admin/site-health?tab=incidents',
  '/admin/blogger-eye': '/admin/site-health?tab=probe',
  '/admin/logs': '/admin/ops?tab=runs',
  '/admin/quotes': '/admin/archives',
  '/admin/community-actions/monitor': '/admin/community-actions?tab=extension',
  '/admin/community-actions/x-monitor': '/admin/community-actions?tab=extension',
  '/admin/research-methods': '/admin/books/research-methods',
  '/admin/research-style': '/admin/books/research-methods?method=styles',
  '/admin/branch-rules': '/admin/books/branch-rules',
  '/admin/design': '/admin/books/design',
  '/admin/cloudflare-personal-site-map': '/admin/books/architecture',
  '/admin/context-memory': '/admin/books/memory',
  '/admin/private-data/documents': '/admin/contract-renewal',
  '/admin/share': '/admin/contract-renewal',
}

/** admin.2aran.com 允许的路径前缀 */
export const ADMIN_HOST = 'admin.2aran.com'
/** 主站 canonical host：admin 子域上的「主站页面」外链直接指向这里 */
export const CANONICAL_HOST = '2aran.com'

/** 公开站链到站长后台：走 admin 子域，避免 H5 / PWA 内链 `/admin` 与抽屉重复入口混淆。 */
export function getOwnerAdminHref(pathname = '/admin') {
  const path = pathname.startsWith('/') ? pathname : `/${pathname}`
  return `https://${ADMIN_HOST}${path}`
}
export const ADMIN_HOST_ALLOW_PREFIXES = [
  '/admin',
  '/api/admin',
  '/api/private-records',
  '/api/bookmark-navigation',
  '/login',
  '/register',
  '/api/auth',
  '/api/me',
  // 监控和周报通知打开后落在后台域名。已读请求必须留在这里，否则红点不会消失。
  '/api/notifications',
]

/**
 * 后台导航注册表（分组结构）。
 *
 * 约定：
 *  - 这个模块被 middleware.js（Edge 运行时）引用，所以 **只能放纯数据**，
 *    `icon` 存字符串 key，真正的 React 组件映射在 lib/admin/adminIcons.jsx。
 *  - 加新功能：往对应分组的 items 里加一条即可，sidebar / dashboard 会自动渲染。
 *  - sections：工作台入口下的一级菜单；其中 items 是具体二级入口。
 *  - badgeKey：对应 /api/admin/overview 返回里的计数字段（可选）。
 */
export const ADMIN_NAV_GROUPS = [
  {
    id: 'overview',
    label: '',
    items: [
      {
        href: '/admin',
        label: '后台总览',
        shortLabel: '总览',
        icon: 'dashboard',
        desc: '状态、近期变更与快捷操作',
      },
    ],
  },
  {
    id: 'workspaces',
    label: '工作区',
    items: [
      {
        href: '/admin/books',
        label: '站点手册',
        shortLabel: '手册',
        icon: 'books',
        desc: '写作、分支、设计和站点规则的阅读入口',
        hubDescription: '规则正本在仓库文档里；这里只提供阅读。新的书籍式手册只加在这个目录。',
        eyebrow: '先读规则再改',
        flow: ['打开对应手册', '按正本修改', '旧地址会跳到这里'],
        sections: [
          {
            id: 'rules',
            label: '现行规则',
            desc: '代理和站长改代码前要先读的写作、分支与界面规则。',
            items: [
              { href: '/admin/books/research-methods', label: '写作方法论', icon: 'researchMethods', desc: '写作规范、写作方法，以及人物、公司、上市公司和加密资产的现行方法。', note: '只在后台查阅，不发布到前台' },
              { href: '/admin/books/branch-rules', label: '分支规范', icon: 'branch', desc: '分支命名、生命周期、数量上限、合并后清理与归档的固定规则。' },
              { href: '/admin/books/design', label: 'UI 设计', icon: 'design', desc: '查看设计规范、交互审计和改造验收记录。' },
              { href: '/admin/books/security-standards', label: '安全规范', icon: 'securityStandards', desc: '查看移动智能终端与业务安全规范、标准的摘要、要点和原文入口。' },
            ],
          },
          {
            id: 'site',
            label: '站点认知',
            desc: '当前架构快照与工程记忆，用来对照现状，不代替规范正本。',
            items: [
              { href: '/admin/books/architecture', label: '站点架构', icon: 'architecture', desc: '查看 Cloudflare 技术架构、运行时边界与部署快照。' },
              { href: '/admin/books/memory', label: '站点记忆', icon: 'memory', desc: '查看站点记忆中的项目背景与工程记忆版本。' },
              { href: '/admin/books/annual-review', label: '智能体年终述职', icon: 'annualReview', desc: 'Opus 5.5 读完全年代码与线上数据，替站点写的 2026 年终述职。' },
            ],
          },
        ],
      },
      {
        href: '/admin/content',
        label: '内容生产',
        shortLabel: '生产',
        icon: 'contentHub',
        desc: '稿件入库与调研审批',
        hubDescription: '管理文章、核对调研稿并审批发布。',
        eyebrow: '从稿件到发布',
        flow: ['写入正本', '审批调研'],
        activePaths: ['/admin/articles', '/admin/articles/research-import'],
        sections: [
          {
            id: 'production',
            label: '稿件',
            desc: '管理内容正本、创作入口和需要人工确认的调研稿。',
            items: [
              { href: '/admin/articles', label: '内容管理', icon: 'articles', desc: '统一查看三种文章来源：仓库历史文章、D1 后台文章和 research 调研文章，并按各自流程编辑。', note: '来源说明 + 列表' },
              { href: '/admin/articles/research-import', label: '审批调研', icon: 'approval', desc: '核对 GitHub 上的调研正文，审批发布或撤回。', note: 'Git 正本核对后写入线上' },
            ],
          },
        ],
      },
      {
        href: '/admin/distribution',
        label: '内容分发',
        shortLabel: '分发',
        icon: 'distribution',
        desc: '搜索收录与分享短链',
        hubDescription: '检查搜索收录，管理分享短链。多平台发稿请前往自动化中心。',
        eyebrow: '内容如何被找到',
        flow: ['检查收录', '管理短链'],
        activePaths: ['/admin/seo', '/admin/short-links'],
        sections: [
          {
            id: 'channels',
            label: '触达渠道',
            desc: '搜索收录和分享短链。',
            items: [
              { href: '/admin/seo', label: 'SEO / GEO 管理', icon: 'seo', desc: '维护索引、结构化数据、AI 检索入口与引用治理。', note: 'SEO · GEO' },
              { href: '/admin/short-links', label: '短链管理', icon: 'share', desc: '管理内容分享短链、访问映射与点击统计。' },
            ],
          },
        ],
      },
      {
        href: '/admin/operations',
        label: '内容运营',
        shortLabel: '运营',
        icon: 'analytics',
        badgeKey: 'users',
        desc: '别人使用本站时的账号、权益、访问与经营转化',
        hubDescription: '别人来读、用和互动本站：账号与权益、访问数据、内容组织、经营转化。',
        eyebrow: '别人来读我的',
        flow: ['账号与权益', '看数据与经营', '治理内容'],
        activePaths: ['/admin/users', '/admin/access/grants', '/admin/points', '/admin/rewards', '/admin/nav', '/admin/content-weekly', '/admin/business', '/admin/pay', '/admin/content-taxonomy', '/admin/recommendations', '/admin/festival-banners', '/admin/archives', '/admin/content-maintenance'],
        sections: [
          {
            id: 'identity',
            label: '账号与授权',
            items: [
              { href: '/admin/users', label: '账号与身份', icon: 'identity' },
              { href: '/admin/access/grants', label: '授权管理', icon: 'integrations' },
            ],
          },
          {
            id: 'entitlements',
            label: '权益与可见性',
            items: [
              { href: '/admin/points', label: '燃币与权益', icon: 'ranbi' },
              { href: '/admin/rewards', label: '签到礼物', icon: 'gift', desc: '管理礼物库存、燃币兑换和实物履约。' },
              { href: '/admin/nav', label: '菜单可见性', icon: 'nav' },
            ],
          },
          {
            id: 'analytics',
            label: '数据分析',
            desc: '按时间窗查看访问、阅读、来源和互动。',
            items: [
              { href: '/admin/content-weekly', label: '数据统计', icon: 'statistics', desc: '集中查看站点访问、有效阅读与边缘流量，并按统一时间窗对照统计差异。' },
            ],
          },
          {
            id: 'business',
            label: '经营转化',
            desc: '业务现状、转化漏斗、经营研判与支付交付。',
            items: [
              { href: '/admin/business/status', label: '业务现状', icon: 'business', desc: '自动汇总业务与收款现状。' },
              { href: '/admin/business/funnel', label: '转化漏斗', icon: 'funnel', desc: '阅读到付费的覆盖与订单转化。' },
              { href: '/admin/business/strategy', label: '经营研判', icon: 'compass', desc: '当前判断、证据与推进顺序。' },
              { href: '/admin/pay', label: '支付与交付', icon: 'payment', desc: '订单、内容定价和图书发货。' },
            ],
          },
          {
            id: 'governance',
            label: '组织治理',
            desc: '维护分类边界和首页呈现规则，避免内容组织与推荐策略分散。',
            items: [
              { href: '/admin/content-taxonomy', label: '分类管理', icon: 'taxonomy', desc: '维护分类定义，查看主题分布与待治理内容，持续校正分类边界。', note: '稳定 ID + 主题定义 + 分类审计' },
              { href: '/admin/recommendations', label: '推荐管理', icon: 'recommend', desc: '配置首页推荐来源、内容权重、换一批策略与人工置顶。', note: '规则保存后无需重新构建' },
              { href: '/admin/festival-banners', label: '节日横幅', icon: 'banner', desc: '配置首页节日提示、展示排期和跨年份复用。', note: '按时间自动启停' },
            ],
          },
          {
            id: 'assets',
            label: '资源与归档',
            desc: '维护可复用内容资产，并记录已经下线的页面与保留入口。',
            items: [
              { href: '/admin/archives', label: '存档管理', icon: 'archive', desc: '记录活动页面下线范围、历史入口与保留资产。' },
              { href: '/admin/content-maintenance', label: '内容下架', icon: 'contentMaintenance', desc: '维护下架内容：显示「信息维护更新中」，支持多选下架、批量恢复与定时上架。' },
            ],
          },
        ],
      },
      {
        href: '/admin/consumption',
        label: '内容消费',
        shortLabel: '消费',
        icon: 'consumption',
        desc: '抓取外部内容，并在其他平台点赞、回复和使用智能体',
        hubDescription: '我去读别人的：抓取已登记的外部订阅，在其他平台点赞、回复、关注，以及使用互动智能体。',
        eyebrow: '我去读别人的',
        flow: ['抓取外部内容', '使用智能体', '点赞与互动'],
        activePaths: ['/admin/rss-feeds', '/admin/community-actions', '/admin/morning-greeting', '/admin/x-replies'],
        sections: [
          {
            id: 'ingest',
            label: '外部内容',
            desc: '登记并抓取其他平台的订阅源，供阅读入口使用。',
            items: [
              {
                href: '/admin/rss-feeds',
                label: '外部订阅',
                icon: 'rss',
                desc: '登记其他站点的 RSS 并定时抓取更新。本站 feed 被请求的次数也在这一页。',
                note: '定时抓取已登记的源',
              },
            ],
          },
          {
            id: 'outbound',
            label: '平台互动',
            desc: '在 X 等平台使用互动智能体，完成点赞、回复和关注。',
            items: [
              {
                href: '/admin/community-actions',
                label: '社区动作',
                icon: 'community',
                desc: '按浏览器插件和纯云端两种方式，在 X、小红书、掘金点赞、回复和使用互动智能体。',
                note: '插件回执 / 云端发布与回复',
                activePaths: ['/admin/morning-greeting', '/admin/x-replies'],
              },
            ],
          },
        ],
      },
      {
        href: '/admin/automation',
        label: '自动化中心',
        shortLabel: '自动化',
        icon: 'automation',
        desc: '采集、创作、分发、运营与运行监控',
        hubDescription: '查看采集结果、复核研究稿、安排多平台发布，或从运行记录排查失败原因。',
        eyebrow: '任务与执行结果',
        flow: ['采集', '创作', '分发', '运营', '监控'],
        activePaths: ['/admin/daily-writing', '/admin/frontend-weekly', '/admin/tony-scrape', '/admin/a-share-research', '/admin/crypto-research', '/admin/article-distribution', '/admin/operation-tasks', '/admin/engagement-bots', '/admin/ops', '/admin/logs'],
        sections: [
          {
            id: 'overview',
            label: '任务总览',
            desc: '按执行环境、调度状态和审核要求查找任务。',
            items: [
              { href: '/admin/ops', label: '任务台账', icon: 'taskCenter', desc: '查看云端与本地任务的执行方式、排期和产物。' },
            ],
          },
          {
            id: 'capture',
            label: '自动采集',
            desc: '核对本机插件导出的采集任务。',
            items: [
              { href: '/admin/tony-scrape', label: '东尼抓取', icon: 'tonyScrape', desc: '按任务查看采集范围、完成时间和资料入口。', note: '只记任务，不存金额' },
            ],
          },
          {
            id: 'creation',
            label: '自动创作',
            desc: '查看每日生文计划、复核研究稿，核对前端周刊同步结果。',
            items: [
              { href: '/admin/a-share-research', label: 'A 股研究', icon: 'aShareResearch', desc: '每日选题、联网检索草稿、复核窗口、自动发布与运行日志。' },
              { href: '/admin/crypto-research', label: '加密资产研究', icon: 'crypto', desc: '按市值每天一个币种，覆盖背景、技术、代币经济、治理、安全与监管。', note: '每天 01:30' },
              { href: '/admin/daily-writing', label: '每日生文', icon: 'dailyWriting', desc: 'Grokbot 在云端生成转译、人物、公司观察、社会观察、资源整理或推荐，每类 2 篇。', note: '北京时间每天 10:00 · 共 10 篇' },
              { href: '/admin/frontend-weekly', label: '前端周刊', icon: 'weeklyTranslation', desc: '查看周刊同步记录、中文标题和摘要的生成流程，打开已发布的周刊。', note: '北京时间周一 07:00 同步 · 周四 07:00 补检' },
            ],
          },
          {
            id: 'distribution',
            label: '自动分发',
            desc: '安排多平台发稿并查看发布结果。',
            items: [
              { href: '/admin/article-distribution', label: '内容分发', icon: 'distributionAgent', desc: '长文（文章/调研）与观点帖（灵感/舆情/RSS）分发任务；建任务、任务台与平台手册分栏。', note: '建任务 · 任务台 · 手册' },
              { href: '/admin/community-actions?tab=x-publish', label: 'X 自动发布', icon: 'morningGreeting', desc: '查看云端定时发布的短帖和长文章。' },
            ],
          },
          {
            id: 'operations',
            label: '自动运营',
            desc: '查看智能体操作，管理站内点赞和评论。',
            items: [
              { href: '/admin/operation-tasks', label: '运营任务', icon: 'operationTasks', desc: '查看 T3 与 Grokbot 做过的现场操作及处理结果。', note: '窗口 · 页签 · 插件' },
              { href: '/admin/engagement-bots', label: '站内互动', icon: 'engagement', desc: '管理人设、每日随机点赞、DeepSeek 评论与运行记录。', note: '每天 10:23' },
            ],
          },
          {
            id: 'monitoring',
            label: '运行监控',
            desc: '排查执行异常，核对模型用量。',
            items: [
              { href: '/admin/ops?tab=runs', label: '运行记录', icon: 'runHistory', desc: '查看最近执行结果和失败原因。' },
              { href: '/admin/ops?tab=calls', label: '模型调用', icon: 'modelCalls', desc: '按服务商和来源查看调用记录与用量。' },
            ],
          },
        ],
      },
      {
        href: '/admin/projects',
        label: '站点维护',
        shortLabel: '维护',
        icon: 'portfolio',
        desc: '规划交付、现场运行与检查验证',
        hubDescription: '工程交付、数据存储、站点运行和检查记录。',
        eyebrow: '站点怎么运转',
        flow: ['规划交付', '数据存储', '现场运行', '检查验证'],
        activePaths: ['/admin/planning', '/admin/portfolio', '/admin/site-dev', '/admin/subsites', '/admin/integrations', '/admin/deepseek-tasks', '/admin/site-status', '/admin/settings', '/admin/db', '/admin/r2', '/admin/supabase', '/admin/site-health', '/admin/autopilot-scans', '/admin/security-self-check', '/admin/reverse-lab', '/admin/blogger-eye', '/admin/ai-workspace'],
        sections: [
          {
            id: 'delivery',
            label: '规划与交付',
            desc: '从项目组合进入代码交付。',
            items: [
              { href: '/admin/planning', label: '项目管理', icon: 'planning', desc: '管理项目组合、规划待办、路线图、执行历史与 AI 分派。' },
              { href: '/admin/site-dev', label: '开发发布', icon: 'siteDev', desc: '绑定项目来源，同步 GitHub Issue、PR 与 npm 版本。' },
            ],
          },
          {
            id: 'sites',
            label: '站点与配置',
            desc: '维护子域归属和运行配置。',
            items: [
              { href: '/admin/subsites', label: '二级站点', icon: 'subsites', desc: '维护子域站点、部署归属和服务依赖关系。' },
              { href: '/admin/settings', label: '配置中心', icon: 'settings', desc: '管理站点功能开关、第三方服务、模型密钥、凭证与 Webhook。' },
            ],
          },
          {
            id: 'storage',
            label: '数据存储',
            desc: '检查 D1、R2 桶和 Supabase 表。',
            items: [
              { href: '/admin/db', label: '数据库管理', icon: 'database', desc: '查看 D1 连接状态、表目录和按需表体检。' },
              { href: '/admin/r2', label: '对象存储', icon: 'objectStorage', desc: '查看五个 R2 桶是否绑定，并按桶列出对象键、大小和上传时间。', note: '不下载对象正文' },
              { href: '/admin/supabase', label: 'Supabase', icon: 'supabaseAdmin', desc: '查看 Auth 健康、公开表目录和抽样行。', note: '密钥只留在服务端' },
            ],
          },
          {
            id: 'runtime',
            label: '现场运行',
            desc: '看站点现在是否可用，发布故障公告，并核对当日额度。',
            items: [
              { href: '/admin/site-health?tab=exceptions', matchPath: '/admin/site-health', tab: 'exceptions', label: '异常监控', icon: 'audit', desc: '查看已送达的自动化告警，以及各条链路会不会写进消息中心。' },
              { href: '/admin/site-health?tab=probe', matchPath: '/admin/site-health', tab: 'probe', label: '可用性探测', icon: 'eye', desc: '手动探测目标站点，查看状态、耗时和地区检查记录。' },
              { href: '/admin/site-health?tab=mac-guard', matchPath: '/admin/site-health', tab: 'mac-guard', label: 'Mac 守护', icon: 'ops', desc: '查看办公室 Mac 的 T3 后端、远程隧道、巡检覆盖和恢复请求。' },
              { href: '/admin/site-health?tab=incidents', matchPath: '/admin/site-health', tab: 'incidents', label: '故障公告', icon: 'logs', desc: '发布维护或故障状态。公告存在独立存储里，数据库异常时公开页仍能读到。' },
              { href: '/admin/site-health?tab=usage', matchPath: '/admin/site-health', tab: 'usage', label: '用量监控', icon: 'usage', desc: '按 UTC 日查看 Workers 调用、D1 读写和免费额度预警。' },
            ],
          },
          {
            id: 'reviews',
            label: '检查与验证',
            desc: '核对质量、安全和公开前检查的结论，并做与生产隔离的授权验证。',
            items: [
              { href: '/admin/site-health?tab=audit', matchPath: '/admin/site-health', tab: 'audit', label: '站点体检', icon: 'healthCheck', desc: '流量、错误率、缓存和数据库负载的只读记录。' },
              { href: '/admin/autopilot-scans', label: '巡检看板', icon: 'todo', desc: '查看每周 Autopilot 安全与性能巡检，区分可做、搁置和已关闭的重复 Issue。' },
              { href: '/admin/security-self-check', label: '安全自查', icon: 'securityCheck', desc: '外部攻击面审计、上传下载链路与仓库公开前的涉密检查。' },
              { href: '/admin/reverse-lab', label: '逆向测试', icon: 'reverseLab', desc: '在自有或明确授权样本上进行静态分析与最小动态验证。' },
            ],
          },
        ],
      },
      {
        href: '/admin/personal',
        label: '个人空间',
        shortLabel: '个人',
        icon: 'life',
        desc: '个人画像、工作汇报、私密分析与私有资产',
        hubDescription: '查找工作汇报、门户资料、个人画像、信息金库、专利和私有资产。',
        eyebrow: '只给站长自己',
        flow: ['个人密文', '私密分析', '知识产权', '私有资产'],
        activePaths: ['/admin/personal-profile', '/admin/contract-renewal', '/admin/soft-sticker', '/admin/self-regulation', '/admin/person-strawberry', '/admin/share', '/admin/information', '/admin/private-data/documents', '/admin/nsfw', '/admin/bookmark-nav', '/admin/domains', '/admin/ai-subscriptions', '/admin/stock-analysis', '/admin/wallpapers', '/admin/patents'],
        sections: [
          {
            id: 'vaults',
            label: '个人密文',
            items: [
              { href: '/admin/personal-profile', label: '个人画像', icon: 'personProfile' },
              { href: '/admin/contract-renewal', label: '工作汇报', icon: 'briefing' },
              { href: '/admin/contract-renewal/payroll', label: '薪资走势', icon: 'payrollTrend', desc: '从私有台账看月薪走势、年度对照和画面汇总差额。' },
              { href: '/admin/personal/protal-resources', label: 'Protal资源抓取', icon: 'documents', desc: '查中国移动站内资料、流程手册和 NAS 归档位置。' },
              { href: '/admin/information', label: '信息金库', icon: 'information' },
              { href: '/admin/soft-sticker', label: '软贴空间', icon: 'flower' },
            ],
          },
          {
            id: 'analysis',
            label: '私密分析',
            items: [{ href: '/admin/stock-analysis', label: '交易分析', icon: 'trading' }],
          },
          {
            id: 'intellectual-property',
            label: '知识产权',
            items: [
              { href: '/admin/patents', label: '专利管理', icon: 'patent', desc: '个人专利、技术交底书与优质专利参考库，后续智能体生成与迭代的统一台账。' },
            ],
          },
          {
            id: 'private-assets',
            label: '私有资产',
            items: [
              { href: '/admin/nsfw', label: '私密媒体', icon: 'nsfw' },
              { href: '/admin/bookmark-nav', label: '书签导航', icon: 'bookmark' },
              { href: '/admin/domains', label: '域名管理', icon: 'domain', desc: '阿里云域名资产台账：用途、持有人、注册到期、DNS 托管与续费跟进。' },
              { href: '/admin/ai-subscriptions', label: '模型订阅', icon: 'aiSubscriptions', desc: '按折合人民币查看订阅月费、账期和预付余额，原币留档。' },
              { href: '/admin/wallpapers', label: '壁纸资源', icon: 'wallpaper', desc: '上传和维护公开壁纸画廊使用的 R2 资源。' },
            ],
          },
        ],
      },
    ],
  },
]

/**
 * 规划中模块：只占位、不创建路由（避免 404）。
 * 以后填功能时，把条目从这里移到对应分组的 items 并加上路由即可。
 */
export const ADMIN_PLANNED = []

/** 拍平后的控制台清单（不含总览）——兼容旧消费者与遍历需求 */
export const ADMIN_CONSOLE_ITEMS = ADMIN_NAV_GROUPS.filter((group) => group.id !== 'overview').flatMap(
  (group) => group.items
)

/** 含总览的完整导航项（拍平）——供面包屑 / active 匹配用 */
export const ADMIN_NAV_ITEMS = ADMIN_NAV_GROUPS.flatMap((group) => group.items)

/** 二级入口清单——供当前页标题优先匹配具体功能。 */
export const ADMIN_NAV_CHILD_ITEMS = ADMIN_NAV_ITEMS.flatMap((item) =>
  (item.sections || []).flatMap((section) => section.items || [])
)

export function getAdminWorkspace(href) {
  return ADMIN_CONSOLE_ITEMS.find((item) => item.href === href) || null
}

export function listWorkspaceChildren(item) {
  return (item?.sections || []).flatMap((section) => section.items || [])
}

/** 一级工作台入口页与侧栏共用同一套分组，避免两边各自维护一份名单。 */
export function getWorkspaceHubProps(href) {
  const item = getAdminWorkspace(href)
  if (!item) return { title: '', description: '', sections: [] }
  return {
    title: item.label,
    description: item.hubDescription || item.desc || '',
    eyebrow: item.eyebrow,
    flow: item.flow,
    sections: (item.sections || []).map((section) => ({
      title: section.label,
      description: section.desc,
      items: (section.items || []).map((entry) => ({
        href: entry.href,
        title: entry.label,
        description: entry.desc,
        icon: entry.icon,
        note: entry.note,
      })),
    })),
  }
}

const SITE_HEALTH_TABS = new Set(['exceptions', 'probe', 'mac-guard', 'incidents', 'usage', 'audit'])
export const SITE_HEALTH_DEFAULT_TAB = 'exceptions'

/** `/admin/site-health` 的视图参数。未知或空 tab 落在异常监控，和页面默认视图一致。 */
export function siteHealthTabFromSearch(search = '') {
  const raw = String(search || '')
  const query = raw.includes('?') ? raw.slice(raw.indexOf('?') + 1) : raw.replace(/^\?/, '')
  const value = new URLSearchParams(query).get('tab') || ''
  return SITE_HEALTH_TABS.has(value) ? value : SITE_HEALTH_DEFAULT_TAB
}

/** 现场运行和检查记录的页内切换。授权实验留在侧栏，不进这组胶囊。 */
const OPERATIONS_DIRECTORY_HIDDEN = new Set(['/admin/reverse-lab'])

export function listOperationsDirectory() {
  const workspace = getAdminWorkspace('/admin/projects')
  return ['runtime', 'reviews']
    .map((id) => (workspace?.sections || []).find((section) => section.id === id))
    .filter(Boolean)
    .map((section) => ({
      ...section,
      ...(section.id === 'reviews'
        ? {
            label: '检查记录',
            desc: '质量、安全和公开前检查留下的结论。这里只核对记录。',
          }
        : {}),
      items: (section.items || []).filter((item) => !OPERATIONS_DIRECTORY_HIDDEN.has(item.href)),
    }))
}

export function findOperationsEntry(href) {
  return listOperationsDirectory().flatMap((section) => section.items).find((item) => item.href === href) || null
}

function adminChildPath(item) {
  return item.matchPath || String(item.href || '').split('?')[0]
}

export function normalizeOpsTaskId(value) {
  const id = String(value || '').trim()
  return id === 'frontend-weekly-medium-translate' ? 'frontend-weekly-sync' : id
}

/** 命中多个子入口时取路径更长的那条，避免 /admin/articles 盖住其下的审批页。 */
export function resolveActiveAdminChild(pathname, search = '') {
  const path = pathname || '/admin'
  const onSiteHealth = path === '/admin/site-health' || path.startsWith('/admin/site-health/')
  const params = new URLSearchParams(String(search).split('?').pop())
  if (onSiteHealth) params.set('tab', siteHealthTabFromSearch(search))
  if (path === '/admin/community-actions' && params.get('tab') === 'cloud' && (!params.get('panel') || params.get('panel') === 'x-publish')) {
    params.set('tab', 'x-publish')
  }
  return ADMIN_NAV_CHILD_ITEMS.reduce((best, item) => {
    const target = adminChildPath(item)
    if (!isActiveAdminPath(path, target, item.activePaths)) return best
    // 同一路径优先匹配指定页签或任务，其他查询参数（如筛选条件）不影响归属。
    const query = item.href.split('?')[1]
    if (query) {
      for (const [key, value] of new URLSearchParams(query)) {
        if (params.get(key) !== value) return best
      }
      return item
    }
    if (best?.href.includes('?')) return best
    if (!best) return item
    const bestTarget = adminChildPath(best)
    const bestLength = Math.max(
      bestTarget.length,
      ...(best.activePaths || []).map((entry) => entry.length),
    )
    const nextLength = Math.max(
      target.length,
      ...(item.activePaths || []).map((entry) => entry.length),
    )
    return nextLength > bestLength ? item : best
  }, null)
}

/** 返回页面所在的工作区与具体入口；顶栏和侧栏共享同一套层级解析。 */
export function resolveAdminTrail(pathname, search = '') {
  const path = pathname || '/admin'
  const child = resolveActiveAdminChild(path, search)
  if (child) {
    const parent = ADMIN_NAV_ITEMS.find((item) =>
      (item.sections || []).some((section) => (section.items || []).includes(child))
    )
    return parent ? [parent, child] : [child]
  }

  const parent = ADMIN_NAV_ITEMS.find((item) =>
    isActiveAdminPath(path, item.href, item.activePaths)
  )
  return parent ? [parent] : [ADMIN_NAV_ITEMS[0]]
}

/** 主站私有工具：Dashboard 聚合入口，不迁入 admin 子域 */
export const ADMIN_PRIVATE_TOOL_LINKS = []

export function isAdminHostPathAllowed(pathname) {
  return ADMIN_HOST_ALLOW_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )
}

/** active 路径匹配：/admin 仅精确命中，其余允许子路径 */
export function isActiveAdminPath(pathname, href, activePaths = []) {
  const candidates = [href, ...(activePaths || [])]
  return candidates.some((candidate) => {
    if (candidate === '/admin') return pathname === '/admin'
    return pathname === candidate || pathname.startsWith(`${candidate}/`)
  })
}

/** 由当前路径解析出命中的导航项（找不到回落到总览） */
export function resolveActiveAdminItem(pathname, search = '') {
  const trail = resolveAdminTrail(pathname, search)
  return trail[trail.length - 1]
}

const REVERT_DRAFT_ORIGINS = new Set(['https://2aran.com', 'https://www.2aran.com'])

/** 公开站站长菜单调用后台草稿接口时，只给这两个来源回写 CORS。 */
export function revertDraftCorsOrigin(origin) {
  return REVERT_DRAFT_ORIGINS.has(origin) ? origin : ''
}

export function isRevertDraftApi(pathname, method) {
  if (pathname === '/api/admin/research-documents') return method === 'POST' || method === 'OPTIONS'
  if (/^\/api\/admin\/articles\/[^/]+$/.test(pathname)) return method === 'GET' || method === 'PUT' || method === 'OPTIONS'
  return false
}

export function revertDraftCorsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    Vary: 'Origin',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
  }
}

export function revertDraftPreflightResponse(requestOrigin) {
  const origin = revertDraftCorsOrigin(requestOrigin)
  return new Response(null, {
    status: origin ? 204 : 403,
    headers: origin ? revertDraftCorsHeaders(origin) : { Vary: 'Origin' },
  })
}
