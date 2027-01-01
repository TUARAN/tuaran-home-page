import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import Link from 'next/link'
import XPage from '../../../(x)/x-workbench/XPage'
import Image from 'next/image'
import {
  IconArrowRight,
  IconBell,
  IconBolt,
  IconMessageCircle,
  IconRobot,
  IconShieldLock,
  IconSparkles,
  IconUsers,
} from '@tabler/icons-react'

import ArticleActionsDropdown from '../../components/ArticleActionsDropdown'
import ArticleFooterCta from '../../components/ArticleFooterCta'
import ContentPvBeacon from '../../components/ContentPvBeacon'
import DistributeContentButton from '../../components/DistributeContentButton'
import { WECHAT_CONTACT } from '../../../../lib/site/contactChannels'
import { getResourceDelivery } from '../../../../lib/content/resourceCatalog'
import SharePageButton from '../../components/SharePageButton'
import ExtensionDownloadButton from './ExtensionDownloadButton'

export const dynamic = 'force-static'

const RESOURCE_SLUG = 'x-reply-clipboard-extension'
const PUBLIC_PATH = '/extension'
const RESOURCE_URL = 'https://x.2aran.com/extension'
const DOWNLOAD_URL = '/api/resources/deliver?resourceKey=resource%3Ax-reply-clipboard-extension&file=extension-zip'
// 本地源码版本以 manifest 为准，与智能体手册一致；下载包版本以资源交付配置为准，打包前二者可以不同。
const SOURCE_VERSION = JSON.parse(readFileSync(join(process.cwd(), 'tools/x-reply-clipboard-extension/manifest.json'), 'utf8')).version
const DOWNLOAD_VERSION = getResourceDelivery('resource:x-reply-clipboard-extension', 'extension-zip')?.fileName?.match(/-v([\d.]+)\.zip$/)?.[1] || ''

const title = '大互动智能体 · 统一任务看板与账号策略'
const description =
  '在 Chrome 扩展里按感知、表态、对话、传播、连接、创作、收束查看任务。展开点赞、评论或关注等动作，比较 X、掘金、小红书和 CSDN 各账号的执行策略、冷却与结果。'
const shareText = '大互动智能体把跨平台的同类任务放在一起，按账号目标安排下一项。'

const VERSION_HISTORY = [
  {
    version: SOURCE_VERSION,
    title: 'v6.1.0 本地测试 · 七类动作统一看板',
    description: '插件、站长排班台与《大互动理论》共用七类动作。点赞、评论等任务按动作汇总，展开可对照各平台和账号的频率、策略与结果。签到补签单列。重新加载扩展并刷新站点页面后生效。尚未打包。',
    current: true,
  },
  {
    version: '6.0.0',
    title: 'v6.0.0 本地测试 · 按账号人设智能排班',
    description: 'X、掘金、小红书和 CSDN 的全部任务统一进入候选，包括以前未勾选的任务。按当前目标和账号定位调整优先级，总暂停、冷却、额度、风控与必要的人工确认仍生效。站长排班台汇总各账号的策略、分数和状态。更新后重新加载扩展并刷新页面。尚未打包。',
  },
  {
    version: '5.54.0',
    title: 'v5.54.0 本地测试 · 统一任务池',
    description: '看板汇总各平台任务，支持按平台、账号和动作筛选。每个浏览器配置文件共用一个执行位。',
  },
  {
    version: '5.53.6',
    title: 'v5.53.6 本地测试：个人简介统一为 Agent 工程师',
    description: '全站个人简介统一为 Agent 工程师 / Agent 工程，去掉旧职称缩写与旧产品写法；扩展内置账号默认人格同步改为 Agent 工程师 / Agent 工程，作者介绍第一行改为「涂阿燃 · Agent 工程师 · 技术作者 · 社区 KOL · 社会观察」。重新加载扩展后刷新已打开的页面。尚未打包。',
  },
  {
    version: '5.53.5',
    title: 'v5.53.5 本地测试：X 普通帖补网感与玩梗写法',
    description: '普通帖默认提示词先找反差、荒诞点、倒霉蛋、身份错位、价格数字或官方话术等梗点，再选择内心 OS、生活化类比、群聊吐槽、反问或阴阳、两句短评等写法；发帖形态轮换加入弹幕短评、拟人独白和离谱类比，强调玩梗不解释、不编事实，旧的默认提示词自动迁移。重新加载扩展后刷新已打开的 X 页面。尚未打包。',
  },
  {
    version: '5.53.4',
    title: 'v5.53.4 本地测试：修复过万粉账号资料与粉丝快照停止采集',
    description: 'X 账号超过一万粉后主页只显示 10.7K 这类缩写，回查插件改为按约数解析并标记 approximate，不再因为读不到完整整数而跳过整个资料与快照；工作台粉丝数和 7 日净增粉显示「约」及缩写说明，完整数字仍按精确值保存。需先应用 0178 迁移并重新加载扩展后刷新已打开的 X 页面。尚未打包。',
  },
  {
    version: '5.53.3',
    title: 'v5.53.3 本地测试：掘金沸点去掉摘要加点评的两段式',
    description: '掘金发布沸点不再固定“事实摘要 + 空行 + 点评/感慨”的两段式，按素材轮换一句短帖、一小段、两句等形态，正文约 12～100 字，短一点也可以。提示词禁止标题元叙述、整篇盘点式转述、摘要腔和“这画面挺有意思 / 一边是…一边是…”式对仗收尾；本地排版保留自然段落，不再强制拆段，并拦截“画面挺有意思”等套话。重新加载扩展后刷新已打开的掘金页面。尚未打包。',
  },
  {
    version: '5.53.2',
    title: 'v5.53.2 本地测试：X 普通帖去掉固定开头钩子和三段式',
    description: '普通帖不再自动前置固定开头钩子，也不再固定“钩子 + 事实段 + 金句/吐槽收尾”的三段式；按素材选择一句短帖、一小段、两句或最多两段等形态，允许更短。提示词禁止“不是 X，是 Y / 不是…而是…”假对比与为凑结构补句；本地排版保留模型原有段落和单句，不再把每个句子拆成一段。重新加载扩展后刷新已打开的 X 页面。尚未打包。',
  },
  {
    version: '5.53.1',
    title: 'v5.53.1 本地测试：掘金评论不再固定“一句判断，逗号再补一句”',
    description: '掘金首页文章和沸点评论改为按内容选择形式：可以只有几个字或一个短句，也可以是短反应、具体细节、口语回帖、直接判断或单句场景；不再强制补适用条件、影响或边界，也不固定先肯定再转折或补充。审核允许简短自然的回应，同时继续拦截复述、空泛、虚构、链接与互动钩子。重新加载扩展后刷新已打开的掘金页面。尚未打包。',
  },
  {
    version: '5.53.0',
    title: 'v5.53.0 本地测试：修复多平台任务循环失败与 X 任务页看门狗',
    description: '修复 CSDN 新版博客文章列表解析和掘金 Markdown 编辑器写入、保存调用，让群发与写文章草稿不再循环报错；X 执行页新增失联看门狗，探针失联时自动回首页并冷却任务，窗口缺失时后台重开首页，账号验证和登录页保持不动；站点看板排除旧版本离线实例，并单独统计账号验证、登录失效与普通离线。需应用 0175 迁移并重新加载扩展。尚未打包。',
  },
  {
    version: '5.52.2',
    title: 'v5.52.2 本地测试：补齐社区平台迁移并修复知乎资料与刷新',
    description: '补齐线上 D1 的 0174 社区回执迁移，设备表允许知乎、今日头条并让日计数触发器覆盖两个新平台；修复知乎账号资料显示 undefined，优先使用头部真实 /people/<token> 主页链接并丢弃 undefined/null 占位昵称；平台回执在资料变化时立即补报，不再被 24 小时节流挡住。重新加载扩展后刷新已打开的知乎、今日头条和 GitHub 页面。尚未打包。',
  },
  {
    version: '5.52.1',
    title: 'v5.52.1 本地测试：修复知乎、今日头条与 GitHub 账号心跳上报',
    description: '修复工作台多个平台没有账号上报：知乎从 #js-initialData 读取当前用户，并以头部头像与主页链接兜底，不再误取信息流作者；今日头条从头部账号链接、登录 cookie 与昵称识别当前账号；资讯流面板启动后对延迟加载的登录信息做短间隔重试并按两分钟续报心跳；GitHub 打开页面后发送心跳并补报资料。重新加载扩展后刷新已打开的知乎、今日头条和 GitHub 页面。尚未打包。',
  },
  {
    version: '5.52.0',
    title: 'v5.52.0 本地测试：新增知乎与今日头条平台',
    description: '大互动智能体新增知乎与今日头条两个平台，先支持点赞内容、评论内容、关注作者三项主要互动。点赞与评论约每 10 分钟一次、每天最多 10 次；关注约每 30 分钟一次、每天最多 5 人，频率与上限对齐掘金基础档。在对应网站右侧打开统一面板，看板可查看今日次数、剩余冷却与任务卡，评论由当前平台模型生成并审核，角色人格与记忆按平台和账号保存；社区回执、模型与邀请码设置和大互动智能体工作台同步支持。重新加载扩展后刷新已打开的知乎、今日头条页面。尚未打包。',
  },
  {
    version: '5.51.0',
    title: 'v5.51.0 本地测试：X 新增搜索互关任务卡',
    description: 'X 关注管理新增「搜索互关」任务卡，默认纳入排班。任务打开 X 搜索 #互关 标签推文的结果页，从推文作者里找未关注账号，逐个打开资料页点击关注并核对；每轮最多关注 15 人，跳过自己、已关注、重复或结果不明的账号，达到上限或列表看完后交回执行页签。与回关粉丝、关注候选共用每天 300 目标、400 上限和 30 分钟共享关注冷却。重新加载扩展后刷新已打开的 X 页面。尚未打包。',
  },
  {
    version: '5.50.0',
    title: 'v5.50.0 本地测试：各平台「我的」只留操作，说明移到大互动理论',
    description: '各平台「我的」只保留账号、角色人格与记忆、模型和必要操作项，说明文案统一移回《大互动理论》，卡片只保留引用跳转。CSDN 群发文案不再在「我的」展示或编辑，默认模板与群发规则写进 CSDN 群发章节，面板保留群发对象和默认文案链接；角色人格记忆、模型与邀请码卡片不再内嵌说明，X「我的」也移除说明性副标题和示例占位。重新加载扩展后刷新已打开的页面。尚未打包。',
  },
  {
    version: '5.49.0',
    title: 'v5.49.0 本地测试：掘金与 CSDN 新增关注任务',
    description: '掘金看板新增「关注作者」、CSDN 看板新增「关注博主」，均默认勾选并接入统一排班、任务卡与回执。掘金从首页文章和沸点作者里选择未关注且非本账号的账号，先读关注状态，再提交关注并核对；CSDN 从首页文章选择博主，先读已关注列表，再提交关注并核对。两个任务约每 30 分钟执行一次，每天最多关注 5 人；结果不明、未登录或账号变化时停止并等待核对。重新加载扩展后刷新已打开的掘金与 CSDN 页面。尚未打包。',
  },
  {
    version: '5.48.0',
    title: 'v5.48.0 本地测试：掘金与 CSDN 支持按账号保存角色、人格和记忆',
    description: '掘金与 CSDN 的「我的」新增「角色、人格与记忆」卡：可填写当前账号的定位、目标和说话方式，并添加或删除账号记忆。资料按平台和登录账号分开保存，切换账号后读取对应内容；内置默认人格：掘金安东尼（AI 专家）、代码ai弗森（学生），CSDN 掘金安东尼（Agent 工程）、代码ai弗森（代码 / Vibe Coding / AI）；掘金发沸点、写文章草稿、评论和 CSDN 评论生成会带上当前账号设定。重新加载扩展后刷新已打开的页面。尚未打包。',
  },
  {
    version: '5.47.0',
    title: 'v5.47.0 本地测试：七类动作归类，三个平台共用调度与回执',
    description: '所有平台的任务按七类动作归类：感知、表态、对话、传播、连接、创作、收束，签到单列「维护」。X 面板的今日统计、任务库和快捷入口改为表态、对话、传播、连接、创作、收束六组，清理未回关和清理非简中归到收束，发送社群问候归到对话。掘金、小红书和 CSDN 改用同一套调度与回执：小红书已在目标页时立即派发，执行中的任务会核对页面状态，失联十分钟后释放；小红书和 CSDN 已有任务在跑时，立即执行会提示正在执行；没有回应的任务让位给后面的任务。任务 id、存储记录、频率和每日上限不变。重新加载扩展后刷新已打开的页面。尚未打包。',
  },
  {
    version: '5.46.0',
    title: 'v5.46.0 本地测试：CSDN 新增点赞文章与评论文章任务卡',
    description: 'CSDN 看板新增「点赞文章」「评论文章」两张任务卡，与群发粉丝私信一起默认勾选排班。文章任务复用当前浏览器已打开的 CSDN 页签和当前登录账号，从首页文章列表选择文章；点赞调用接口并核对结果，评论根据标题和摘要生成短句、经模型审核后提交。两项任务各自每天最多 50 次，默认中档约 25～35 分钟，可选慢 / 中 / 快 / 超快；切换账号后暂停旧排班，结果不明确时等待核对。重新加载扩展后刷新已打开的 CSDN 页面。尚未打包。',
  },
  {
    version: '5.45.0',
    title: 'v5.45.0 本地测试：GitHub Star 与 Issue 倒计时确认',
    description: 'GitHub Star 倒计时结束与「立即确认」均在当前已登录的仓库页点击 Star 按钮完成，并在页面上核对已 Star 状态；Issue 草稿同样提供 10 秒倒计时与「立即创建 / 换一个 / 暂停」，超时未否决即打开新建页自动填写并提交，执行前后核对账号、仓库与查重记录。',
  },
  {
    version: '5.44.0',
    title: 'v5.44.0 本地测试：X「回复私信」支持勾选排班',
    description: '回复私信任务卡可勾选加入排班台，后台按队列复用共享执行页签自动打开私信页执行；每轮检查结束后等待约 10 分钟再排。不勾选时仍可手动打开私信页检查，勾选页面内「每 10 分钟检查」可重复。私信任务接入共享页签启停与状态回报，默认不进排班；可能标记已读。重载扩展后刷新 X 页面。尚未打包。',
  },
  {
    version: '5.33.0',
    title: 'v5.33.0 本地测试：模型与邀请码四个平台共用，可按平台单独设置',
    description: '在 X、掘金、小红书、CSDN 任一处填一次社区邀请码，四个平台都能用默认模型；旧版本各平台分别保存的邀请码会自动合并。掘金、小红书、CSDN 的「我的」新增「模型与邀请码」卡：默认跟随统一设置，也可以切到本平台单独设置，单独填邀请码或改用默认模型、自定义模型，留空的项沿用统一设置。四个平台的「模型就绪」改用同一个判断，缺邀请码或缺接口地址时直接说明缺哪一项。直接加载源码目录时没有邀请码，需要手动填一次。',
  },
  {
    version: '5.32.0',
    title: 'v5.32.0 本地测试：四个平台面板共用外框状态与头部',
    description: '面板外框按整体状态变色：绿色呼吸是正在自动运行，黄色常亮是有预警，红色闪动是卡住或被平台限制暂停，灰色是未排班。排班开着而到期任务 5 分钟没拉起、运行中任务 10 分钟没有进度或执行页连续启动失败，都判为卡住。掘金与 CSDN 头部新增关闭按钮；四个平台关闭面板只隐藏，后台排班照常，点浏览器工具栏的扩展图标重新打开。X 智能体头部补上标志和版本。重新加载扩展后刷新已打开的页面。尚未打包，下载包里没有。',
  },
  {
    version: '5.31.0',
    title: '新增 CSDN 粉丝私信群发',
    description: '统一扩展新增 CSDN 平台：对话、看板、我的三视图；通过 CSDN 官方粉丝群发（私信通道）推送新文章，默认预置参考文案与两篇文章链接，可切换全部粉丝、活跃粉丝和已购买专栏粉丝。看板显示粉丝数与本周剩余群发次数；发送成功后自动暂停排班。掘金与小红书在任意站点页面按看板排班复用已有页签执行，手动签到也会自动切页。',
  },
  {
    version: '5.30.1',
    title: '修复掘金与小红书首页面板不出现',
    description: '掘金内容脚本先渲染面板再检查模型与待确认任务，页面重绘后自动挂回；小红书网页与创作平台同样先挂面板再读设置；同时补充掘金子域与小红书裸域名匹配。重新加载扩展后刷新页面。',
  },
  {
    version: '5.30.0',
    title: '只在已打开对应网站时运行，不自动开页',
    description: 'X、掘金、小红书后台排班只在对应网站已有打开页签时运行；没有打开网站时跳过并等待，不再自动创建新页签或新窗口。已有站点页签优先复用；手动立即执行也要求先打开对应网站。重新加载扩展后刷新已打开的页面。',
  },
  {
    version: '5.27.0',
    title: '小红书并入 + 多平台任务卡排班',
    description: '推荐评论、笔记浇给与高质帖管理并入大互动智能体；小红书沿用统一社区邀请码与默认模型。掘金与小红书改为任务卡 + 单执行页签排班，一次只跑一个任务，主界面保持 AI 对话；工作台新增小红书插件现场与回执。',
  },
  {
    version: '5.26.0',
    title: '多平台单包 + 掘金对话式智能体',
    description: '同一扩展在 x.com 与 juejin.cn 切换任务；掘金为对话面板（签到并补签、沸点、草稿），补签走页面点击与数秒间隔。X 侧对话 Harness 与排班不变。',
  },
  {
    version: DOWNLOAD_VERSION || '4.18.0',
    title: '下载包：顶栏出口 IP',
    description: '顶栏版本行旁显示当前浏览器出口 IP，点击可刷新；多账号或代理切换时便于核对。站内 ZIP 为此版本。',
  },
  {
    version: '4.9.99',
    title: '关注上限不再记成已完成',
    description: '页面出现 “You are unable to follow more people at this time” 时，这次关注不计入成功，关注候选和回关停下。',
  },
  {
    version: '4.9.98',
    title: '右上角重置本机任务记录',
    description: '确认后清掉排班、进度和重连状态。模型密钥、提示词、回执密钥、每日统计和限制观察留下。正在跑的任务会停。',
  },
  {
    version: '4.9.97',
    title: '手动开启就在当前页签执行',
    description: '在哪一页点「立即开启当前任务」，关注候选就在这一页跑，不再另外新开页签。',
  },
  {
    version: '4.9.43',
    title: '评论限制状态与排班让位',
    description: '三项评论遇到 X 疑似自动化时显示真实冷却原因与剩余时间，受限期间让其他已到期任务继续排班。启动未确认会显示最近错误和重试时间。',
  },
  {
    version: '4.9.42',
    title: '评论回复只扫描最近 24 小时',
    description: '到达更早的通知后停止下翻，刷新一次复核最新回复，再按原速度档安排下一次扫描。已回复记录继续去重。',
  },
  {
    version: '4.9.39',
    title: '手动核对待取关账号',
    description: '清理未回关默认只扫描并保存候选清单；打开资料页后由人判断和取关。互关搅拌风险较高，未回关或资料语言不能单独作为取关依据。',
  },
  {
    version: '4.9.38',
    title: '评论大V每日动态名单',
    description: '自动名单从当前账号首页推荐流选取中文高互动原创帖作者，候选不足时回退内置名单；自定义名单保持不变。',
  },
  {
    version: '4.9.37',
    title: '评论回复补全会话上下文',
    description: '模型按顺序读取自己的原帖及双方已有回复；同一段对话最多接话三次。',
  },
  {
    version: '4.9.35',
    title: '手动启动与任务状态',
    description: '手动开启任务时优先激活执行页签，显示装载步骤与启动检查倒计时；排班台区分已排班和未排班任务。',
  },
  {
    version: '4.9.41',
    title: '三项评论等概率抽选',
    description: '评论首页、评论回复与评论大V同分且同时可运行时，每项有相同的启动机会；三项都可运行时各约 33.33%。手动指定的任务仍优先。',
  },
  {
    version: '4.9.33',
    title: '评论任务轮换',
    description: '评论首页、评论回复与评论大V默认同为 8 分，曾按上次运行时间轮换；用户手动指定的任务保持优先。',
  },
  {
    version: '4.9.23',
    title: '模型密钥与选择同步',
    description: '读取完成后判断是否需要配置提示；保存有效密钥时同步启用对应模型，明确手动关闭的选择仍保留。',
  },
  {
    version: '4.9.21',
    title: '社群分发批量发送与去重',
    description: '最新非置顶原创帖可一次选中可用群聊并发送；确认成功后按帖子记录，重复运行跳过已分发帖子。',
  },
  {
    version: '4.0.50',
    title: '评论成功确认与计数',
    description: '发送后等 2 秒确认再计入今日合计；匹配中文成功提示；条间至少 2 秒；详情页开启任务先确认。此前站内下载包停留在此版本。',
  },
  {
    version: '4.0.42',
    title: '单页签排班与邀请码内置',
    description: '全流程改为单执行页签轮班；排班台与设置中心分开；下载用一把邀请码，ZIP 内置回执密钥到本机。',
  },
  {
    version: '3.32.46',
    title: '评论受限后继续倒计时',
    description: '评论首页和评论通知遇到疑似自动化提示后持续按 10、20、30 分钟递增等待，到期自动重试；旧的人工检查状态自动迁移。',
  },
  {
    version: '3.32.45',
    title: '模型设置读取状态',
    description: '首次读取配置时显示加载状态；确认未配置后才出现 DeepSeek API Key 引导，读取失败可点击重试。',
  },
  {
    version: '3.32.44',
    title: '修复 Grok 评论重复',
    description: '合并模型生成的重复 Grok 问题；写入回复框时避免提及补全重复插入，发送前核对草稿全文。',
  },
  {
    version: '3.32.43',
    title: '评论、任务状态与发帖卡片更新',
    description: '评论首页加入约 20% 的 Grok 补充观点提问；七项任务显示后台等待与受限状态，点赞限制判断改为核对点击结果；发帖文字卡片增加四种版式。',
  },
  {
    version: '3.32.22',
    title: '降低站点用量',
    description: '减少运行状态上报频率，避免插件持续运行时产生过多站点请求。',
  },
  {
    version: '3.32.21',
    title: '全流程任务队列与异常恢复',
    description: '评论任务常驻；点赞、关注和发帖按后台队列轮换。等待与冷却截止时间保存在扩展本地，到期重开任务窗口；连续 3 次受限后停止该任务自动重试，详情显示原因。',
  },
  {
    version: '3.32.0',
    title: '任务状态与本地更新',
    description: '新增任务详情、暂停后的自动重扫和本地新版提醒；评论通知只回复，清理未回关按资料中的中文判断。',
  },
  {
    version: '3.12.1',
    title: '热点发帖提示词与取材修正',
    description: '发帖实际使用设置中的提示词；旧草稿不再发送。知乎、头条优先，素材不足时读取站内舆情分析，并保留来源。写法避免固定三行和空悬念。下载需联系站长获取密码。',
  },
  {
    version: '3.9.0',
    title: '短行发帖与设置自动保存',
    description: '定时发帖保留素材首句，改写为 35～75 字、3～5 行，每行之间留空行；过长的旧草稿会跳过。配置 DeepSeek Key 后主面板收起密钥栏，设置中的修改自动保存。任务等待可手动点击「立即开始」。PDF 导出已并入右上角工具箱。',
  },
  {
    version: '3.6.11',
    title: '收起回复说明卡',
    description: '时间线和通知回复不再展示计划说明，也不再重复当前 AI 回复。轮次进度还在。只有发送失败、密钥无效或评论过密被停时，才出现一行提示。',
  },
  {
    version: '3.6.10',
    title: '开始按钮合并密钥输入',
    description: '时间线和通知回复只保留一个开始按钮，文字居中。还没保存 DeepSeek Key 时，在这个按钮里粘贴后直接开始。保存之后输入框收起，之后到右上角设置里修改。',
  },
  {
    version: '3.6.9',
    title: '评论过密时停止时间线和通知回复',
    description: '评论框或页面底部出现“看起来像自动操作”或“Something went wrong, but don’t fret”时，时间线回复和通知回复都会停止，不再自动重试。互关和定时发推不受这次停止影响。',
  },
  {
    version: '3.6.8',
    title: '回复只保留 AI，频率收进轮次',
    description: '时间线和通知回复不再提供模板随机，也不再展示话术池。回复由 DeepSeek 阅读原帖后生成。频率滑块放在轮次进度里，原来的运行设置收起来了。',
  },
  {
    version: '3.6.7',
    title: '默认右下角浮窗，嵌入改为设置项',
    description: '面板默认浮在页面右下角。标题栏齿轮里可以打开设置，「嵌入到页面」会把面板挂到右侧搜索框下面。右侧栏还没出现时先保持浮窗，出现后再挂上去。',
  },
  {
    version: '3.6.6',
    title: '功能导航改为图标页签',
    description: '面板顶部的时间线、通知回复、互关浇友和推文浇给改成图标加文字的一排页签。当前项用蓝色文字和下划线标出，不再使用带底色的胶囊按钮。',
  },
  {
    version: '3.6.5',
    title: '推文浇给加入频率滑块',
    description: '推文浇给页面可以在慢、中、快、超快之间滑动。默认「中」仍是发送成功后随机等待 25～35 分钟。慢是 50～70 分钟，快是 12～18 分钟，超快是 6～10 分钟。已经开始的等待不会改写，新挡位从下一次发送成功后生效。',
  },
  {
    version: '3.6.4',
    title: '面板嵌进右侧搜索框下方',
    description: '面板直接排在 X 右侧栏搜索框下面，跟着页面滚动，不再用左下角浮层挡住时间线。右侧栏还没出现时先不显示，出现后自动挂回去。',
  },
  {
    version: '3.6.3',
    title: '频率调度改为四挡滑块',
    description: '时间线和通知回复的运行设置增加慢、中、快、超快四挡。拖动滑块后，每条间隔、每轮条数、每次轮数和执行后休息都会切换到对应区间。默认「中」保持原来的 5～15 秒、每轮 25～35 条、每次 3～5 轮、休息 2～3 小时。已经开始的计划和正在进行的等待不会中途改写。',
  },
  {
    version: '3.6.2',
    title: '移除插件每日回复总量限制',
    description: '时间线回复与通知回复不再共享插件自设的每日 100 条额度，也不会等到次日才恢复。随机回复间隔、随机轮次、执行后休息、通知去重和 X 风控提示停机机制继续保留。',
  },
  {
    version: '3.6.1',
    title: '重复回复自动换写、标题栏与下载修复',
    description: '识别 X 的重复内容提示：模板随机会切换下一句，AI 模式会避开被拒绝的文案重新生成并替换评论框。标题栏按钮统一改为 SVG；下载按钮只保存真正的 ZIP，接口错误改为页面中文提示。',
  },
  {
    version: '3.6.0',
    title: '随机频率调度、共享每日额度与风控停止',
    description: '时间线每次执行固定抽取 3～5 轮，每轮固定抽取 25～35 条；每条成功后随机等待 5～15 秒，执行完成后随机休息 2～3 小时。抽取结果和真实截止时间跨刷新保留。时间线与通知回复共享每日 100 条插件额度；检测到 X 疑似自动化提示时停止所有任务，不再自动重试。',
  },
  {
    version: '3.5.0',
    title: '在插件内加入官方规则与版本文档中心',
    description: '标题栏新增文档中心入口，集中解释 X 的自动化规则、公开技术上限、反自动化提示和应对方式，并在插件内保留最近版本记录。文档明确区分技术上限、平台许可与风控安全值：X 没有公开反自动化评分算法，也没有认可插件当前的操作间隔或轮次参数。',
  },
  {
    version: '3.4.1',
    title: '阻止密码管理器把 X 密码填进 AI Key',
    description: 'DeepSeek Key 输入框改为普通文本字段配合视觉掩码，并加入主流密码管理器忽略标记，不再被识别成 X 登录密码框。保存时必须是以 sk- 开头的 DeepSeek Key；升级后若检测到旧版误存的其他内容会自动清除。',
  },
  {
    version: '3.4.0',
    title: '回复任务升级为长期循环并加入稳定运行计时',
    description: '时间线每完成 5 轮、通知回复每处理完近 2 小时内容后，都会休息 2 小时再自动开始下一次；处理历史继续防止通知重复互动。标题栏显示整个插件的稳定运行时长，各任务保留独立运行时长。页面暂时不可用时保存真实重连截止时间，刷新、切页签或扩展后台重启后继续恢复。',
  },
  {
    version: '3.3.3',
    title: '修复切换浏览器页签后任务停止',
    description: '离屏 Worker 到点后，由扩展后台按原始 tabId 和 frameId 将唤醒消息精确发回任务页签，不再依赖会被 Chrome 后台限频的页面计时器。时间线、通知回复、互关浇友和推文浇给切到后台后都能继续推进。',
  },
  {
    version: '3.3.2',
    title: '修复内容已出现但没有点击 Post',
    description: '发帖模式不再把多段正文作为一次 insertText 写入，改为每行一个 DraftJS block，避免末段被复制到首段。写入后重新获取 X 替换过的编辑器节点，再核对当前内容、等待 Post 可用并点击发送。',
  },
  {
    version: '3.3.1',
    title: '修复 AI 定时发推找不到 Post 按钮',
    description: '适配 X 首页编辑器与 Post 按钮相隔较深的真实 DOM：扩大同区查找范围，并增加全页可见按钮兜底。失败原因会保留在倒计时中，未发出的内容按 1 分钟重试，不再反复生成新文案。',
  },
  {
    version: '3.3.0',
    title: '四类任务改用独立 X 页签并行运行',
    description: '顶部功能导航改为任务页签入口：已有页签会直接切回，没有则新建并传入对应任务。时间线、通知回复、互关浇友和推文浇给分别保存状态，切换面板功能不会清空或停止其他任务。回复状态与当前内容合并为一张提示卡。',
  },
  {
    version: '3.2.0',
    title: '新增「推文浇给」AI 定时发推',
    description: 'DeepSeek 从当前时间线与趋势区提炼话题，生成带空行排版的纯文字推文；发送成功后随机等待 25～35 分钟。后台计时同时改为长等待走离屏 Worker、短 DOM 轮询留在页面内，减少跨进程消息和无效重试。',
  },
  {
    version: '3.1.6',
    title: '时间线优先并精简 AI 配置',
    description: '时间线调整为第一项和默认项，其后为通知回复、互关浇友；删除 DeepSeek 测试连接，并用扩展离屏计时 Worker 保持后台任务运行。',
  },
  {
    version: '3.1.5',
    title: '支持后台页签继续执行',
    description: '移除切换浏览器页签后的主动暂停；等待和频率限制改按真实时间计算，切回 X 时不会重新等待。',
  },
  {
    version: '3.1.4',
    title: '通知回复改为两小时时间窗',
    description: '通知模式只处理最近 2 小时内尚未互动的回复，完成后停止；成功记录持久保存，后续运行不会重复处理。',
  },
  {
    version: '3.1.3',
    title: '合并关注频率与每日额度',
    description: '回关粉丝与关注候选统一为 2 秒一个，共享每批 15 个、暂停 30 分钟和每日合计 400 个的状态。',
  },
  {
    version: '3.1.2',
    title: '重建任务导航层级',
    description: '顶部改为明确的功能导航，开始按钮移动到工作区首位；回复方式与频率限制合并为可折叠的运行设置。',
  },
  {
    version: '3.1.1',
    title: '互关子 Tab 与标题栏修复',
    description: '互关三项任务改为独立子 Tab，选择后跳转到对应列表；同时压缩标题栏状态区，避免窄面板下控件拥挤。',
  },
  {
    version: '3.1.0',
    title: '互关能力完成合并',
    description: '新增「互关浇友」Tab，完整整合清理未回关、回关粉丝与关注候选；任务运行时锁定其他 Tab。',
  },
  {
    version: '3.0.0',
    title: '加入通知回复',
    description: '增加时间线回复与通知回复两类任务；通知模式识别别人对当前账号的回复，确认点赞后再发送回复。',
  },
  {
    version: '2.1.0',
    title: '重新设计任务进度',
    description: '用一条五色分段进度条表示 5 轮、175 次任务，并集中展示当前轮、本轮次数、总次数和运行时间。',
  },
  {
    version: '2.0.0',
    title: '新增 DeepSeek AI 模式',
    description: '可读取当前推文文字生成自然回复；API Key 保存在 Chrome 本地，请求设置 10 秒超时。',
  },
  {
    version: '1.5.0',
    title: '面板支持折叠与放大',
    description: '重构信息层级，加入迷你状态与放大视图，显示模式随当前标签页保存。',
  },
  {
    version: '1.4.0',
    title: '话术池扩充到 100 条',
    description: '短词、单字和纯 Emoji 改写为更自然的完整句子，同时保留旧话术识别能力。',
  },
  {
    version: '1.3.0',
    title: '加入轮次与频率限制',
    description: '35 次回复组成一轮，一次执行 5 轮；每条回复与每轮之间的等待时间可单独设置。',
  },
  {
    version: '1.2.0',
    title: '新增运行时间统计',
    description: '跨页面刷新累计运行时间，停止或完成任务后保留最终用时。',
  },
  {
    version: '1.1.0',
    title: '加入可浏览话术池',
    description: '当前话术自动升到首位、高亮并播放扫光动画，切换时形成走马灯效果。',
  },
  {
    version: '1.0.0',
    title: '完成第一版正式界面',
    description: '加入轮次、整体进度、运行状态、当前话术与重试次数，统一使用真实的自动发送状态描述。',
  },
  {
    version: '0.2.13–0.2.18',
    title: '集中修复 X 编辑器兼容问题',
    description: '解决重复写入、占位文字混入、编辑器定位错误、空弹窗接管和发送成功后弹窗残留等问题。',
  },
  {
    version: '0.2.1',
    title: '建立自动回复闭环',
    description: '从时间线打开评论弹窗，随机选择固定话术、写入 X 编辑器并点击 Reply，成功 35 条后刷新继续。',
  },
]

export const metadata = {
  icons: { icon: '/x-brand.svg' },
  title: { absolute: '大互动智能体插件｜大互动' },
  description,
  keywords: [
    'X 评论回复',
    'X 大互动智能体',
    'Twitter 回复插件',
    'Chrome 浏览器插件',
    'X 时间线',
    'DeepSeek 定时发推',
    'X 自动发帖',
    '本地运行',
  ],
  alternates: {
    canonical: RESOURCE_URL,
  },
  openGraph: {
    title,
    description,
    url: RESOURCE_URL,
    type: 'article',
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
  },
}

function DownloadButton({ className = '' }) {
  return <ExtensionDownloadButton href={DOWNLOAD_URL} version={DOWNLOAD_VERSION} buttonLabel="获取邀请码并下载" className={className} />
}

const WORKFLOWS = [
  {
    title: '评论管理',
    detail: '对话类。评论首页、评论回复和评论大V按排班轮换。评论回复核对本人原帖与会话上下文；评论大V可使用每日动态名单。',
    icon: IconMessageCircle,
  },
  {
    title: '点赞管理',
    detail: '表态类。点赞帖子与点赞评论分别记录进度，按任务状态进入同一排班队列。',
    icon: IconBell,
  },
  {
    title: '关注管理',
    detail: '连接与收束类。回关粉丝与关注候选按排班运行；清理未回关默认生成待人工核对清单，由你决定是否取关。',
    icon: IconUsers,
  },
  {
    title: '定时发帖',
    detail: '创作类。纯文字、精品、主题帖等发帖任务按各自时段和速度运行，草稿、等待与发送结果分别保存。',
    icon: IconRobot,
  },
  {
    title: '社群分发',
    detail: '传播类。把最新的非置顶原创帖发送到可选择的群聊；确认发送成功后按帖子记录，避免重复分发。',
    icon: IconUsers,
  },
  {
    title: '清理管理',
    detail: '收束类。清理低质帖和评论分别核对条件与进度；取关建议先查看人工核对清单。',
    icon: IconShieldLock,
  },
]

const INSTALL_STEPS = [
  '扫码联系站长获取解密密码，输入密码下载并解压插件包。',
  '打开 Chrome 的 chrome://extensions/，开启「开发者模式」。',
  '点击「加载已解压的扩展程序」，选择解压后的目录。',
  '登录 X、掘金、小红书或 CSDN，面板默认浮在页面右下角。关掉面板后，点浏览器工具栏里的扩展图标可以重新打开。使用 AI 回复、发帖或笔记生成前，先在模型设置或社区邀请码中完成配置。',
  '在「我的」设置当前目标和账号定位。打开看板的「统一任务池」，先找动作，再按平台和账号筛选，查看策略分和等待原因。',
  '需要临时调整时，可单次执行或暂停排班。在看板点「查看」展开任务卡，点「查看规则」直达对应章节。',
  '清理未回关默认使用手动模式：先生成待核对清单，再逐个打开账号资料页决定是否取关。',
  '回复模型可在设置中心按需启用；只有配置读取完成且没有可用模型时，首页才提示去配置。',
  '更新本地扩展时，先在扩展管理页重新加载，再刷新已经打开的 X 页面。',
]

const TECH_NOTES = [
  '模型密钥与社区邀请码保存在 Chrome 扩展本地存储中；AI 请求不会附带 X、掘金、小红书或 CSDN 登录 Cookie。',
  '小红书评论推荐页与发布笔记沿用同一套社区邀请码和默认模型；调整笔记可见在笔记管理页通过 Chrome debugger 发送权限下拉框点击事件，单次点击后解除附加。',
  'X、掘金、小红书和 CSDN 共用一个任务池，每个浏览器配置文件一次执行一项。旧版未勾选的任务也会参与选择，平台暂停和风险限制继续生效。',
  'CSDN 首页文章列表支持点赞文章与评论文章，两项任务各自每天最多 50 次；群发通过官方「粉丝群发」的私信通道推送新文章，默认文案与文章链接已预置；群发成功后需重新准备内容，结果不明确时需先核对。',
  '智能体先核对账号、页面、时段和额度，再根据人设和等待时长选择任务。等待与冷却截止时间保存在扩展本地。知乎和今日头条各自排班。共性任务与平台差异见《大互动理论》第八章。',
  '插件会先核对评论框里的文字没有重复，再等待 Reply 可用；存在无法识别的手写内容时会暂停，避免覆盖。',
  '发送结果未确认时不会计数。评论首页只有确认发出的回复才计入轮次，评论通知只有确认回复成功后才写入去重历史。',
  '已经加载过旧版目录时，到扩展管理页点击刷新，再刷新已打开的 X 标签页。只是关掉浮窗时，点工具栏里的扩展图标即可重新打开。',
]

export default function XReplyClipboardResourcePage() {
  return (
    <XPage
      active="/extension"
      title="大互动智能体插件"
      intro="X：评论、点赞、互关、发帖与社群，按排班轮换。掘金：签到补签、发布沸点、写文章，对话面板驱动。小红书：评论推荐页、发布笔记与调整笔记可见。CSDN：点赞文章、评论文章、群发粉丝私信；文章互动每日各 50 次，群发走官方粉丝群发通道推送新文章。知乎与今日头条：点赞、评论与关注，基础档频率。"
      meta={<><span>本地源码 v{SOURCE_VERSION}</span><span>下载包 v{DOWNLOAD_VERSION || '待核对'}</span><span>Manifest V3 · 本地运行 · 多模型可选</span></>}
    >
      <ContentPvBeacon category="resource" slug={RESOURCE_SLUG} />
      <section className="max-w-3xl">
        <p className="m-0 text-[15px] leading-8 text-slate-700 dark:text-slate-300">
          同一扩展在 x.com、掘金、小红书、CSDN、知乎与今日头条页面按站点切换任务。X、掘金、小红书、CSDN 按各自的登录账号和人设统一排班。取关默认先生成清单，由你核对后操作。掘金侧覆盖签到补签、发布沸点与写文章；小红书侧覆盖评论推荐页、发布笔记与调整笔记可见；CSDN 侧点赞文章、评论文章与群发粉丝私信，文章互动复用当前登录账号，群发走官方粉丝群发通道推送新文章；知乎与今日头条侧点赞内容、评论内容和关注作者，点赞评论约 10 分钟一次、每天 10 次，关注约 30 分钟一次、每天 5 人。标为本地测试的功能尚未打包，交付版本以实际文件为准。
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <DownloadButton />
          <Link
            href="https://x.2aran.com/theory#quick-start"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-slate-300 bg-white px-5 py-2 text-sm font-semibold text-slate-900 no-underline transition hover:border-slate-900 dark:border-white/20 dark:bg-white/10 dark:text-white"
          >
            大互动理论 · 实践篇
          </Link>
          <SharePageButton title={title} text={shareText} url={RESOURCE_URL} size="md" idleLabel="分享智能体" />
          <ArticleActionsDropdown label="更多">
            <DistributeContentButton
              title={title}
              summary={shareText}
              url={`/resources/${RESOURCE_SLUG}`}
              category="tools"
              slug={RESOURCE_SLUG}
              tags={['X 平台', 'Chrome 插件', '智能体']}
              kindLabel="智能体"
            />
          </ArticleActionsDropdown>
        </div>
      </section>

      <figure className="mx-0 mb-0 mt-8 w-full">
        <div className="relative aspect-[2974/1844] overflow-hidden rounded-2xl border border-slate-200 shadow-[0_18px_50px_rgba(15,23,42,0.12)] dark:border-white/10">
          <Image
            src="/images/x-reply-clipboard-extension/panel-dual-account.webp"
            alt="X 大互动智能体同时开在 @tarsixseveneig1 与 @tuaranx：左侧评论首页正在执行，右侧排班台显示当前任务和等待安排"
            width={2974}
            height={1844}
            sizes="(min-width: 1120px) 1008px, calc(100vw - 72px)"
            priority
            className="absolute inset-0 h-full w-full object-cover"
          />
        </div>
        <figcaption className="mt-3 text-center text-xs leading-5 text-slate-500">双账号实拍 · @tarsixseveneig1 / @tuaranx</figcaption>
      </figure>

      <article className="prose-tuaran mt-10 !max-w-none">
        <div className="not-prose relative mb-14 overflow-hidden rounded-[26px] border border-blue-200/70 bg-gradient-to-r from-blue-50 via-white to-violet-50 p-5 shadow-[0_16px_50px_rgba(37,99,235,0.09)] dark:border-blue-400/15 dark:from-[#0a1830] dark:via-[#0b1120] dark:to-[#1b1030] sm:p-7">
          <div className="absolute -right-10 -top-16 h-44 w-44 rounded-full bg-violet-400/20 blur-3xl" aria-hidden="true" />
          <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="m-0 text-xs font-semibold tracking-[0.14em] inline-flex items-center gap-2 text-blue-600 dark:text-cyan-300">
                <IconBolt size={14} /> 获取插件
              </p>
              <h2 className="m-0 mt-2 border-0 p-0 text-[22px] font-extrabold leading-tight text-slate-950 dark:text-white">
                把互动工作流装进 Chrome
              </h2>
              <p className="m-0 mt-2 max-w-2xl text-sm leading-7 text-slate-600 dark:text-slate-300">
                扫码添加站长微信 {WECHAT_CONTACT.value}，获取解密密码。输入密码后下载 ZIP，解压并在 Chrome 扩展管理页安装。
              </p>
            </div>
            <DownloadButton className="shrink-0" />
          </div>
        </div>

        <section className="not-prose" aria-labelledby="workflow-heading">
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-6 dark:border-white/10 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="m-0 text-xs font-semibold tracking-[0.14em] text-blue-600 dark:text-cyan-300">功能与运行方式</p>
              <h2 id="workflow-heading" className="m-0 mt-2 border-0 p-0 text-[24px] font-extrabold leading-tight tracking-[-0.01em] text-slate-950 dark:text-white md:text-[28px]">六组功能，按计划运行</h2>
            </div>
            <p className="m-0 max-w-sm text-sm leading-6 text-slate-500 dark:text-slate-400">顶部页签可切换到已有专用 X 窗口，或新建窗口；任务进度独立保存。</p>
          </div>
          <ol className="m-0 list-none divide-y divide-slate-200 p-0 dark:divide-white/10">
            {WORKFLOWS.map(({ title, detail, icon: Icon }, index) => (
              <li key={title} className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-start gap-3 py-6 sm:grid-cols-[3rem_minmax(0,12rem)_minmax(0,1fr)] sm:gap-5 sm:py-7">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-cyan-400/10 dark:text-cyan-300" aria-hidden="true"><Icon size={21} stroke={1.8} /></span>
                <h3 className="m-0 border-0 p-0 pt-1 text-lg font-bold text-slate-950 dark:text-white"><span className="mr-2 font-mono text-xs font-medium text-slate-400 dark:text-slate-500">0{index + 1}</span>{title}</h3>
                <p className="col-span-2 m-0 max-w-3xl text-sm leading-7 text-slate-600 dark:text-slate-300 sm:col-span-1">{detail}</p>
              </li>
            ))}
          </ol>
          <div className="grid gap-6 border-t border-slate-200 pt-6 dark:border-white/10 sm:grid-cols-2 sm:gap-10">
            <div className="flex items-start gap-3">
              <IconSparkles size={21} stroke={1.8} className="mt-0.5 shrink-0 text-blue-600 dark:text-cyan-300" aria-hidden="true" />
              <div><h3 className="m-0 text-sm font-bold text-slate-950 dark:text-white">AI 回复</h3><p className="m-0 mt-1 text-sm leading-7 text-slate-600 dark:text-slate-300">在设置中心按需启用 MobileOffice、DeepSeek、NAS 或 B.AI。已配置的密钥保存在 Chrome 本地；回复时会结合原帖和适用的会话上下文。</p></div>
            </div>
            <div className="flex items-start gap-3">
              <IconShieldLock size={21} stroke={1.8} className="mt-0.5 shrink-0 text-blue-600 dark:text-cyan-300" aria-hidden="true" />
              <div><h3 className="m-0 text-sm font-bold text-slate-950 dark:text-white">本地运行</h3><p className="m-0 mt-1 text-sm leading-7 text-slate-600 dark:text-slate-300">插件在已登录的 x.com 或 twitter.com 页面运行。不读取密码，也不把评论上传到本站；AI 请求不包含 X 登录 Cookie。</p></div>
            </div>
          </div>
        </section>

        <div className="not-prose mt-16">
          <p className="m-0 text-xs font-semibold tracking-[0.14em] text-rose-600 dark:text-rose-300">平台边界</p>
          <h2 className="m-0 mt-2 border-0 p-0 text-[24px] font-extrabold leading-tight tracking-[-0.01em] text-slate-950 dark:text-white md:text-[28px]">使用前，先看清平台边界</h2>
        </div>
        <div className="not-prose relative my-8 overflow-hidden rounded-[26px] border border-rose-200/80 bg-gradient-to-br from-rose-50 via-white to-orange-50 p-6 text-sm leading-7 text-slate-700 shadow-[0_16px_45px_rgba(225,29,72,0.08)] dark:border-rose-400/20 dark:from-[#250d19] dark:via-[#120d18] dark:to-[#211109] dark:text-rose-100 sm:p-7">
          <div className="absolute right-0 top-0 h-40 w-40 rounded-full bg-rose-400/15 blur-3xl" aria-hidden="true" />
          <div className="relative flex gap-4">
            <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-white text-rose-600 shadow-sm dark:border-rose-400/20 dark:bg-white/5 dark:text-rose-300 sm:inline-flex"><IconShieldLock size={22} /></span>
            <div>
              <p className="m-0 text-base font-bold text-rose-950 dark:text-rose-100">X 没有公开反自动化判定算法，也没有公布一个“低于此频率就安全”的操作间隔。</p>
              <ul className="mb-0 mt-4 grid gap-2.5 pl-5 marker:text-rose-500">
            <li>X 的自动化规则明确禁止使用脚本直接自动操作网站，并提示可能导致账号永久停用。</li>
            <li>自动回复仅适用于事先明确选择接收联系的用户，每次用户互动最多一条；AI 回复机器人需要事先获得 X 的书面批准。</li>
            <li>自动点赞不被允许；批量、激进或无差别自动关注和取关也被禁止。</li>
            <li>互关搅拌风险很高。清理未回关默认只生成待核对清单；先判断内容价值、主题关联和真实往来，再由人逐个决定是否取关。</li>
            <li>未认证账号每天 50 条原创帖、200 条回复以及每天关注 400 个，属于公开技术上限，不代表平台许可、合规保证或风控安全值。</li>
            <li>X 的开源算法仓库主要涉及时间线与通知的推荐流程，不提供自动化操作的安全频率或完整反垃圾判定逻辑。</li>
              </ul>
              <p className="mb-0 mt-4 border-t border-rose-200/70 pt-4 dark:border-rose-400/15">
            规则来源：{' '}
            <a href="https://help.x.com/en/rules-and-policies/x-automation" target="_blank" rel="noopener noreferrer">X 自动化规则</a>、{' '}
            <a href="https://help.x.com/en/rules-and-policies/x-limits" target="_blank" rel="noopener noreferrer">账户限制</a>和{' '}
            <a href="https://help.x.com/en/rules-and-policies/authenticity" target="_blank" rel="noopener noreferrer">真实性政策</a>。
              </p>
            </div>
          </div>
        </div>

        <div className="not-prose mt-16" id="version-history">
          <p className="m-0 text-xs font-semibold tracking-[0.14em] text-violet-600 dark:text-violet-300">版本记录</p>
          <h2 className="m-0 mt-2 border-0 p-0 text-[24px] font-extrabold leading-tight tracking-[-0.01em] text-slate-950 dark:text-white md:text-[28px]">版本记录</h2>
        </div>
        <div className="not-prose my-8 overflow-hidden rounded-[26px] border border-slate-200 bg-white shadow-[0_18px_55px_rgba(15,23,42,0.08)] dark:border-white/10 dark:bg-[#080d19]">
          <div className="flex flex-col gap-3 border-b border-slate-200 bg-gradient-to-r from-cyan-50 via-blue-50 to-violet-50 px-6 py-5 dark:border-white/10 dark:from-cyan-950/40 dark:via-blue-950/30 dark:to-violet-950/30 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="m-0 text-xs font-semibold tracking-[0.14em] text-sky-600 dark:text-sky-300">更新日志</p>
              <h3 className="m-0 mt-1 text-lg font-semibold text-[var(--site-ink)]">从时间线回复到多任务排班</h3>
            </div>
            <span className="w-fit rounded-full bg-gradient-to-r from-blue-600 to-violet-600 px-3 py-1.5 text-xs font-bold text-white shadow-lg shadow-blue-500/20">
              本地源码 v{SOURCE_VERSION} · 下载包配置 v{DOWNLOAD_VERSION || '待核对'}
            </span>
          </div>
          <ol className="m-0 list-none divide-y divide-slate-100 p-0 dark:divide-white/5">
            {VERSION_HISTORY.map((release) => (
              <li key={release.version} className={`grid gap-3 px-6 py-4 transition hover:bg-blue-50/50 dark:hover:bg-white/[0.025] md:grid-cols-[110px_minmax(0,1fr)] ${release.current ? 'bg-blue-50/60 dark:bg-blue-500/[0.06]' : ''}`}>
                <div className="flex items-center gap-2 md:items-start">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${release.current ? 'bg-sky-500 text-white' : 'bg-[#eff3f4] text-[#536471] dark:bg-gray-800 dark:text-gray-300'}`}>
                    v{release.version}
                  </span>
                  {release.current ? <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-300">最新版</span> : null}
                </div>
                <div>
                  <h4 className="m-0 text-sm font-semibold text-[var(--site-ink)]">{release.title}</h4>
                  <p className="m-0 mt-1 text-sm leading-6 text-[#66717a] dark:text-gray-400">{release.description}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="not-prose mt-16">
          <p className="m-0 text-xs font-semibold tracking-[0.14em] text-blue-600 dark:text-cyan-300">安装</p>
          <h2 className="m-0 mt-2 border-0 p-0 text-[24px] font-extrabold leading-tight tracking-[-0.01em] text-slate-950 dark:text-white md:text-[28px]">安装与启动</h2>
        </div>
        <ol className="not-prose my-8 grid list-none gap-3 p-0 md:grid-cols-2">
          {INSTALL_STEPS.map((step, index) => (
            <li key={step} className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_10px_28px_rgba(15,23,42,0.05)] dark:border-white/10 dark:bg-[#0b1120]">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-violet-500 font-mono text-xs font-black text-white shadow-md shadow-blue-500/20">{String(index + 1).padStart(2, '0')}</span>
              <p className="m-0 text-sm leading-7 text-slate-700 dark:text-slate-300">{step}</p>
            </li>
          ))}
        </ol>

        <div className="not-prose my-10 overflow-hidden rounded-[26px] border border-cyan-300/15 bg-[#050814] text-white shadow-[0_22px_60px_rgba(15,23,42,0.24)]">
          <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
            <div className="flex items-center gap-2">
              <IconBolt size={17} className="text-cyan-300" />
              <h3 className="m-0 text-base font-bold text-white">运行细节</h3>
            </div>
            <span className="text-xs text-slate-400">{TECH_NOTES.length} 条</span>
          </div>
          <ul className="m-0 grid list-none gap-0 p-0 md:grid-cols-2">
            {TECH_NOTES.map((note, index) => (
              <li key={note} className="flex gap-3 border-b border-white/5 px-6 py-4 text-sm leading-7 text-slate-300 md:odd:border-r">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-300 shadow-[0_0_12px_rgba(103,232,249,0.8)]" />
                <span>{note}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="not-prose relative mt-12 overflow-hidden rounded-[26px] border border-blue-200 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 p-6 text-white shadow-[0_20px_55px_rgba(79,70,229,0.25)] dark:border-white/10 sm:p-8">
          <div className="absolute -right-12 -top-20 h-52 w-52 rounded-full border border-white/15" aria-hidden="true" />
          <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="m-0 text-xs font-semibold tracking-[0.14em] text-cyan-100">开始使用</p>
              <h2 className="m-0 mt-2 border-0 p-0 text-[22px] font-extrabold leading-tight text-white">准备好后，从最新版开始</h2>
              <p className="m-0 mt-2 text-sm text-blue-100">联系站长获取密码后即可下载；更新扩展时保留原目录并重新加载即可。</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <DownloadButton />
              <SharePageButton title={title} text={shareText} url={RESOURCE_URL} size="md" idleLabel="分享给朋友" />
            </div>
          </div>
        </div>
      </article>
      <ArticleFooterCta />
    </XPage>
  )
}
