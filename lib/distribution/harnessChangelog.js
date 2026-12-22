// 东尼分发 Skill 的 harness 版本迭代记录，后台 /admin/article-distribution 「版本迭代」区块读这一份。
// 提升 ./harness.js 的 HARNESS_VERSION 时，在数组最前面加一条；第一条的 version 必须等于 HARNESS_VERSION（有测试校验）。
// 每条写清：新增 / 调整了哪些平台和功能、修了什么问题。1.4.3～1.4.5 是同一 PR 内的中间号，未单独发布。

export const HARNESS_CHANGELOG = [
  {
    version: '1.23.0',
    date: '2026-12-22',
    refs: ['#1159'],
    title: 'X Articles 内联示意图转 PNG',
    changes: [
      '领取包在原位置标记 SVG，分发脚本将图形渲染为白底 PNG。按图序上传并核对图注，正文残留源码或缺图时停止发布。',
    ],
  },
  {
    version: '1.22.1',
    date: '2026-12-20',
    title: '抖音文章作者介绍改放文末，参考 X 平台顺序',
    changes: [
      '抖音文章正文先粘 `richArticleBodyPaste.html`，文末加分隔线后再粘 `authorIntroHtml` 作者介绍三段，放整篇最末尾，不再放文首。',
      '内容处理与核对规则同步把抖音文章列为作者介绍在文末的例外（与 X 相同）。',
    ],
  },
  {
    version: '1.22.0',
    date: '2026-12-20',
    refs: ['#1011'],
    title: '新增抖音文章并把公众号、抖音文章排到 X 之后',
    changes: [
      '长文默认执行顺序改为掘金、知乎、X、公众号、抖音文章、微博、CSDN、小红书、头条、51CTO、思否；平台注册表与任务台勾选顺序同步调整。',
      '新增抖音文章（`douyin-article`）手册与平台登记：标题和摘要各上限 30 字，正文 `.tiptap.ProseMirror` 先粘作者介绍再粘 `richArticleBodyPaste.html`，文章头图和封面必填，核对在创作者中心内容管理文章列表。',
      '公众号与抖音文章登录优先使用手机号验证码；手机号、验证码或扫码须由站长提供/在场完成，不在任务中猜验证码或切换账号。',
      '领取 JSON 的 `richArticleBodyPaste` 平台范围加入抖音文章；新增抖音文章编辑页非成稿链接校验。',
    ],
  },
  {
    version: '1.21.0',
    date: '2026-12-17',
    title: 'Grok Bot 台账模型统一记 grok-bot-default',
    changes: [
      'Grok Bot 提交任务回报、复盘和台账备注时，`agent` 写 `Grok Bot`，`model` 统一写 `grok-bot-default`，不再写 `unknown`、`未知` 或 `不知道`。',
      '回报接口对 Grok Bot 的 `unknown` / `未知` / `不知道` / `默认` 自动归为 `grok-bot-default`；旧台账记录按迁移 0164 同步更正，历史显示也走同一归一化。',
    ],
  },
  {
    version: '1.20.0',
    date: '2026-12-17',
    refs: ['#978'],
    title: 'X Articles 作者介绍移到文末',
    changes: [
      'X 领取包 `xArticlePaste` 顺序改为：正文 → 单独一行首发短链（若有）→ 分隔线 → 作者介绍三段；作者介绍在整篇最末尾，`authorIntroAtEnd` 为 true，卡片摘要继续从正文首段取。',
      'X 手册、内容处理、核对与自备账号规则同步改为作者介绍在文末；其他平台文首顺序不变。',
    ],
  },
  {
    version: '1.19.0',
    date: '2026-12-15',
    refs: ['#930'],
    title: '平台收稿即算分发成功',
    changes: [
      '平台接收投稿后统一报 published，审核中或未通过只写进备注，不重复投稿。草稿和提交前拦截不计成功。',
      '历史 reviewing 计入已发布。补发目标全部处理后，原计划不再显示待领取。',
    ],
  },
  {
    version: '1.18.0',
    date: '2026-12-14',
    refs: ['#906'],
    title: '领取凭证有效期延长至 72 小时（#906）',
    changes: [
      '领取 token（`DISTRIBUTION_JOB_TOKEN_TTL_MS`）由 24 小时改为 72 小时；领取时仍从领取这一刻起重新计时。',
      '观点帖计划时间过去 24 小时仍未领取自动取消（`SHORT_JOB_STALE_AFTER_MS`）不变。',
    ],
  },
  {
    version: '1.17.0',
    date: '2026-12-13',
    refs: ['#897'],
    title: '台账规则：跳过不算失败，领取超时自动处理（#897）',
    changes: [
      '`skipped` 改为「本轮不执行」：窗口计划不跑、手册未写、平台停发时使用，notes 必须写原因（`SKIP_REASON_REQUIRED`）；不要求重试，收尾时不计入完成率，全部跳过记为已取消。不要再把没执行的平台报成两次 `failed`。',
      '领取时 token 从领取那一刻起重新给 24 小时，计划任务不会刚领就过期。',
      '打开后台台账时自动清理：领取后 token 过期、没有任何回报的退回待领取；已有回报的按已报结果收尾。观点帖计划时间过去 24 小时仍未领取的自动取消。',
      '执行者表现统计与收尾 advice 不再把跳过的平台算进分母。',
    ],
  },
  {
    version: '1.16.0',
    date: '2026-12-07',
    refs: ['#837'],
    title: '主执行路径改为调度电脑浏览器（#837）',
    changes: [
      'skill 开工前与「站长任务台 · 浏览器与账号」：主路径改为 Grok Bot 调度 → 调度电脑 → 译文和分发助手 → 已有浏览器；不再要求站长 Mac 本地 Cursor worker、Composer 2.5 Fast 或 ego lite「Aran / Profile 1」。',
      '登录 handOff 交给站长本人（验证码、扫码须站长在场）；译文和分发助手仍在调度电脑上操作浏览器执行分发。自备账号（访客）模式仍用 ego lite 与 SyncBlog Profile，不变。',
      '任务台 skill 更新说明与领取指令：在调度电脑按 install.md 或 `npm run distributor:skill:install` 维护 skill，不再写死站长本机 Mac。',
      '与 1.15.0 四种内容形态平台清单、1.14.0（#788）每批 4 平台、跳过 published/reviewing、claim/report API 及 1.13.0 文末「来源」规则并存。',
    ],
  },
  {
    version: '1.15.0',
    date: '2026-12-06',
    title: '四种内容形态共用一份平台清单，电子书和开源项目先占位',
    changes: [
      '内容形态收成四类：观点、文章、电子书、开源项目。平台清单按分组列全，已支持数量从现有手册推导：观点 5/28，文章 10/31，电子书 0/14，开源项目 0/26。',
      '后台建任务用同一份可勾选清单。只有已有手册的平台能勾选；电子书和开源项目现在不能建任务。',
      '没有手册的平台直接跳过，回报「手册未写」。不要边探索边发布，也不要为此询问。',
    ],
  },
  {
    version: '1.14.0',
    date: '2026-12-04',
    refs: ['#788'],
    title: '先调稳 Cursor Composer 2.5 Fast 路径与每批 4 平台（#788）',
    changes: [
      'skill 开工前写明当前优先路径：Grok Bot 调度 → 站长 Mac 本地 Cursor worker → Composer 2.5 Fast → ego lite「Aran / Profile 1」；未要求复制前不写并行手册。',
      '去掉快速档开工前「建议换非快速档」提醒；收尾 advice 不再建议换标准档或每批 3 平台，与每批不超过 4 平台、失败平台单独开任务对齐。',
      '任务台模式：单次任务不超过 4 个平台；大量草稿/失败时优先续发草稿、重试失败，跳过 published/reviewing、不改已公开页、不问站长。',
      '与 1.13.0（#806）文末「来源」、1.12.0（#793）思否与公众号、1.11.0（#768）文首顺序、X cardSummary、原创声明默认及 1.10.0（#774）文末「来源」规则并存。',
    ],
  },
  {
    version: '1.13.0',
    date: '2026-12-04',
    refs: ['#806'],
    title: '文末「来源」节内不重复「来源」、删除「非站内原创」（#806）',
    changes: [
      'harness「内容处理」：「## 来源」标题下节内不再写「来源」二字；彻底删除「非站内原创」，与 #774 单条外部出处规则并存。',
      '建任务预处理 `normalizeDistributionSourcesSection` 同步剥掉节内「来源：」起笔与「非站内原创」，不改站内已公开 research 正文。',
    ],
  },
  {
    version: '1.12.0',
    date: '2026-12-03',
    refs: ['#793'],
    title: '补上思否和公众号，公众号排在最后（#793）',
    changes: [
      '长文手册新增思否文章、微信公众号。执行顺序在 51CTO 之后接思否，公众号放在最后。',
      '思否是 Markdown（`.sf-editor` 的 CodeMirror）。公众号是富文本，领取 JSON 带 `richArticleBodyPaste`；作者栏最多 8 字，只填署名。',
      '成稿链校验：思否 `/write`、`/howtowrite` 不是成稿；公众号编辑页、草稿列表、首页和带 `tempkey` 的临时预览不是成稿。',
    ],
  },
  {
    version: '1.11.0',
    date: '2026-12-01',
    refs: ['#768'],
    title: '文首顺序、转译起笔、X cardSummary 与原创声明默认（#768）',
    changes: [
      '各平台正文顺序：涂阿燃简介 → 单独一行首发短链 → 正文；错位的短链会在建任务与领取时自动校正。',
      '分发预处理去掉「某某在某日写了…」「原文作者…说了…」类转译开场，不回改站内已公开正文。',
      'X：`xArticlePaste` 文首与其他平台一致；`cardSummary` 单独取正文首段作缩略简介，不再把作者介绍挪到文末。',
      '「原创声明」统一勾选原创、不再询问；「翻译授权」「转载许可」仍先问站长。与 1.10.0（#774/#775）文末「来源」规则并存。',
    ],
  },
  {
    version: '1.10.0',
    date: '2026-12-01',
    title: '文末「来源」只保留外部原文出处（#774）',
    changes: [
      '建任务预处理：「## 来源」去掉「原创」「转译原文」标签、去掉重复首发短链，只留一条外部原文出处；无外部出处时省略该节。',
      'harness「内容处理」写明上述文末口径，与文首首发短链分工一致。',
    ],
  },
  {
    version: '1.9.1',
    date: '2026-11-30',
    title: '改名阿燃分发 Skill，新增给 Agent 读的安装说明（#754）',
    changes: [
      '产品对外名称改为「阿燃分发 Skill」，后台入口改为「分发任务台」；技术 id `2aran-distributor`、接口与数据表不变。',
      '新增 `/tools/aran-distributor/install.md`：Agent 按说明检查 ego lite、把 SKILL.md 下载到自己的 skills 目录（Claude Code、Codex、Cursor、WorkBuddy、豆包办公）并自检。',
      '访客任务与 skill 的「安装 skill」规则改为指向安装说明。',
    ],
  },
  {
    version: '1.9.0',
    date: '2026-11-30',
    title: 'X Articles：banner 必填、卡片摘要取正文、作者介绍移到文末（#745）',
    changes: [
      '领取含 twitter 的任务时新增 `xArticlePaste`：服务端已把正文转成 X 的两级标题、表格改列表、图片换成 `[[IMGn]]` 占位（附 `images` 对照表），执行者不再自己转换。',
      'X 正文开头就是正文，作者介绍放到文末分隔线之后，写成三个独立段落：X 卡片摘要取正文开头，此前文首作者介绍会被当成摘要；Draft.js 不渲染引用块，作者介绍此前会和正文粘成一段。',
      'X 手册的 banner 从「可选」改为必填，上传 `xArticlePaste.coverImageUrl`（正文第一张图，正文无图时用站点分享卡）；发布前核对 banner、正文首段和文末作者介绍。',
    ],
  },
  {
    version: '1.8.0',
    date: '2026-11-30',
    title: '任务台收尾前必交执行复盘（#743 第一期）',
    changes: [
      '任务台新增 `action:retro`：全部平台回报后提交本次执行情况、问题（固定分类 + 归因：自身 / 手册 / 平台 / 环境）与给自己、手册、harness 的改进建议；收尾前没有复盘或复盘过期返回 400 `RETRO_REQUIRED` / `RETRO_STALE`。',
      '接口记录 token 有效但被 400 拒绝的请求（拒绝码、平台、执行者）；有拒绝、重试或未成功平台时复盘必须列出问题（`RETRO_ISSUES_REQUIRED`）。',
      '后台任务详情展示复盘与拒绝事件。需在 Cloudflare D1 手动执行迁移 0144 后生效；未执行时收尾会返回 503 `MIGRATION_REQUIRED`。',
    ],
  },
  {
    version: '1.7.3',
    date: '2026-11-30',
    title: 'CSDN 转译文章直接按原创发布',
    changes: [
      '站长任务台：CSDN 的转译文章基本都经过二次创作，文章类型直接选「原创」，不选「翻译」、不填原文链接；站长已授权，不再停下询问。其他平台与自备账号模式仍按原规则。',
    ],
  },
  {
    version: '1.7.2',
    date: '2026-11-30',
    title: '版本不一致时先主动更新 skill',
    changes: [
      'skill「开工前」、任务台模式与领取任务提示词：harness 版本与本地 skill 不一致时，先自行安装/覆盖 SKILL.md 并新开一轮会话加载，不再默认停下请站长更新；仅无法自行更新时再停下说明。',
    ],
  },
  {
    version: '1.7.1',
    date: '2026-11-29',
    title: 'X 富文本：简要介绍用文章摘要，正文去掉重复作者块',
    changes: [
      '领取 JSON 新增 `richArticleBodyPaste`（X/知乎/头条/微博）：从任务 Markdown 去掉文首作者 blockquote 后渲染的 HTML，避免先粘 `authorIntroHtml` 再粘全文 Markdown 出现两遍作者介绍。',
      '手册明确：X Articles「简要介绍」只填任务 `summary` / `subtitle`，禁止填作者介绍纯文本。',
      '后台从站内 HTML 建任务时，摘要优先 meta description 与页头 TL;DR 区（`.research-summary-divider`），不再误用正文首段或作者 byline。',
    ],
  },
  {
    version: '1.7.0',
    date: '2026-11-29',
    refs: ['#717'],
    title: '一次发成：成稿链校验、自主重试闭环、快速档建议',
    changes: [
      '接口校验成稿链：报 `published` / `reviewing` 必须带 http(s) 链接，编辑器、草稿、写作入口、创作者后台首页（如掘金 `creator/home`、51CTO `blogger/draft`、头条 `graphic/publish`、微博编辑器）直接 400。',
      '收尾门槛：每个平台都要回报；未成功的平台至少回报两次（首次 + 一次完整重试）才能收尾，否则 400 `RETRY_REQUIRED`。全程不等站长审批，由智能体自己重试。',
      '`draft` 不再算成功，只有全部 `published` / `reviewing` 的任务才标「完成」。',
      '核对新增：图片占位 `[[IMGn]]` 未清、外链图未转存、提示「图片上传未完成」时不得报成功；一个平台核对通过后再开下一个。',
      '快速档模型（fast / mini / flash / haiku / lite 等）开工前提醒一次但不等回复；收尾返回 `advice`，未全成功时建议换非快速档或拆成小批任务。',
      '后台任务台新增「执行者表现」：按智能体 · 模型统计平台成功率、重试次数，并给出建议；详情显示每个平台的回报次数。',
      'D1 迁移 0143 为结果表加回报次数，需在 Cloudflare D1 手动执行。',
    ],
  },
  {
    version: '1.6.0',
    date: '2026-11-29',
    refs: ['#711'],
    title: '回报执行智能体与模型',
    changes: [
      '任务台回报 `action:result` 新增必填 `agent`（智能体客户端，如 Codex、Claude Code、Cursor）和 `model`（实际模型 ID，如 gpt-5.5、claude-opus-5-5）；缺失返回 400。无法确认时填 `unknown`，不得编造。',
      '逐平台记录执行者，任务级显示最近一次回报的智能体与模型；任务台可按智能体、模型筛选，便于观测各模型的执行水平。',
      '对话回报格式加「执行者」一栏，离线与访客任务同样要写。',
      'D1 迁移 0142 为任务表和结果表加执行者字段，需在 Cloudflare D1 手动执行。',
    ],
  },
  {
    version: '1.5.2',
    date: '2026-11-29',
    refs: ['#708'],
    title: '修复作者介绍重复，按实测更新五个平台手册',
    changes: [
      '修复：建任务时文首是与标题相同的 `# 标题` 会被当成「缺作者介绍」再补一份，导致正文出现两遍介绍、中间夹着标题。现在先清掉文首已有的介绍（含重复多份），再去重标题，最后补一份标准三行介绍；重复运行结果不变。',
      '修复：后台从文章页 HTML 转 Markdown 时，页面 H1 与标题相同也不会被去掉的问题。',
      '核对新增：发布前文首只能有一块作者介绍，富文本平台粘完多出的引用块要删掉。',
      'X：标题为空时 Publish 不可点；正文图片改在 Media 弹窗内的 `input[type="file"]` 上传。',
      'CSDN：先收起 AI 面板；外链图转存失败留下的占位图要在「图片」弹窗重新上传；发布弹窗会继承上一篇的摘要、类型和标签，需要重置。',
      '头条：粘贴后核对 blockquote 数量；「草稿保存中」不结束不影响「预览并发布」。',
      '51CTO：标签框尺寸为 0，改为 `#tag-input` focus 后键入；必须选二级分类；分类和标签会继承上一篇；成功页 `/blogger/success/<id>`，读者链 `/u_<uid>/<id>`。',
      '微博：`keyboard.paste` 的 `text` 给短串、`html` 给全文，避免退回纯文本；不要沿用损坏的旧草稿；取消默认勾选的「仅粉丝阅读全文」；删掉继承的旧封面；成稿链从 `ajax/statuses/mymblog` 的 `url_struct` 取。',
    ],
  },
  {
    version: '1.5.1',
    date: '2026-11-29',
    refs: ['#706', '#703'],
    title: '观点帖来源与平台产品名',
    changes: [
      '观点帖来源改为灵感流、首页舆情、RSS 精选三路，去掉手输短文。',
      '「短文」统一改称「观点帖」；平台卡片和任务台显示各平台产品名：掘金沸点、X 推文、知乎想法、微博、头条微头条。',
      '富文本编辑器统一用 `keyboard.paste({ text, html })` 粘贴，禁用 `innerHTML` / `execCommand`；`page.evaluate` 只传一个对象参数。',
    ],
  },
  {
    version: '1.5.0',
    date: '2026-11-29',
    refs: ['#704', '#703'],
    title: '观点帖形态与后台台账',
    changes: [
      '新增观点帖（`contentShape: short`）任务：掘金、X、知乎、微博、头条五个平台的 `mode: short` 手册。',
      '任务台按长文 / 观点帖筛选，可预览观点帖正文；领取 JSON 带各平台按字数裁好的 `variants`。',
      'D1 迁移 0141 扩展任务表字段。',
    ],
  },
  {
    version: '1.4.6',
    date: '2026-11-28',
    refs: ['#699', '#700', '#701'],
    title: '新增 51CTO、微博头条；作者介绍与边界说明',
    changes: [
      '新增平台：51CTO 博客、微博头条文章，长文平台达到 8 个。',
      '建任务时把「适用范围」等边界说明挪到文末（「信息来源」之前），与站内文章页一致。',
      '作者介绍统一为单块三行引用，缺失时自动补齐；富文本平台（X、知乎、头条、微博）先粘 `authorIntroHtml` 再粘正文。',
      '知乎手册写明粘贴顺序；后台分发页显示已开放平台数量。',
    ],
  },
  {
    version: '1.4.2',
    date: '2026-11-28',
    refs: ['#699'],
    title: '全平台发布后核对与成稿链接',
    changes: [
      '每个平台手册写清成稿和草稿的区别；`articleUrl` 只能填读者可见的成稿链接，不能填编辑页。',
      '回报 `published` / `reviewing` 前必须完成手册「核对」。',
      'CSDN 标题框和正文宽度为 0 时用 evaluate 兜底赋值。',
    ],
  },
  {
    version: '1.4.1',
    date: '2026-11-28',
    refs: ['#699', '#698'],
    title: '掘金发布后核验',
    changes: [
      '掘金用 `creator/home` 和 `query_list` 核对成稿，`/editor/drafts/<sid>` 不再被当成已发布。',
    ],
  },
  {
    version: '1.4.0',
    date: '2026-11-28',
    refs: ['#688', '#658'],
    title: '公开页与访客自备账号分发',
    changes: [
      '新增公开页 `/tools/aran-distributor` 和 skill 下载入口，访客可用自己的 ego lite「分发专用」Profile 分发。',
      '文章页加「分发到我的号」；旧「AI 分发大师」介绍页 301 到新页。',
    ],
  },
  {
    version: '1.3.0',
    date: '2026-11-28',
    refs: ['#687'],
    title: '新增 X、小红书、知乎、头条',
    changes: [
      '新增平台：X Articles、小红书长文、知乎专栏、今日头条，手册均来自 2026-11-27 的真实发布。',
      'harness 加入富文本粘贴规则和标题超长截断规则。',
    ],
  },
  {
    version: '1.2.0',
    date: '2026-11-27',
    refs: ['#666', '#665'],
    title: '去重标题与掘金图床',
    changes: [
      '建任务时去掉与标题相同的首条 H1，避免平台标题框和正文重复。',
      '掘金手册写明图床替换：站内图下载后经编辑器上传；`<figure>` / `<svg>` 截图成 PNG 再传。',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-11-27',
    refs: ['#662', '#661'],
    title: 'D1 任务台账与智能体接口',
    changes: [
      '新增 D1 任务表（迁移 0139）、后台建任务接口和智能体领取 / 回报接口。',
      '领取指令带一次性 token，结果逐平台回到任务台。',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-11-27',
    refs: ['#660', '#659'],
    title: '分发智能体第一期',
    changes: [
      '用 harness + 平台手册 + `2aran-distributor` skill 替换原先的插件分发提示词。',
      '首批平台：掘金、CSDN。',
    ],
  },
]
