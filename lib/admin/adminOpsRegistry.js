export const AGENT_OPS_ROOT = '/Users/tuaran/Documents/codex/agent-ops'
export const AGENT_OPS_EXTERNAL_URL = 'https://ops.2aran.com/'
export const AGENT_OPS_LOCAL_URL = 'http://localhost:4179'
export const AUTOMATION_ARCHIVE_SETTING_KEY = 'automation:archive:v1'
export const AUTOMATION_STALE_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

export function automationScheduleStatus(item) {
  if (item?.status) return item.status
  return item?.autoRun ? 'active' : 'on_demand'
}

export function normalizeArchiveMap(value) {
  let source = value
  if (typeof source === 'string') {
    try {
      source = JSON.parse(source)
    } catch {
      source = null
    }
  }
  if (!source || typeof source !== 'object' || Array.isArray(source)) return {}
  const map = {}
  for (const [id, entry] of Object.entries(source)) {
    if (!id || !entry || typeof entry !== 'object') continue
    const note = String(entry.note || '').replace(/\s+/g, ' ').trim().slice(0, 300)
    if (!note) continue
    map[id] = {
      note,
      archivedAt: Number(entry.archivedAt) || 0,
      archivedBy: String(entry.archivedBy || '').slice(0, 80),
    }
  }
  return map
}

export function automationIdleDays(item, now = Date.now()) {
  const at = Number(item?.lastRunAt)
  if (!Number.isFinite(at) || at <= 0) return null
  if (at > now) return 0
  return Math.floor((now - at) / DAY_MS)
}

export function automationBoardState(item, now = Date.now()) {
  if (item?.archived) return { key: 'archived', label: '已归档', tone: 'neutral' }
  if (item?.status === 'paused') return { key: 'paused', label: '已暂停', tone: 'neutral' }
  const conclusion = String(item?.lastConclusion || '')
  if (conclusion === 'running') return { key: 'running', label: '运行中', tone: 'info' }
  if (conclusion === 'failure' || item?.incident) return { key: 'failed', label: '失败', tone: 'danger' }
  const idleDays = automationIdleDays(item, now)
  if (item?.stale === true || (idleDays !== null && idleDays >= AUTOMATION_STALE_DAYS)) {
    return { key: 'stale', label: '异常', tone: 'warning', idleDays }
  }
  if (conclusion === 'success') return { key: 'success', label: '正常', tone: 'success' }
  return { key: 'unknown', label: '未测', tone: 'neutral' }
}

export function automationItemMatches(item, filters = {}, skip = '') {
  const repository = filters.repository || 'all'
  const scope = filters.scope || 'all'
  const schedule = filters.schedule || 'all'
  const risk = filters.risk || 'all'
  const review = filters.review || 'all'
  const archived = filters.archived || 'all'
  if (skip !== 'repository' && repository !== 'all' && item?.repository !== repository) return false
  if (skip !== 'scope' && scope !== 'all' && item?.scope !== scope) return false
  if (skip !== 'schedule' && schedule !== 'all' && automationScheduleStatus(item) !== schedule) return false
  if (skip !== 'risk' && risk !== 'all' && item?.riskLevel !== risk) return false
  if (skip !== 'review' && review !== 'all') {
    const wantsReview = review === 'required'
    if (Boolean(item?.reviewRequired) !== wantsReview) return false
  }
  if (skip !== 'archived' && archived !== 'all') {
    if (archived === 'active' && item?.archived) return false
    if (archived === 'archived' && !item?.archived) return false
    if (archived === 'stale' && (item?.archived || !item?.stale)) return false
  }
  return true
}

export function filterAutomationRegistry(items, filters = {}) {
  return (items || []).filter((item) => automationItemMatches(item, filters))
}

export function automationFocusTarget(items, taskId, pageSize = 10) {
  const id = String(taskId || '').trim()
  if (!id) return null
  const index = (items || []).findIndex((item) => item.id === id)
  if (index < 0) return null
  const size = Math.max(1, Number(pageSize) || 10)
  return { id, index, page: Math.floor(index / size) + 1 }
}

export function countAutomationFacet(items, filters, skip, predicate) {
  return (items || []).filter((item) => automationItemMatches(item, filters, skip) && predicate(item)).length
}

export const AUTOMATION_REGISTRY = [
  {
    id: 'changelog-deepseek-update',
    name: '更新日志自动归纳',
    repository: 'tuaran-home-page',
    scope: 'cloud',
    trigger: '每周三、周六 09:37（北京）',
    entry: 'https://github.com/TUARAN/tuaran-home-page/actions/workflows/changelog-update.yml',
    lastRun: '2026-09-16 09:52 失败（DeepSeek 空响应）',
    successRate: '最近 4 次失败',
    artifacts: ['周更新', '月度摘要', '季度摘要', '年度摘要', 'Git 提交'],
    riskLevel: 'medium',
    autoRun: true,
    reviewRequired: false,
    description: '读取上次游标之后的非合并提交，复用仓库 DEEPSEEK_API_KEY 和 deepseek-v4-flash 生成结构化归纳；校验通过后更新日志并由 GitHub Actions 自动提交。同一周内再次运行会修订现有条目。',
  },
  {
    id: 'pages-deploy-alert',
    name: 'Cloudflare Pages 部署失败告警',
    repository: 'tuaran-home-page',
    scope: 'cloud',
    trigger: 'GitHub deployment_status / Cloudflare Pages check 失败时',
    entry: 'https://github.com/TUARAN/tuaran-home-page/actions/workflows/pages-deploy-alert.yml',
    lastRun: '尚无运行记录',
    successRate: '尚无记录',
    artifacts: ['站长消息中心告警', '部署日志链接'],
    riskLevel: 'high',
    autoRun: true,
    reviewRequired: false,
    description:
      'Cloudflare Pages 构建失败后线上仍停留在上一成功版本，站点探活不会报警。此任务监听 GitHub 收到的 Pages 部署失败状态，写入消息中心「自动化监控」。同一环境与 commit 只告警一次。',
  },
  {
    id: 'github-auto-follow',
    name: 'GitHub 自动 Follow',
    repository: 'github-auto-follow',
    scope: 'cloud',
    trigger: '云端定时 / 事件触发',
    entry: 'GitHub API 自动化',
    lastRun: '尚无运行记录',
    successRate: '尚无记录',
    artifacts: ['follow 记录', '目标账号清单', 'API 响应日志'],
    riskLevel: 'high',
    autoRun: true,
    reviewRequired: true,
    description: '云端自动执行 GitHub follow 动作，必须限制频率、白名单和失败重试。',
  },
  {
    id: 'frontendnext-hourly-ingest',
    name: 'FrontendNext 每时抓取更新',
    repository: 'frontend-weekly-digest-cn',
    scope: 'cloud',
    trigger: '每小时',
    entry: 'https://frontendnext.com/',
    lastRun: '尚无运行记录',
    successRate: '尚无记录',
    artifacts: ['抓取快照', '新增链接', '去重记录'],
    riskLevel: 'medium',
    autoRun: true,
    reviewRequired: false,
    description: '云端定时抓取前端与 AI Agent 信息源，更新 FrontendNext 小时级情报池。',
  },
  {
    id: 'frontendnext-daily-brief',
    name: 'FrontendNext 每日汇总',
    repository: 'frontend-weekly-digest-cn',
    scope: 'cloud',
    trigger: '每日',
    entry: 'https://frontendnext.com/',
    lastRun: '尚无运行记录',
    successRate: '尚无记录',
    artifacts: ['每日摘要', '候选选题', '发布草稿'],
    riskLevel: 'medium',
    autoRun: true,
    reviewRequired: true,
    description: '基于小时级抓取结果生成每日汇总，进入人工确认后发布或归档。',
  },
  {
    id: 'autopilot-security-scan',
    name: '站点安全巡检（Autopilot）',
    repository: 'tuaran-home-page',
    scope: 'cloud',
    adminHref: '/admin/autopilot-scans',
    trigger: '每周一 09:17（北京）',
    entry: 'https://github.com/TUARAN/tuaran-home-page/actions/workflows/security-scan.yml',
    lastRun: '2026-11-02 09:23 成功（Issue #69）',
    successRate: '尚无记录',
    artifacts: ['安全报告 JSON', '待修 Issue', 'Draft PR'],
    riskLevel: 'high',
    autoRun: true,
    reviewRequired: true,
    description: 'GitHub Actions 每周扫描依赖漏洞、敏感文件与安全响应头，DeepSeek 分诊后自动建待修 Issue，可自动修复项开 Draft PR；merge 由站长人工完成。',
  },
  {
    id: 'autopilot-perf-scan',
    name: '站点性能巡检（Autopilot）',
    repository: 'tuaran-home-page',
    scope: 'cloud',
    adminHref: '/admin/autopilot-scans',
    trigger: '每两周周三 09:17（北京，偶数周）',
    entry: 'https://github.com/TUARAN/tuaran-home-page/actions/workflows/perf-scan.yml',
    lastRun: '2026-10-28 09:22 成功（Issue #68）',
    successRate: '尚无记录',
    artifacts: ['性能报告 JSON', '待修 Issue'],
    riskLevel: 'medium',
    autoRun: true,
    reviewRequired: true,
    description: '每两周扫描静态资源体积、超大源文件与构建 chunk，DeepSeek 过滤噪音并给出修复建议；涉及重构的问题保留 Issue 转人工。',
  },
  {
    id: 'autopilot-design-scan',
    name: '站点设计巡检（Autopilot）',
    repository: 'tuaran-home-page',
    scope: 'cloud',
    adminHref: '/admin/autopilot-scans',
    trigger: '每月 1 日 09:17（北京）',
    entry: 'https://github.com/TUARAN/tuaran-home-page/actions/workflows/design-scan.yml',
    lastRun: '2026-07-31 14:19 成功',
    successRate: '尚无记录',
    artifacts: ['设计报告 JSON', '修复建议'],
    riskLevel: 'low',
    autoRun: true,
    reviewRequired: true,
    description: '每月扫描 Tailwind 类审计与 img alt 可访问性，DeepSeek 汇总修复建议；info 级问题不自动建 Issue，由站长决定是否处理。',
  },
  {
    id: 'x-morning-greeting',
    name: 'X 每日内容自动发布',
    repository: 'tuaran-home-page',
    scope: 'cloud',
    adminHref: '/admin/community-actions?tab=x-publish',
    trigger: '每天 08:00—次日 07:00 共十六项 X 发布任务（北京时间）',
    entry: 'https://github.com/TUARAN/tuaran-home-page/actions/workflows/morning-greeting.yml',
    lastRun: '尚无运行记录',
    successRate: '尚无记录',
    artifacts: ['问候帖子', '朋友图文帖子', '文化短故事帖子', '加密观点帖子', '美区英文帖子', 'X 长文章', '运行日志'],
    riskLevel: 'low',
    autoRun: true,
    reviewRequired: false,
    description:
      '每天北京时间 08:00、12:00、22:00 发布问候，09:00、15:00、19:00 发布带原创配图的朋友主题帖，10:00、16:00、20:00 发布文化短故事，11:00、17:00、21:00 发布加密知识、币与走势观点、加密人物与投资理念，23:00、次日 03:00、次日 07:00 发布面向美国开发者、AI 用户和独立创作者的英文帖；浏览器插件在 14:00 随机领取一篇站内文章并发布为 X Article。后台可暂停或恢复自动发布。',
  },
  {
    id: 'engagement-bot',
    name: '站内互动',
    repository: 'tuaran-home-page',
    scope: 'cloud',
    adminHref: '/admin/engagement-bots',
    trigger: '每天 10:23（北京时间）',
    entry: 'https://github.com/TUARAN/tuaran-home-page/actions/workflows/engagement-bot.yml',
    lastRun: '尚无运行记录',
    successRate: '尚无记录',
    artifacts: ['点赞记录', 'DeepSeek 评论', '运行日志'],
    riskLevel: 'low',
    autoRun: true,
    reviewRequired: false,
    description:
      '每天 10:23 定时抽取路过读者人设，对近期文章随机点赞，并用 DeepSeek 生成短评。定时调用运行在公开站 2aran.com；后台“立即运行”运行在 admin.2aran.com，两边分别读取各自 Cloudflare 环境中的密钥。前台身份显示为「路过」，不发站长通知、不记燃币。',
  },
  {
    id: 'a-share-research-daily',
    name: 'A 股公司观察每日自动化',
    repository: 'tuaran-home-page',
    scope: 'cloud',
    adminHref: '/admin/a-share-research',
    trigger: '每天 01:00（北京）',
    entry: 'https://github.com/TUARAN/tuaran-home-page/actions/workflows/a-share-research.yml',
    lastRun: '尚无运行记录',
    successRate: '尚无记录',
    artifacts: ['公司池快照', '选题状态', 'DeepSeek 草稿', '调用台账', '后台发布'],
    riskLevel: 'medium',
    autoRun: true,
    reviewRequired: true,
    description:
      '每天北京时间 01:00 由 GitHub Actions 触发站内 POST /api/cron/a-share-research，每天只处理一家公司；单次失败时有限续跑同一家公司。任务先自动发布进入待复核已满 3 天且仍未处理的全部草稿，再同步巨潮 + 腾讯公司池、随机选题，调用 DeepSeek v4-flash（Responses API 服务端联网检索）起草公司观察。自动发布失败不会阻断当天起草。站长可在 /admin/a-share-research 查看生成失败原因、批量审核发布或退回；退回、已复核和已发布状态不会被自动发布。运行日志见 /admin/a-share-research，调用与联网检索记录见 /admin/ops?tab=calls。',
  },
  {
    id: 'crypto-research-daily',
    name: '加密资产观察每日自动化',
    repository: 'tuaran-home-page',
    scope: 'cloud',
    adminHref: '/admin/crypto-research',
    trigger: '每天 01:30（北京）',
    entry: 'https://github.com/TUARAN/tuaran-home-page/actions/workflows/crypto-research.yml',
    lastRun: '尚无运行记录',
    successRate: '尚无记录',
    artifacts: ['市值币种池', '选题状态', 'DeepSeek 草稿', '调用台账', '后台发布'],
    riskLevel: 'high',
    autoRun: true,
    reviewRequired: true,
    description:
      '每天刷新 CoinGecko 美元市值前 250 名，选择尚未完成的最高市值币种，调用 DeepSeek v4-flash 联网起草。草稿覆盖背景、发展、技术、用途、代币经济、治理、安全、监管与风险；待复核满 3 天后自动发布。',
  },
  {
    id: 'rss-feed-updates',
    name: 'RSS 订阅更新通知',
    repository: 'tuaran-home-page',
    scope: 'cloud',
    adminHref: '/admin/rss-feeds',
    trigger: '每天 09:17 / 15:17 / 21:17 / 03:17（北京时间）',
    entry: 'https://github.com/TUARAN/tuaran-home-page/actions/workflows/rss-updates.yml',
    lastRun: '尚无运行记录',
    successRate: '尚无记录',
    artifacts: ['RSS 阅读入口红点', 'rss_feed_cursors'],
    riskLevel: 'low',
    autoRun: true,
    reviewRequired: false,
    description:
      '定时抓取 /admin/rss-feeds 已上架的 RSS 源，为 RSS 阅读入口更新独立红点。打开 /resources/rss 对应源后自动消除该源提醒；首次轮询只记录 48 小时内的更新，本站源不重复提醒。',
  },
  {
    id: 'grokbot-daily-writing',
    adminHref: '/admin/daily-writing',
    name: '每日生文',
    repository: 'tuaran-home-page',
    scope: 'cloud',
    trigger: '每天 10:00（北京时间）',
    entry: 'Grokbot 云端定时任务',
    lastRun: '尚无运行记录',
    successRate: '尚无记录',
    artifacts: ['转译 2 篇', '人物 2 篇', '公司观察 2 篇', '社会观察 2 篇', '资源整理或推荐 2 篇'],
    riskLevel: 'medium',
    autoRun: true,
    reviewRequired: true,
    description: 'Grokbot 在云端每天生成 10 篇稿件，无需 Mac 在线。转译和人物沿用原有选题规则。公司观察从当天舆情中选正在被讨论的公司，与「每天一家 A 股」系列分开。社会观察从当天热榜选社会民生或公共议题，排除纯娱乐花边。资源整理或推荐优先从当天舆情选工具、仓库、教程等资源，没有合适的再选站内尚未推荐过的资源。后台尚未接入 Grokbot 的执行回报。',
  },
  {
    id: 'frontend-weekly-sync',
    adminHref: '/admin/frontend-weekly',
    name: '前端周刊',
    repository: 'frontend-weekly-digest-cn',
    scope: 'cloud',
    trigger: '周一 07:00 同步，周四 07:00 补检（北京时间）',
    entry: 'https://github.com/TUARAN/frontend-weekly-digest-cn/actions/workflows/weekly-sync.yml',
    outputHref: 'https://weekly.2aran.com/',
    lastRun: '尚无运行记录',
    successRate: '尚无记录',
    artifacts: ['周刊 Markdown', '周刊索引'],
    riskLevel: 'medium',
    autoRun: true,
    reviewRequired: false,
    description: 'GitHub Actions 从 Fresh Frontend Links 的 RSS 读取最新一期，使用 DeepSeek 根据目录生成中文标题和逐条简介，提交周刊 Markdown 并发布周刊索引。周四补检源刊是否延迟更新，也可手动补齐缺期。运行成功不代表新增一期。',
  },
  {
    id: 'openclaw-issue-pr',
    name: 'OpenClaw Issues 解决并提 PR',
    repository: 'openclaw-issue-pr-tool',
    scope: 'local',
    trigger: '手动 / 每 2 天候选扫描',
    entry: '/Users/tuaran/Documents/codex/openclaw-issue-pr-tool',
    lastRun: '尚无运行记录',
    successRate: '尚无记录',
    artifacts: ['Issue 候选清单', '修复分支', 'Pull Request'],
    riskLevel: 'high',
    autoRun: false,
    reviewRequired: true,
    description: '本地扫描 OpenClaw 低风险 issue，生成修复、运行测试，并在确认后提交 PR。',
  },
  {
    id: 'digital-employee-weekly',
    name: '数字员工周报',
    repository: 'agent-ops',
    scope: 'local',
    trigger: '每周',
    entry: '本地数字员工周报工作流',
    lastRun: '尚无运行记录',
    successRate: '尚无记录',
    artifacts: ['周报 Markdown', '任务进展摘要', '风险与下周计划'],
    riskLevel: 'medium',
    autoRun: false,
    reviewRequired: true,
    description: '汇总数字员工相关工作、自动化运行结果和下周推进计划。',
  },
  {
    id: 'syncblog-queue',
    name: '研究文章分发队列',
    repository: 'agent-ops',
    scope: 'local',
    trigger: '每日 / 手动',
    entry: AGENT_OPS_LOCAL_URL,
    lastRun: '2026/06/05 10:53',
    successRate: '尚无记录',
    artifacts: ['syncblog-queue.json', 'syncblog-queue.md'],
    riskLevel: 'medium',
    autoRun: true,
    reviewRequired: true,
    description: '把研究文章整理成分发队列，生成待同步清单和 Markdown 产物，发布前保留人工确认。',
  },
  {
    id: 'employeehub-triage',
    name: 'EmployeeHub 自动进化巡检',
    repository: 'agent-ops',
    scope: 'local',
    trigger: '每日 / 手动',
    entry: AGENT_OPS_LOCAL_URL,
    lastRun: '2026/06/05 10:53',
    successRate: '尚无记录',
    artifacts: ['employeehub-triage.json', 'employeehub-triage.md'],
    riskLevel: 'medium',
    autoRun: true,
    reviewRequired: true,
    description: '巡检 EmployeeHub 相关需求、任务和异常，沉淀下一轮自动进化建议。',
  },
  {
    id: 'blogger-metrics-summary',
    name: '博主联盟指标报告',
    repository: 'agent-ops',
    scope: 'local',
    trigger: '每日 / 每周 / 手动',
    entry: AGENT_OPS_LOCAL_URL,
    lastRun: '2026/06/05 10:53',
    successRate: '尚无记录',
    artifacts: ['blogger-metrics-summary.json', 'blogger-metrics-summary.md'],
    riskLevel: 'medium',
    autoRun: true,
    reviewRequired: true,
    description: '汇总博主联盟关键指标和阶段性变化，输出可归档的指标报告。',
  },
  {
    id: 'lead-radar',
    name: '潜在客户雷达',
    repository: 'agent-ops',
    scope: 'local',
    trigger: '每日 / 手动',
    entry: AGENT_OPS_LOCAL_URL,
    lastRun: '2026/06/05 10:53',
    successRate: '尚无记录',
    artifacts: ['lead-radar.csv', 'lead-radar.json', 'lead-radar.md'],
    riskLevel: 'medium',
    autoRun: true,
    reviewRequired: true,
    description: '扫描潜在客户线索并生成雷达结果，供后续人工筛选和跟进。',
  },
]

export const OPS_RECENT_RUNS = [
  {
    id: '2026-06-17T091812-000Z_world-cup-collect',
    taskId: 'world-cup-collect',
    taskName: '世界杯比分采集',
    repository: 'agent-ops',
    status: 'success',
    reviewStatus: 'not_required',
    startedAt: '2026-06-17T09:18:12.000Z',
    durationMs: 1512,
    artifacts: ['wc_matches (104)', 'wc_standings (40)', 'wc_scorers (25)'],
  },
  {
    id: '2026-07-31T142013Z_autopilot-security',
    taskId: 'autopilot-security-scan',
    taskName: '站点安全巡检（Autopilot）',
    status: 'success',
    reviewStatus: 'pending_review',
    startedAt: '2026-07-31T14:18:39.000Z',
    durationMs: 94000,
    artifacts: ['security-2026-07-31.json', 'Issue #47', 'PR #48'],
  },
  {
    id: '2026-07-31T142007Z_autopilot-performance',
    taskId: 'autopilot-perf-scan',
    taskName: '站点性能巡检（Autopilot）',
    status: 'success',
    reviewStatus: 'pending_review',
    startedAt: '2026-07-31T14:18:41.000Z',
    durationMs: 86000,
    artifacts: ['performance-2026-07-31.json', 'Issue #46'],
  },
  {
    id: '2026-07-31T141956Z_autopilot-design',
    taskId: 'autopilot-design-scan',
    taskName: '站点设计巡检（Autopilot）',
    status: 'success',
    reviewStatus: 'not_required',
    startedAt: '2026-07-31T14:18:45.000Z',
    durationMs: 71000,
    artifacts: ['design-2026-07-31.json', '8 处 alt 建议'],
  },
  {
    id: '2026-06-05T025353-252Z_content-sync',
    taskId: 'syncblog-queue',
    taskName: '研究文章分发队列',
    status: 'success',
    reviewStatus: 'approved',
    startedAt: '2026-06-05T02:53:53.254Z',
    durationMs: 44,
    artifacts: ['syncblog-queue.json', 'syncblog-queue.md'],
  },
  {
    id: '2026-06-05T025320-802Z_employeehub-evolve',
    taskId: 'employeehub-triage',
    taskName: 'EmployeeHub 自动进化巡检',
    status: 'success',
    reviewStatus: 'pending_review',
    startedAt: '2026-06-05T02:53:20.803Z',
    durationMs: 121,
    artifacts: ['employeehub-triage.json', 'employeehub-triage.md'],
  },
  {
    id: '2026-06-05T025320-800Z_blogger-metrics',
    taskId: 'blogger-metrics-summary',
    taskName: '博主联盟指标报告',
    status: 'success',
    reviewStatus: 'pending_review',
    startedAt: '2026-06-05T02:53:20.802Z',
    durationMs: 49,
    artifacts: ['blogger-metrics-summary.json', 'blogger-metrics-summary.md'],
  },
  {
    id: '2026-06-05T025313-095Z_lead-radar',
    taskId: 'lead-radar',
    taskName: '潜在客户雷达',
    status: 'success',
    reviewStatus: 'pending_review',
    startedAt: '2026-06-05T02:53:13.097Z',
    durationMs: 50,
    artifacts: ['lead-radar.csv', 'lead-radar.json', 'lead-radar.md'],
  },
]

export function registryEntryText(item) {
  return JSON.stringify(
    {
      id: item.id,
      name: item.name,
      repository: item.repository,
      scope: item.scope,
      trigger: item.trigger,
      entry: item.entry,
      lastRun: item.lastRun,
      successRate: item.successRate,
      artifacts: item.artifacts,
      riskLevel: item.riskLevel,
      autoRun: item.autoRun,
      status: automationScheduleStatus(item),
      reviewRequired: item.reviewRequired,
      archived: Boolean(item.archived),
      archiveNote: item.archiveNote || '',
      archivedAt: item.archivedAt || null,
    },
    null,
    2
  )
}
