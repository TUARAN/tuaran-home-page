/**
 * Grokbot 秘籍 playbook 数据。
 * 公开页渲染用；执行前以当次对话里写明的规则为准。
 */

export const GROKBOT_PLAYBOOK_VERSION = '2026-12-08'

/** 页顶导语（与 XPage intro 对齐口径） */
export const grokbotPlaybookTagline =
  '用法秘籍：按关注类或发帖类选用指令；复制整段交给 Grokbot；确认前不代发；执行者写 Grokbot。'

/** 关注类 · 现行主路径：筛「更可能回关」清单，站长人工回关 */
export const grokbotFollowFriendSignals = [
  {
    id: 'FF-01',
    signal: '交朋友 / 互关意愿',
    threshold: '简介或近期帖文体现愿意互关、交朋友（含坦诚运营的「懒 v」类账号）',
    action: '列入候选清单，附一句入选理由',
  },
  {
    id: 'FF-02',
    signal: '大互动日历 top10',
    threshold: '落在本人大互动日历某自然日互动前十',
    action: '优先列入；附日历日期与互动类型',
  },
  {
    id: 'FF-03',
    signal: '近期双向互动',
    threshold: '近 30 天有过双向公开互动（回复、引用、点赞等）',
    action: '列入候选；附最近一次互动摘要',
  },
  {
    id: 'FF-04',
    signal: '已关注我但未互关',
    threshold: '对方关注我，我尚未回关，且未命中排除信号',
    action: '列入候选；标注「待回关」',
  },
  {
    id: 'FF-05',
    signal: '同圈常读 / 蓝 V',
    threshold: '本领域常读作者、认证或机构号，内容与站点人格相关',
    action: '列入候选；附认证或主题依据',
  },
]

/** 发帖类 · 可扩展类型槽 */
export const grokbotPostTypeSlots = [
  {
    id: 'elon-watch',
    status: 'active',
    title: '马斯克动态观察',
    summary: '工作日三次抓取相关公开动态，整理观察要点与中文转述草稿；确认后走自动分发任务台，不自动发帖。',
    schedule: [
      { slot: '工作日 10:00', zone: 'Asia/Shanghai', focus: '早间公开动态与隔夜要点' },
      { slot: '工作日 14:00', zone: 'Asia/Shanghai', focus: '午间跟进与补充上下文' },
      { slot: '工作日 18:00', zone: 'Asia/Shanghai', focus: '收束当日观察，产出转述草稿' },
    ],
    channels: ['掘金沸点', '知乎想法', '微博'],
    distributionNote:
      '转述草稿确认后，由站长在后台「自动分发任务台」新建或领取对应槽位发布；Grokbot 不代发，页上也不写领取令牌或任务编号。',
    paraphraseHint:
      '用中文转述观察要点，不写长文；各渠道可共用核心句，按平台口吻微调；不含外链堆砌与未经核实的推测。',
  },
  {
    id: 'daily-thanks',
    status: 'placeholder',
    title: '每日互动感谢',
    summary: '按日历汇总双向互动，生成感谢短帖草稿（槽位预留，规则待补）。',
  },
  {
    id: 'opinion-short',
    status: 'placeholder',
    title: '观点短动态',
    summary: '从已读内容与互动中提炼短观点，多平台短文草稿（槽位预留，规则待补）。',
  },
  {
    id: 'custom',
    status: 'placeholder',
    title: '自定义',
    summary: '站长自拟主题与渠道约束的发帖实验（槽位预留）。',
  },
]

const grokbotExperimentRecordNovDec = {
  id: '2026-11-25-12-03',
  title: '2026-11-25～12-03 · 107 批',
  summary: '2026-11-25～12-03 · 成功取关 1743 · 队列已清空，本轮例行已暂停',
  theme: '把「没回关就取关」交给 Grokbot 连续执行的实验',
  account: '@tarsixseveneig1',
  window:
    '2026-11-25 12:39:15 至 2026-12-03 12:12:31（Asia/Shanghai），共 9 天、107 批',
  snapshot:
    '2026-11-25 12:39:15 起锁；已采集完毕 9922 人；开始时公开关注 9960；候选已锁 1782；不纳入快照后新增关注',
  results: '成功取关 1743，跳过 39，失败 0，待处理 0',
  skipReasons:
    '预检未操作；当时已回关则保留；实时查不到目标 id 或关系证据不足则不动',
  publicFollowing:
    '第 1 批开始 9960，第 107 批结束 8682。净可见下降小于 1743，是因为站长同时在关注别人，批间计数会回升，不作为异常',
  followers: '10458 → 10499',
  cadence:
    '每天（含周末）08:00–19:30（Asia/Shanghai）每 30 分钟一批；约 11-25 至 11-27 初每批上限 10，其后多为 20',
  byDay:
    '11-25 5/50/4；11-26 15/150/9；11-27 14/173/4；11-28 13/260/8；11-29 14/268/7；11-30 13/238/1；12-01 14/280/6；12-02 13/260/0；12-03 6/64/0',
  status: '队列已清空，本轮例行已暂停',
}

const grokbotExperimentRecordDec04 = {
  id: '2026-12-04',
  title: '2026-12-04 · 4 批',
  summary: '2026-12-04 · 成功取关 50 · 停在第 4 批边界，未开第 5 批',
  theme:
    '按 2026-12-03 规则包，在同一快照上继续治理 following（连续取关，不要先出名单再确认）',
  account: '@tarsixseveneig1',
  window: '2026-12-04 14:17 至 15:38（Asia/Shanghai），共 4 批',
  snapshot:
    '仍锁定 2026-11-25 12:39:15（Asia/Shanghai）；不纳入快照后新增关注；未覆盖旧 107 批进度',
  results: '成功取关 50，跳过 128，失败 0',
  scope: '未发帖；仅处理 following，未动 followers',
  publicFollowing:
    '全量分页独立核对：第 1 批后 8694，第 2 批后 8691，第 3 批后 8668，第 4 批后 8656。第 1 批开始时的公开关注数未独立核对，不在此写出。第 3 批执行期间，冻结账号也会从列表消失，且存在快照后新增关注（非本次运行纳入），故 8691 → 8668 不能简单理解为净减 23。',
  cadence: '单批上限 50，未放宽标准凑数',
  byBatch: '第 1 批 12/37；第 2 批 3/80；第 3 批 23/6；第 4 批 12/5',
  status:
    '停在第 4 批边界，没有开第 5 批。回执认为同一快照内已无证据充足可取关账号；互关与互动日历保留未经调度独立核完。',
}

/** 公开页实验记录（新在前）；单条字段勿擅自改口 */
export const grokbotExperimentRecords = [
  grokbotExperimentRecordDec04,
  grokbotExperimentRecordNovDec,
]

/** @deprecated 兼容导入；等同 2026-11-25～12-03 那条 */
export const grokbotExperimentRecord = grokbotExperimentRecordNovDec

export const grokbotLayers = [
  {
    level: 'L0',
    name: '权限与红线',
    scope: '谁能动、能动什么',
    deliverable: '绑定 X 后的操作边界说明',
    gate: '只处理 following；不动 followers；确认前不代发帖；不擅自扩大范围',
  },
  {
    level: 'L1',
    name: '策略目标',
    scope: '这批清理要达成什么',
    deliverable: '目标句 + 本轮批次上限',
    gate: '目标与站点账号人格一致（运营号 / 个人号分开写）',
  },
  {
    level: 'L2',
    name: '分类规则',
    scope: '取关、保留、灰区',
    deliverable: '规则编号表（UF / RT / GZ）',
    gate: '保留规则优先于取关规则；冲突进灰区',
  },
  {
    level: 'L3',
    name: '批次执行',
    scope: '按规则筛 following → 连续取关',
    deliverable: '每批执行回执（成功 / 跳过 / 失败）',
    gate: '候选锁定于快照时刻；已回关或证据不足则跳过；单批上限内连续执行',
  },
  {
    level: 'L4',
    name: '质量闭环',
    scope: '抽检、误伤、记录',
    deliverable: '复盘表 + 日历执行记录',
    gate: '误伤超阈值暂停下一批',
  },
]

export const grokbotUnfollowRules = [
  {
    id: 'UF-01',
    tier: '硬取关',
    signal: '未回关',
    threshold:
      '对方尚未回关（候选锁定于快照开始时刻；快照之后新增的关注不纳入本轮）',
    action: '未回关则执行取关；当时已回关则跳过',
    evidence: 'Grokbot 核对 following 与互关关系',
    exception: '命中任一保留规则则不取关；实时查不到目标 id 或关系证据则跳过',
  },
  {
    id: 'UF-02',
    tier: '硬取关',
    signal: '长期不活跃',
    threshold: '对方 ≥180 天无公开帖，且非保留名单',
    action: '按规则连续执行取关',
    evidence: '最近推文时间或「无公开活动」说明',
    exception: '曾因高价值讨论被站长标记保留',
  },
  {
    id: 'UF-03',
    tier: '硬取关',
    signal: '辱骂 / 骚扰',
    threshold: '针对本人的侮辱、威胁、人身攻击（不含纯观点分歧）',
    action: '优先按规则连续取关',
    evidence: '原文摘录或帖子链接',
    exception: '已道歉且后续无复发 → 转灰区人工判',
  },
  {
    id: 'UF-04',
    tier: '硬取关',
    signal: '僵尸营销',
    threshold: '批量模板帖、鱼塘号特征、昵称头像引流模式',
    action: '按规则连续执行取关',
    evidence: '重复话术样例',
    exception: '实名合作方误报 → 加白名单',
  },
  {
    id: 'UF-05',
    tier: '软取关',
    signal: '低质量单向关注',
    threshold: '关注后从未互动，且粉丝/关注比极端异常',
    action: '低优先级，放每批末尾连续处理',
    evidence: '关注时间与互动计数',
    exception: '新关注 14 天内不处理',
  },
]

export const grokbotRetainRules = [
  {
    id: 'RT-01',
    tier: '强制保留',
    signal: '建设性批评',
    threshold: '批评具体、可核对，非辱骂',
    action: '不因「未回关」单独取关',
    evidence: '引文 + 你的回复记录',
    exception: '后续转为 UF-03 辱骂 → 重新评估',
  },
  {
    id: 'RT-02',
    tier: '强制保留',
    signal: '互动前十',
    threshold: '落在大互动日历某自然日 top10',
    action: '本周期保留',
    evidence: '日历日期 + 互动次数',
    exception: '明确垃圾互动（刷量）→ 灰区',
  },
  {
    id: 'RT-03',
    tier: '强制保留',
    signal: '互关且活跃',
    threshold: '互关，近 30 天有双向公开互动',
    action: '保留（已回关则不取关）',
    evidence: '互动类型拆分',
    exception: '互关但仅广告互粉 → UF-04',
  },
  {
    id: 'RT-04',
    tier: '强制保留',
    signal: '站长白名单',
    threshold: '合作方、同事、家人等显式点名',
    action: '保留至人工改名单',
    evidence: '白名单表 / 对话里 @ 列表',
    exception: '账号被盗或转卖 → 人工剔除',
  },
  {
    id: 'RT-05',
    tier: '建议保留',
    signal: '认证与高相关领域',
    threshold: '蓝V / 机构 / 本领域常读作者',
    action: '默认保留，除非命中 UF-03',
    evidence: '认证状态 + 近帖主题',
    exception: '长期无关广告号 → UF-02',
  },
]

export const grokbotGrayRules = [
  {
    id: 'GZ-01',
    cue: '潜水老粉',
    condition: '长期不活跃，但历史上有过高价值对话',
    resolution: '人工二选一：保留观察期 60 天，或取关并私信说明',
    owner: '站长',
  },
  {
    id: 'GZ-02',
    cue: '观点冲突',
    condition: '立场对立但未辱骂',
    resolution: '默认保留；若噪音过高可静音而非取关',
    owner: '站长',
  },
  {
    id: 'GZ-03',
    cue: '规则冲突',
    condition: '同时命中 UF 与 RT',
    resolution: 'RT 优先；仍无法判定则本账号跳过，不改规则措辞',
    owner: '站长 + Grokbot 复述冲突点',
  },
  {
    id: 'GZ-04',
    cue: '证据不足',
    condition: 'Grokbot 无法确认目标 id 或互关关系',
    resolution: '跳过且不操作；下批可重试',
    owner: 'Grokbot 补证据',
  },
]

export const grokbotBatchPhases = [
  {
    phase: 'P1',
    step: '写规则',
    grokbot: '复述 L1 目标 + 挂载 UF/RT/GZ 表',
    human: '改措辞直到无歧义',
    output: '规则包',
  },
  {
    phase: 'P2',
    step: '锁定候选',
    grokbot: '按快照时刻锁定 following 候选集（快照后新增关注不纳入）',
    human: '—',
    output: '锁定规模摘要',
  },
  {
    phase: 'P3',
    step: '筛+执行',
    grokbot: '按规则核对：保留优先；未回关且无保留则取关；已回关或证据不足则跳过',
    human: '设定单批上限与执行窗口',
    output: '连续执行回执',
  },
  {
    phase: 'P4',
    step: '累计',
    grokbot: '汇总本批成功 / 跳过 / 失败与剩余队列',
    human: '必要时调批次上限',
    output: '批次日志',
  },
  {
    phase: 'P5',
    step: '发帖',
    grokbot: '可生成说明帖草稿',
    human: '确认前不代发',
    output: '草稿（可选）',
  },
  {
    phase: 'P6',
    step: '复盘',
    grokbot: '汇总取关数、误报申诉',
    human: '填 QC 表、写日历记录',
    output: '复盘行',
  },
]

export const grokbotQualityChecks = [
  {
    id: 'QC-01',
    item: '执行留痕',
    metric: '每批有可核对回执',
    pass: '成功 / 跳过 / 失败计数齐全，并与批次日志一致',
    fail: '补记后再开新批',
    record: '批次日志时间戳',
  },
  {
    id: 'QC-02',
    item: '理由可审计',
    metric: '跳过与成功是否含规则编号 + 证据',
    pass: '≥95% 行有编号；灰区 100% 有说明',
    fail: '退回补证据后再执行',
    record: '回执附加「理由」列',
  },
  {
    id: 'QC-03',
    item: '误伤抽检',
    metric: '执行后 24h 抽检',
    pass: '抽检 ≥min(10,5%) 无 RT 类误伤',
    fail: '暂停扩大批次；回滚误取关',
    record: '抽检表 + 回关记录',
  },
  {
    id: 'QC-04',
    item: '批次节奏',
    metric: '单批取关人数',
    pass: '首场景 ≤50，熟练后 ≤200，周增幅 ≤30%',
    fail: '拆批或隔周再开',
    record: '批次日志',
  },
  {
    id: 'QC-05',
    item: '日历留痕',
    metric: '大互动日历 Grokbot 执行记录',
    pass: '日期、批次数、取关数、备注',
    fail: '补记后再开新批',
    record: '/calendar 对应账号行',
  },
  {
    id: 'QC-06',
    item: '对外一致性',
    metric: '说明帖与实际规则',
    pass: '发帖口径与 UF/RT 表一致',
    fail: '删帖或更正说明',
    record: '帖子链接',
  },
]

export const grokbotPromptSnippets = [
  {
    scene: '开批',
    text: '按附件规则表（UF/RT/GZ）治理 following：保留规则优先。未回关则连续执行取关；已回关或证据不足则跳过。每账号附 handle、规则编号、一句理由。',
  },
  {
    scene: '保留强调',
    text: 'RT-01：即使有批评也要保留。RT-02：大互动日历互动前十本周期不取关。白名单：@…（逐条列出）。',
  },
  {
    scene: '批次回执',
    text: '本批按规则连续执行取关，单批上限 N 个。执行完给回执：成功数、跳过数、失败数及失败原因。',
  },
  {
    scene: '日更汇总',
    text: '绑定 X 后，按北京时间自然日汇总与我双向互动最多的 10 位朋友（与日历口径一致），输出 handle + 次数，不写长文。',
  },
]