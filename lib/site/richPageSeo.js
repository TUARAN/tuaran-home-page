import { ENGINEERING_WORKS } from './engineeringWorks'
import { buildArticleOgUrl } from '../article/articleOg'

export const SITE_URL = 'https://2aran.com'

const AUTHOR_NAME = '涂阿燃 / Tuaran'
const AUTHOR_URL = `${SITE_URL}/about`
const TWITTER_HANDLE = '@Anthony404'

const SEO_OVERRIDES = {
  'claude-relay-market': {
    metadataTitle: 'Claude 中转市场全景｜119 家渠道分类、比价与选型',
    description: '119 家 Claude 中转渠道公开信息汇总：官方与云、合规聚合、官转直连、号池低价、逆向高危、包月制、免费公益站、合租镜像与检测工具；支持分类筛选、搜索与风险着色，比价换算器把「官方美元价 × 内部倍率 × 充值汇率」折算成同一口径，并给出按场景选型与资金安全检查。',
    ogTitle: '同一个 Claude，报价能差 20 倍',
    ogDescription: '119 家中转渠道放进同一张表：按货源分类筛选、换算真实 ¥/百万 token、按场景选档，附充值前核查清单与验真四招。',
    keywords: ['Claude 中转', 'Claude API 中转站', 'Claude Code 中转', 'API 倍率', '大模型网关', 'OpenRouter', '公益站', 'API 比价', 'Claude 合租'],
    schemaType: 'Dataset',
    ogType: 'website',
    about: ['Claude 中转', 'API 网关', '模型比价', '渠道货源分层'],
  },
  'global-market-map': {
    metadataTitle: '全球市场每天成交多少钱？股票、外汇、期货、永续与期权交互地图',
    description: '交互比较全球外汇、利率衍生品、股票、美国国债、加密现货、永续合约和期权的日成交量级；按现货/衍生品筛选，切换线性与对数比例，并钻取 NYSE、Nasdaq、上交所、深交所等股票成交场所。',
    ogTitle: '一天之内，全球市场有多少钱在转手？',
    ogDescription: '从 17.4 万亿美元利率衍生品，到 1 亿美元级股票永续：可筛选、可比较、可钻取的全球交易市场数量级地图。',
    keywords: ['全球市场成交额', '股票交易所成交量', '外汇交易量', '永续合约成交量', '期货成交额', '期权成交量', '加密现货', 'NYSE', 'Nasdaq', '上交所', '深交所'],
    schemaType: 'Dataset',
    ogType: 'website',
    about: ['全球金融市场', '市场成交额', '股票交易场所', '衍生品', '加密货币'],
  },
  'industry-classification': {
    metadataTitle: '行业到底怎么分？中国20个门类与国际分类交互地图',
    description: '交互比较中国 GB/T 4754、联合国 ISIC、欧盟 NACE、北美 NAICS 与 GICS；搜索中国20个行业门类，并用主要活动判定器理解一家企业如何归类。',
    ogTitle: '行业到底怎么分？五套标准放在一张地图里',
    ogDescription: '中国20个门类、1382个小类；联合国22个Section；还有NAICS与GICS。可搜索、可切换、可计算。',
    keywords: ['行业分类', '国民经济行业分类', 'GB/T 4754', '中国20个行业', 'ISIC', 'NACE', 'NAICS', 'GICS', '三次产业'],
    schemaType: 'WebApplication',
    ogType: 'website',
    about: ['行业分类', '国民经济行业分类', '国际标准行业分类', '主要经济活动'],
  },
  zhuangyuan: {
    metadataTitle: '中国历代状元｜科年、殿试原文、释义与相关资源',
    description: '历代状元资源页：说明解元、会元、状元如何产生，给出唐至清可核对的状元档案，收录文天祥殿试对策与杨慎《临江仙》的原文和释义，并分开处理名次争议与末科传闻。',
    ogTitle: '历代状元：先看科年，再读原文',
    ogDescription: '16 份档案、殿试对策原文与释义、明清人数口径，以及登科录和正史入口。',
    twitterDescription: '状元是殿试第一。科年、原文、释义和不能直接相加的各朝人数。',
    keywords: ['状元', '科举', '殿试', '三元', '文天祥', '商辂', '杨慎', '张謇', '刘春霖', '登科录'],
    schemaType: 'Article',
    image: { url: '/images/zhuangyuan/zhangjian.jpg', width: 945, height: 1192, alt: '光绪二十年状元张謇肖像' },
    about: ['科举', '状元', '殿试对策', '中国古代选官'],
  },
  'ming-emperors': {
    metadataTitle: '明朝十六帝｜276 年皇权时间线、对比表与野史辨析',
    description: '明朝十六帝交互历史图谱：从洪武到崇祯，查看在位时间、继承方式、功业与代价，横向对比四位皇帝，并区分正史事实、后世推测和未证传闻。',
    ogTitle: '一条时间线，看完明朝十六帝',
    ogDescription: '16 位皇帝、17 次登基、276 年国祚：时间线、对比表、帝王档案、配图与野史证据分层。',
    twitterDescription: '从洪武到崇祯：时间线、四帝对比、史实与传闻，一页看完明朝十六帝。',
    keywords: ['明朝十六帝', '明朝皇帝顺序', '明朝历史', '朱元璋', '朱棣', '万历', '崇祯', '明朝时间线', '中国历史'],
    schemaType: 'Article',
    image: { url: '/images/ming-emperors/palace.jpg', width: 1920, height: 2948, alt: '明朝十六帝交互历史图谱题图：《北京宫城图轴》' },
    about: ['明朝', '明朝皇帝', '中国政治史', '明代制度', '历史传闻辨析'],
  },
  quiz: {
    metadataTitle: '2026 年党建知识题库｜学习与考试',
    description: '100 道党建知识单选题与 1 道入党誓词填空题，支持学习模式与计时考试模式。',
    keywords: ['党建知识', '题库', '学习模式', '考试模式'],
    schemaType: 'WebApplication',
    ogType: 'website',
  },
  'adsense-content-check': {
    metadataTitle: 'AdSense 内容质量自检｜低价值内容整改清单',
    description: '将 Google AdSense 最低内容、原创内容、用户体验、内容贫乏和搜索垃圾政策转换为可交互的站点自检表。',
    ogTitle: 'AdSense 低价值内容：逐项检查，别再猜字数',
    ogDescription: '24 项自检、6 类风险、一张待整改清单。结果仅作站内检查，不预测 Google 审核结果。',
    keywords: ['AdSense 低价值内容', 'AdSense 审核', '内容贫乏', '原创内容', '网站质量自检', '用户体验'],
    schemaType: 'WebApplication',
    ogType: 'website',
    about: ['Google AdSense', '内容质量', '网站审核', '用户体验'],
  },
  'margin-account-313m-loss-investigation': {
    metadataTitle: '月亏3.13亿：一张同花顺两融截图背后的十亿级资金谜局',
    description: '核验2026年7月21日同花顺两融账户截图：复算指数、净资产、回本涨幅和融资敞口，区分行情真实、账户数据真实与账户身份真实，并追查相关游资传闻的证据边界。',
    ogTitle: '月亏3.13亿：十亿级两融账户是谁？',
    ogDescription: '9.23亿元隐含期初净资产、约两倍风险敞口，以及无法被截图证明的账户身份。',
    twitterDescription: '一张截图能证明行情，却不能证明账户主人。完整复算与证据分层。',
    keywords: ['同花顺两融', '月亏3.13亿', '融资融券', '游资', '账户截图', '净资产收益率', '财经调查', '龙虎榜'],
    image: { url: '/images/margin-account-313m-loss/screenshot.png', width: 552, height: 1200, alt: '2026年7月21日同花顺两融资产分析截图' },
    about: ['融资融券', 'A股', '证券账户截图', '游资传闻', '财经调查'],
  },
  'ai-agent-communications-industry-report': {
    metadataTitle: 'AI智能体通信行业报告：OpenClaw Channel、通信 Skill 与 Token 经济',
    description: '2026 AI 智能体通信行业研究：量化 OpenClaw 29 个 Channel、通信类 Skill 数量与下载、OpenClaw 用户代理指标、WorkBuddy、豆包、微信小微及 Token 消耗，并逐项解释数据定义、时间与来源。',
    ogTitle: 'AI 智能体通信能力行业报告 2026',
    ogDescription: 'Channel 抢入口，Skill 封装动作，Token 计量执行。所有关键数据均附定义、时间、来源与不可外推边界。',
    twitterDescription: 'OpenClaw Channel、通信 Skill、WorkBuddy、豆包、微信小微与 Token 经济的一页式数据研究。',
    keywords: ['AI 智能体通信', 'OpenClaw Channel', 'OpenClaw Skill', '通信 Skill', 'Agent Channel', 'Skill 市场规模', 'Skill 调用量', 'Token 消耗', 'WorkBuddy', '豆包月活', '微信小微', 'AI Agent 行业报告'],
    about: ['AI 智能体通信', 'OpenClaw', 'Agent Skill', 'Agent Channel', 'Token 经济'],
    image: { url: '/images/ai-agent-communications-industry-report/og.png', width: 1731, height: 909, alt: 'AI 智能体通信能力行业报告：Channel、Skill 与 Token' },
  },
  'x-platform-intelligence': {
    metadataTitle: 'X 值不值得做？中文科技创作者经营指南与数据事实',
    description: '面向中文科技创作者的 X（Twitter）经营指南：判断 X 在影响力、同行关系与业务转化中的角色，给出可执行的内容节奏，并核验用户规模、市场信号、平台风险与证据。',
    ogTitle: 'X 值不值得做？给中文科技创作者的结论版',
    ogDescription: '在 X 发现人、建立关系；在自有阵地沉淀内容、完成转化。经营判断、行动系统与证据边界一次讲清。',
    keywords: ['X 平台', 'Twitter 运营', 'X 创作者', '科技创作者', '个人品牌', 'X 用户数据', '内容经营', '社交媒体策略'],
    schemaType: 'Dataset',
    about: ['X', 'Twitter', '科技创作者', '内容经营', '创作者经济'],
  },
  'wisdom-frontier': {
    metadataTitle: '智慧边界｜全球顶级奖项与人类成就图谱',
    description: '覆盖自然科学、数学、计算机、工程、医学、设计、人文、艺术等 15 个领域的 33 项全球顶级奖项，认识代表人物、关键成就与持续学习路径。',
    ogDescription: '从 15 个领域、33 项全球顶级奖项出发，追踪那些拓展人类智慧边界的人与成就。',
    keywords: ['智慧边界', '全球顶级奖项', '诺贝尔奖', '图灵奖', '菲尔兹奖', '普利兹克奖', '科学家', '人类成就', '学习地图'],
    schemaType: 'CollectionPage',
    ogType: 'website',
  },
  'guoqi-guodan': {
    metadataTitle: '国企过单是什么意思？走单、空转贸易、融资性贸易全流程与风险详解',
    description: '深度拆解国企与民企“过单”的定义、三类交易场景、双方动机、四流核验、融资性贸易与空转走单风险，以及合规供应链业务的判断边界。',
    twitterDescription: '一页看懂“货、权、钱、票、险”：什么是正常供应链，什么可能是融资性贸易或空转走单。',
    keywords: ['过单是什么意思', '国企过单', '走单', '空转贸易', '融资性贸易', '国企贸易风险', '供应链贸易合规', '四流一致'],
    image: { url: '/images/guoqi-guodan/og.png', width: 1731, height: 909, alt: '国企“过单”是什么意思：走单、空转贸易、融资性贸易' },
    about: ['国企贸易合规', '融资性贸易', '空转贸易', '供应链业务'],
  },
  'global-ai-governance': {
    description: '从西方先发平台、联合国体系、全球南方到区域协作，横向比较 14 个 AI 治理组织、进程、战略与研究网络。',
  },
  'workbuddy-harness': {
    description: '从技术博主视角拆解 WorkBuddy Harness：九维 Agent 基础设施、HookRunner、记忆、安全、评测与多 Agent 编排，以及它真正解决的问题和当前边界。',
    ogDescription: '模型负责思考，Harness 负责让它有记忆、守规矩、能协作、可评测。',
    twitterDescription: '九维基础设施、运行引擎、评测闭环与工程边界，一页讲清。',
    keywords: ['WorkBuddy Harness', 'AI Agent', 'Harness Engineering', 'Hook Runner', 'Agent 评测', '多 Agent'],
  },
  'network-access-guide': {
    description: '红海 Pro、平行网、脉动云、火烧云、鱼云的当前状态、套餐、协议、节点、公开来源与购买风险横向研究。',
    ogTitle: '5 个网络加速服务：先看证据，再看价格',
    ogDescription: '红海 Pro、平行网、脉动云、火烧云、鱼云公开信息横向核验。',
    twitterDescription: '不做虚构测速，先分清当前状态、信息来源和购买风险。',
    keywords: ['红海 Pro', '平行网', '脉动云', '火烧云', '鱼云', 'SakanaCloud', '网络加速服务', '公开信息核验'],
    image: { url: '/images/network-access-guide/og.png', width: 1731, height: 909, alt: '5 个网络加速服务：先看证据，再看价格' },
  },
  'xiaomoli-dad-todo': {
    description: '好习惯，增强动线，让琐碎生活少点折磨。登录后按日勾选同一套清单，数据存服务器。',
    robots: { index: false, follow: false },
    schemaType: 'WebApplication',
    ogType: 'website',
  },
  eatwhat: {
    description: '帮你决定爸爸妈妈这一顿吃什么；小茉莉那边按 1 岁宝宝的口感单独维护一套清单。',
    schemaType: 'WebApplication',
    ogType: 'website',
  },
  'web-llm': {
    metadataTitle: '端侧大模型',
    description: '记录端侧大模型部署、本地推理运行时、浏览器 WebGPU、Ollama、移动端与边缘设备智能实践。',
    schemaType: 'WebApplication',
    ogType: 'website',
  },
  'skill-market-research': {
    description: '结合作者实践、公开资料与案例核验，分析 Codex / Claude / OpenClaw / ClawHub / GitHub / X 的 Skill 制作、上架、宣发与回流路径。',
    ogDescription: '一个 Skill 如何从文件变成互动专题：制作、上架、宣发、回流。',
  },
  'platform-framework-pairs': {
    metadataTitle: 'Anthropic × Bun + Cloudflare × VoidZero + Vercel × Next：三极割据，AI 公司直接下场抢 Web Runtime',
    description: '2025-12 Anthropic 收购 Bun + 2026-06 Cloudflare 收购 VoidZero + 2016 起 Vercel × Next：三极割据成形。AI 模型公司直接下场抢 runtime —— 这是新形态。10 节研报框架 + 11 组「平台 × 框架」配对可视化。',
  },
  'codex-reset': {
    metadataTitle: 'Codex 重置监控｜Tibo 额度重置与发卡日历',
    description: '按北京时间查看 Tibo 公开的 Codex 额度重置、重置卡发放与原帖。日历来自 AIHOT 公开接口，黄色为预告、绿色为已确认；不读取个人额度，也不猜测下一次重置。',
    ogTitle: 'Codex 什么时候重置？看 Tibo 的公开日历',
    ogDescription: '额度重置、重置卡发放和原帖放在同一张北京时间日历里。个人余额仍以 Codex 内显示为准。',
    keywords: ['Codex 重置', 'Tibo', 'thsottiaux', '重置卡', 'Codex 额度', 'AIHOT', 'OpenAI Codex'],
    schemaType: 'Dataset',
    ogType: 'website',
    about: ['OpenAI Codex', '额度重置', '重置卡', 'Tibo Sottiaux'],
  },
  'branch-evolution': {
    schemaType: 'Dataset',
    ogType: 'website',
    keywords: ['分支演进', '迭代速度', 'GitHub', '合并耗时', 'AI 协作'],
    about: ['Git 分支', 'PR 合并趋势', 'Issue 进度'],
  },
  'transit-overview': {
    metadataTitle: '中转服务总览｜档案、可用性监测、比价、众测与官方雷达',
    description: '镜像中转查公开快照：21 家核心完整档案、72 小时真实调用监测、模型报价比价、9 题公开众测、隔离 Bench 与 GPT/Claude/Gemini 外部雷达；分批加载，附数据来源与口径说明。',
    ogTitle: '中转站怎么选？先把监测快照摊开看',
    ogDescription: '核心档案、可用率、报价、众测、Bench 与官方雷达放在同一面板；数据来自中转查公开接口快照。',
    keywords: ['AI 中转', 'API 中转站', '模型比价', '可用性监测', '公开众测', '中转查'],
    schemaType: 'Dataset',
    ogType: 'website',
    about: ['AI API 中转', '模型监测', '公开数据集'],
  },
  'grok-status': {
    metadataTitle: 'Grok 状态监控｜xAI 官方故障与恢复日历',
    description: '按北京时间查看 status.x.ai 公布的 Grok API、grok.com 与 Grok Bot 故障、降级、维护与恢复；数据来自官方 RSS，不猜测下一次故障。',
    ogTitle: 'Grok 现在正常吗？看 xAI 官方状态日历',
    ogDescription: '官方状态更新、影响组件与恢复时间放在同一张北京时间日历里。',
    keywords: ['Grok 状态', 'xAI', 'status.x.ai', 'Grok Bot', 'grok.com', 'API 故障'],
    schemaType: 'Dataset',
    ogType: 'website',
    about: ['xAI', 'Grok', 'status.x.ai', '服务可用性'],
  },
  'whale-wallets': {
    metadataTitle: '公开巨鲸钱包：余额、24 小时变动与中本聪等公众归因',
    description: '查看带公开标签的 Bitcoin / Ethereum 大额地址，并标记公众看法：中本聪创世地址、Mt.Gox 被误传为中本聪、赵长鹏与币安托管、Vitalik、钱志敏扣押等。用 mempool.space 与公共 RPC 读取当前余额。',
    ogTitle: '这些巨鲸地址，公众说是中本聪还是交易所？',
    ogDescription: '每条大额地址附带浏览器标签和公众看法。中本聪的币散落在约 2.2 万个早期出块地址里，富豪榜头部多数是托管和扣押。',
    keywords: ['巨鲸钱包', '中本聪钱包', '比特币富豪榜', '以太坊巨鲸', '链上余额', 'mempool.space', '交易所冷钱包', '政府扣押比特币'],
    schemaType: 'Dataset',
    about: ['Bitcoin', 'Ethereum', '链上巨鲸', '中本聪', '交易所冷钱包', '公开区块链数据'],
  },
  'cancers-overview': {
    metadataTitle: '癌症全景 · 发病 / 死亡 / 生存 / 风险因子可视化',
    description: '10 种主要癌症的发病率、死亡率、5 年生存率、性别 / 年龄分布与关键风险因子，数据基于 GLOBOCAN 2022 与 US SEER；支持筛选与分享。本页为科普整理，不构成医学建议。',
  },
  'tang-ping-map': {
    description: '基于 Tang Ping Map 公开点位整理的低总价房源互动专题：按城市、省份、总价、面积、租金、租售比和地理分布筛选观察。',
    ogDescription: '121 个低总价房源点位的地图、筛选、排行和回本周期观察。数据源自 Tang Ping Map 公开页面。',
  },
  'x-mutual-aid-circle': {
    description: 'X互动圈在 X 上：从蓝 V 互关一周涨粉 1k 的实测观察出发，记录中文 X 小圈层如何靠真实表达、点赞评论和持续互动形成社交；圈子配套互关清理 Chrome 插件、发帖时段热力图、Tweepcred 评分、可见性检测和违规提示自查工具。',
    keywords: ['X互动圈', 'X 互帮互助群', 'Twitter 互助群', 'X 涨粉', 'X 早期互动', 'X 取消未回关 插件', 'X 发帖最佳时间', 'Tweepcred 评分', 'X ghostban 检测', 'X shadowban 检测', 'X 违规提示自查', 'Twitter 运营工具'],
  },
  'sun-moon-motion': {
    description: '个人富页面研究用的日月运行交互可视化：用日心视角探索太阳中心、地球公转与自转、月球绕地运行与月相变化。',
  },
  'ai-token-usage-research': {
    description: '用 0.1B、0.45B、10B、20B tokens/day 四个锚点，对照个人重度使用、极重度自报与 OpenClaw agent-heavy 工作流，拆解成本、可信度和 vibe coding 能力信号。',
  },
  'zhang-juzheng-book': {
    description: '《张居正：一个改革者的成事与代价》写作出版工程：主线、人物关系、关键事件、12 章目录、20 篇连载、写作方法、出版路径与 12 个月节奏。',
    keywords: ['涂阿燃', 'tuaran', '张居正', '万历新政', '历史写作', '写作出版', '考成法', '一条鞭法', '改革', '人物传记', 'Markdown 写作'],
  },
}

function absoluteUrl(value) {
  if (!value) return undefined
  return value.startsWith('http') ? value : `${SITE_URL}${value}`
}

function dateToIso(date) {
  if (!date) return undefined
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00+08:00` : date
}

export const RICH_PAGE_SEO = Object.freeze(Object.fromEntries(
  ENGINEERING_WORKS.map((work) => {
    const override = SEO_OVERRIDES[work.id] || {}
    return [work.id, Object.freeze({
      ...work,
      ...override,
      metadataTitle: override.metadataTitle || work.title,
      description: override.description || work.summary,
      canonical: work.href,
      url: `${SITE_URL}${work.href}`,
      publishedTime: override.publishedTime || dateToIso(work.date),
      modifiedTime:
        override.modifiedTime || dateToIso(work.updated) || override.publishedTime || dateToIso(work.date),
      modifiedDate: override.modifiedDate || work.updated || work.date,
      schemaType: override.schemaType || 'Article',
      robots: override.robots || (work.audience === 'owner'
        ? { index: false, follow: false, googleBot: { index: false, follow: false } }
        : undefined),
    })]
  }),
))

export function getRichPageSeo(pageId) {
  const page = RICH_PAGE_SEO[pageId]
  if (!page) throw new Error(`Unknown rich page SEO id: ${pageId}`)
  return page
}

export function createRichPageMetadata(pageId) {
  const page = getRichPageSeo(pageId)
  const ogTitle = page.ogTitle || page.metadataTitle
  const ogDescription = page.ogDescription || page.description
  const twitterTitle = page.twitterTitle || ogTitle
  const twitterDescription = page.twitterDescription || ogDescription
  const image = page.image || {
    url: buildArticleOgUrl({
      title: ogTitle,
      description: ogDescription,
      category: page.category || '专题',
      date: page.modifiedDate || page.date,
    }),
    width: 1200,
    height: 630,
    alt: `${ogTitle} 分享卡片`,
  }
  const openGraph = {
    type: page.ogType || 'article',
    siteName: '2aran.com',
    title: ogTitle,
    description: ogDescription,
    url: page.url,
    locale: 'zh_CN',
  }

  if (openGraph.type === 'article') {
    openGraph.publishedTime = page.publishedTime
    openGraph.modifiedTime = page.modifiedTime
    openGraph.authors = [AUTHOR_NAME]
  }

  openGraph.images = [image]

  return {
    title: page.metadataTitle,
    description: page.description,
    ...(page.keywords ? { keywords: page.keywords } : {}),
    alternates: { canonical: page.canonical },
    openGraph,
    twitter: {
      card: 'summary_large_image',
      title: twitterTitle,
      description: twitterDescription,
      creator: TWITTER_HANDLE,
      site: TWITTER_HANDLE,
      images: [image.url],
    },
    ...(page.robots ? { robots: page.robots } : {}),
  }
}

export function createRichPageJsonLd(pageId) {
  const page = getRichPageSeo(pageId)
  const image = absoluteUrl(page.image?.url)

  return {
    '@context': 'https://schema.org',
    '@type': page.schemaType,
    name: page.metadataTitle,
    headline: page.metadataTitle,
    description: page.description,
    url: page.url,
    mainEntityOfPage: page.url,
    inLanguage: 'zh-CN',
    datePublished: page.publishedTime,
    dateModified: page.modifiedTime,
    author: { '@type': 'Person', name: AUTHOR_NAME, url: AUTHOR_URL },
    publisher: { '@type': 'Person', name: AUTHOR_NAME, url: SITE_URL },
    ...(image ? { image } : {}),
    ...(page.keywords ? { keywords: page.keywords.join(', ') } : {}),
    ...(page.about ? { about: page.about } : {}),
  }
}

export function listRichPageSitemapEntries() {
  return Object.values(RICH_PAGE_SEO)
    .filter((page) => page.robots?.index !== false)
    .map((page) => ({
      url: page.url,
      lastModified: page.modifiedDate,
    }))
}

export function listRichPagePaths() {
  return Object.values(RICH_PAGE_SEO).map((page) => page.canonical)
}
