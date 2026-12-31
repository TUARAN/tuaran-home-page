import { OPENCLAW_ACHIEVEMENT_COUNT, OPENCLAW_ACHIEVEMENTS } from './openClawAchievements.js'
import { OWNER_CERTIFICATIONS } from './ownerCertifications.js'
import { PUBLISHED_WORKS } from './publishedWorks.js'
import { getContactChannel } from './contactChannels.js'

const email = getContactChannel('email')
const wechat = getContactChannel('wechat')
const github = getContactChannel('github')
const linkedin = getContactChannel('linkedin')
const juejin = getContactChannel('juejin')

export const RESUME_PATH = '/about/resume'
export const RESUME_CANONICAL = 'https://2aran.com/about/resume'
export const RESUME_TITLE = '涂阿燃｜AI 应用工程师求职简历'
export const RESUME_DESCRIPTION =
  '涂阿燃（TUARAN），现任职于某大型央企，从事通信业务研发和企业智能体交付。代表项目包括结算智核官、大互动智能体和芒果卡智能体。'

export const resumeProfile = {
  name: '涂阿燃',
  nameEn: 'TUARAN',
  aliases: ['掘金安东尼', '安东尼404', '安东尼与AI'],
  headline: 'AI Harness 工程师 · AI 前沿部署工程师（FDE）',
  location: '广州',
  intent: '智能体运行时与工具编排、企业智能体部署与交付',
}

export const resumeSummary =
  '现任职于某大型央企，从事通信业务研发、智能体部署与项目交付。我用 Harness 管理智能体能读到的上下文、能调用的工具和需要人工确认的动作。验收时逐项核对执行证据，例如平台收稿回执、消息送达记录和结算报表。'

export const resumeMetrics = [
  { value: String(OPENCLAW_ACHIEVEMENT_COUNT), label: 'OpenClaw 合并 PR' },
  { value: '11', label: '长文分发平台' },
  { value: '3', label: '结算 Skill 类别' },
]

export const resumeContacts = [
  { label: '邮箱', value: email.value, href: email.href },
  { label: '微信', value: wechat.value },
  { label: '主页', value: '2aran.com', href: 'https://2aran.com' },
  { label: 'GitHub', value: 'github.com/TUARAN', href: github.href },
  { label: '领英', value: 'linkedin.com/in/涂阿燃-tuaran-473841210', href: linkedin.href },
  { label: '掘金', value: juejin.value, href: juejin.href },
]

export const resumeSkills = [
  { label: 'Agent Harness', items: ['工具调用与权限', 'MCP', '上下文预算', '会话记忆', '超时与重试'] },
  { label: '多智能体协作', items: ['任务拆分', '资料溯源', '人工确认', '分发回执与复盘'] },
  { label: '部署与运维', items: ['OpenClaw', '容器镜像', '宿主机进程管理', '网络与端口排障'] },
  { label: '评测与安全', items: ['意图路由', '隔离回放', '越权拦截', '消息审计', '回归验证'] },
]

export const resumeExperience = [
  {
    org: '某大型央企',
    title: '工程研发与项目交付',
    period: '2021 — 至今',
    bullets: [
      '参与通信智能体与 5G 消息通道联调，验证流式回复分片、轮询和会话同步，跟进异常场景回归。',
      '在企业智能体平台上完成智能体服务的镜像构建、更新和部署。排查容器监听端口与宿主机映射不一致的问题，从平台入口验证模型服务可用。',
      '参与通信业务月度考核与结算，协调业务方、研发和合作伙伴复核争议数据，把反复出现的统计口径差异整理成核对规则。',
    ],
  },
  {
    org: '某大型互联网企业',
    title: '软件研发',
    period: '2019 入职',
    bullets: ['参与产品研发与版本交付。自 2019 年起持续撰写技术文章，2020 年获评掘金优秀作者。'],
  },
]

export const resumeProjects = [
  {
    name: '大互动智能体',
    focus: '多智能体写作与执行控制',
    href: 'https://x.2aran.com/theory#loop-harness',
    bullets: [
      '采集助手整理选题和原文出处，写作助手转译成稿。按原文链接去重，校对事实与数字，人工确认后由浏览器智能体分平台投稿。',
      '将规划器的单条用户消息控制在 7,000 字符预算内。超限时先移除早期摘要，再从最旧的对话轮次开始裁剪，优先保留当前任务和工具结果。',
      '单轮规划默认限制为 4 步、45 秒。只读工具直接执行，写操作先请求确认。宿主机用独立浏览器配置隔离登录态，遇到验证码交还用户操作。',
      '长文分发覆盖 11 个平台。2026 年 12 月 18 日的台账记录了 95 个任务、232 条平台回报，其中 101 条标记为已发布。草稿和审核中记录单独统计。',
    ],
  },
  {
    name: '芒果卡智能体',
    focus: '用户意图与会话安全',
    bullets: [
      '区分套餐查询、节目推荐和拒绝营销等意图。追问“第二个”时按上轮顺序定位节目，换题后停止沿用旧推荐。无权查询个人套餐时只提供查询入口。',
      '发布前在宿主机启动隔离子进程，模拟 6 组用户会话，接入真实模型和检索服务，不加载短信投递进程。',
      '用 10 道问答题回放多轮对话，另测拒收卡片等 8 种业务场景。逐题核对事实和误推荐，记录耗时与模型调用次数，单独验证手机送达。',
    ],
  },
  {
    name: '结算智核官',
    focus: '企业工作流与 Skill 交付',
    bullets: [
      '把材料核对、报表生成、邮件发送、签署下发等 6 个任务归为 3 类 Skill，接入内部办公工具验证，结算材料留在企业环境内处理。',
      '将新旧合同分开统计，统一编号核对规则。缺少新合同记录时中止生成并提示补齐，防止漏算。修复汇总列错位及文档公式兼容问题。',
      '在签署下发前增加脚本语法检查和文件预览，供经办人复核生成结果。',
    ],
  },
]

export const resumeWriting = {
  summary: '累计公开内容 1,500 余篇，技术内容阅读量达千万级。',
}

export const resumeWorks = PUBLISHED_WORKS.map((work) => ({
  title: work.title,
  meta: `${work.type} · ${work.year} · ${work.status}`,
  href: work.href,
}))

const featuredPullRequests = new Set(['169537', '170527', '120104', '98320'])

export const resumeOpenSource = {
  title: `OpenClaw 贡献者 · ${OPENCLAW_ACHIEVEMENT_COUNT} 个 PR 已合并至 main`,
  href: 'https://github.com/openclaw/openclaw/pulls?q=is%3Apr+author%3ATUARAN+is%3Amerged',
  items: OPENCLAW_ACHIEVEMENTS.map((item) => ({
    featured: featuredPullRequests.has(item.number),
    title: item.title.replace(/^OpenClaw PR /, 'PR '),
    href: item.url,
  })),
}

export const resumeEducation = [
  {
    school: '华南师范大学',
    degree: '本科',
    period: '2018 年毕业',
    note: '2016 年开始系统学习编程。',
  },
]

export const resumeCertifications = OWNER_CERTIFICATIONS.map(({ id, name, org, note, href }) => ({
  featured: id.startsWith('alibaba-cloud-acp-') || id.startsWith('pmp-'),
  name,
  org,
  note,
  href,
}))

export const resumeSameAs = [
  'https://github.com/TUARAN',
  'https://www.linkedin.com/in/%E6%B6%82%E9%98%BF%E7%87%83-tuaran-473841210/',
  'https://juejin.cn/user/1521379823340792',
  'https://blog.csdn.net/aifs2025',
  'https://blog.51cto.com/u_15298598',
  'https://www.xiaohongshu.com/user/profile/68b313f9000000001901d07e',
]

const settlement = {
  title: '结算智核官　｜　合同核对与报表生成',
  bullets: [
    '将材料核对、报表生成、邮件发送、签署下发等 6 项任务整理成 3 类可复用技能，接入企业内部办公工具，结算材料在企业环境内处理。',
    '按合同编号分别核对新旧合同。发现新合同记录缺失时，程序暂停生成报表并提示补齐。签署前提供文件预览，供经办人复核。',
  ],
}
const mango = {
  title: '芒果卡智能体　｜　多轮对话与消息联调',
  bullets: [
    '处理套餐查询、节目推荐和拒收营销消息等意图。用户追问“第二个”时按上轮顺序定位节目，切换话题后停止沿用旧推荐，避免答非所问。',
    '回放 6 组会话，检查套餐查询权限和拒收逻辑。测试时关闭短信投递，单独联调 5G 消息的流式回复、轮询和会话同步。',
  ],
}
const distribution = {
  title: '大互动智能体　｜　多平台内容分发',
  bullets: [
    '将选题采集、原文去重、写作和投稿分给不同助手。只读工具可直接运行，投稿前由用户确认，遇到验证码时交还用户操作。',
    '支持向 11 个平台分发长文。2026 年 12 月 18 日，95 个任务共收到 232 条平台回报，其中 101 条标记为已发布，草稿与审核中状态单独统计。',
  ],
}

export const editions = {
  apply: {
    label: '投递版',
    path: RESUME_PATH,
    role: 'AI 应用工程师（企业智能体方向）',
    skills: [
      '参与通信业务研发、5G 消息联调、智能体部署和结算报表核对。',
      '使用 MCP 接入工具，设置读写权限和人工确认步骤，通过隔离回放验证多轮对话。',
      `向 OpenClaw 提交的 ${OPENCLAW_ACHIEVEMENT_COUNT} 个 PR 已合并，涉及工具结果去重、模型回退和消息重试。`,
    ],
    duties: ['参与月度结算，协调业务方、研发和合作伙伴复核争议数据，将统计口径差异整理为核对规则。', '参与产品研发与版本交付。'],
    projects: [settlement, mango, distribution],
  },
  agent: {
    label: 'AI Agent 版',
    path: RESUME_PATH + '/agent',
    role: 'AI Agent 工程师（工具编排与运行时）',
    skills: [
      '使用 MCP 接入工具，控制历史消息长度、执行步数和超时时间。',
      '通过隔离进程回放多轮对话，分开验证模型回答、工具调用和消息送达。',
    ],
    duties: ['构建并部署智能体服务镜像，排查容器监听端口与宿主机端口映射不一致的问题，从企业平台入口验证服务可用性。', ''],
    projects: [
      {
        title: distribution.title,
        bullets: [
          distribution.bullets[0],
          '为规划器设置 7,000 字符的单条消息上限，超限时先删早期摘要，再裁剪最旧对话，保留当前任务和工具结果。单轮最多执行 4 步，默认超时 45 秒。',
          distribution.bullets[1],
        ],
      },
      {
        title: mango.title,
        bullets: [mango.bullets[0], '在隔离进程中模拟 6 组会话，接入真实模型和检索服务，关闭短信投递。用 10 道问答题和 8 种业务场景检查回答准确性与误推荐，另行验证手机送达。'],
      },
    ],
    extra: {
      title: '开源贡献',
      heading: `OpenClaw　｜　${OPENCLAW_ACHIEVEMENT_COUNT} 个 PR 已合并至主分支`,
      bullets: ['修复延迟返回的工具结果重复进入模型上下文的问题（#169537）。', '修复模型回退失效问题（#170527），限制异常消息的重试次数（#120104）。'],
    },
  },
  general: {
    label: '综合版',
    path: RESUME_PATH + '/general',
    role: '软件研发工程师（AI 应用与前端工程）',
  },
}

export const webProject = {
  name: '涂阿燃的网络日志',
  focus: '前端开发与内容管理',
  href: 'https://2aran.com',
  bullets: [
    '使用 React 和 Next.js 开发文章阅读页和发布后台。读者可按主题浏览文章、调研与资源，作者可在后台编辑正文、上传图片和管理发布状态。',
    '将站点部署到 Cloudflare Pages，用 D1 保存文章，R2 存储图片。发布文章时同步更新内容索引，供读者检索。',
  ],
}
