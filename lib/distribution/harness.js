// 东尼分发 Skill 的 harness：账号、安全规则、内容处理、核对与回报格式。
// skill（./skill.js）和任务提示词（./taskPrompt.js）都从这里取规则，不另写一份。
// 规则或手册（./playbooks.js）有改动时提升 HARNESS_VERSION，并运行 `npm run distributor:skill` 重新生成 skill。

import { RETRO_CATEGORY_HINT, RETRO_CAUSE_HINT } from './retro.js'

export const HARNESS_VERSION = '1.25.0'

export const DISTRIBUTOR_SKILL_NAME = '2aran-distributor'
export const DISTRIBUTOR_PRODUCT_NAME = '东尼分发 Skill'

export const SITE_ORIGIN = 'https://2aran.com'

export const EGO_BROWSER_PROFILE = {
  name: 'Aran',
  profileId: 'Profile 1',
}

export const GUEST_EGO_BROWSER_PROFILE = {
  name: '分发专用',
  profileId: 'SyncBlog',
}

export const PUBLIC_SKILL_PAGE_PATH = '/skill-center/2aran-distributor'
export const PUBLIC_SKILL_DOWNLOAD_PATH = '/api/resources/aran-distributor-skill'

export const HARNESS_RULES = [
  {
    title: '站长任务台 · 浏览器与账号',
    rules: [
      '在调度电脑上使用已有浏览器完成领取与发布，由译文和分发助手操作；不依赖站长 Mac 上的 Cursor private worker，也不要求安装 ego lite。',
      '每个平台先确认已登录；调度电脑上可能已有各平台登录态，先核对再决定是否需要 handOff。未登录时 handOff 给站长本人登录；验证码、扫码须站长在场，站长回复后再继续。',
      '全部平台处理完后关闭本次任务使用的浏览器会话或标签页，不要留下未关闭的编辑页。',
      '富文本正文（Tiptap / ProseMirror / Draft.js）与知乎、T3 任务成功路径一致：聚焦后 `page.keyboard.paste({ text, html })`，`text` 与 `html` 须同时提供。不要用 `innerHTML` / `innerText` / `execCommand` 当捷径。',
      '`page.evaluate(fn, data)` 的 `data` 只能是单个 JSON 可序列化对象；多个字段包进一个对象，勿把 `title`、`summary` 当作第二、第三个参数。',
    ],
  },
  {
    title: '安全规则',
    rules: [
      '「原创声明」统一勾选「原创」，不再停下来问站长。`翻译授权`、`转载许可` 仍须先问站长，不能自行勾选；CSDN 转译文章选「原创」见「内容处理」。',
      '编辑器里已有标题或正文时不要覆盖，先问站长是继续编辑还是新建。',
      '同一平台发布失败后，先到平台的草稿箱和文章列表确认有没有留下内容，再决定是否重试，避免重复发布。',
      '只处理任务里列出的平台。',
    ],
  },
  {
    title: '内容处理 · 观点帖',
    rules: [
      '任务 `contentShape` 为 `short` 时表示观点帖（沸点、推文、想法、微博、微头条等），不叫「短文章」。与对应平台 `mode: short` 手册配合；长文仍走「内容处理」长文规则。',
      '正文以领取 JSON 的 `variants.<platformId>.text` 为准，不要改写任务措辞；无 `authorIntroHtml`，不要粘三行 blockquote。',
      '文内「本站」改成「我的个人站」。`appendSourceLink` 为 true 时文末可能已含 `原文：<url>`，勿重复追加。',
      '观点帖按各平台手册核对字数与链接；图片仅当 `media` 非空且手册要求时处理。',
      '回报 `articleUrl` 仍为各平台公开帖链（推文 status、沸点 pin、想法等）。',
    ],
  },
  {
    title: '内容处理',
    rules: [
      '正文使用任务里的 Markdown 原文，保留图片、代码块、引用和标题层级；文首顺序为：单块三行作者 blockquote → 单独一行本篇首发短链（`https://2aran.com/s/…`）→ 正文（建任务已预处理）。不要把短链放在作者介绍前，也不要删掉短链。建任务时已将「适用范围」等边界说明引用挪到文末（紧贴「## 来源」之前）；转译稿分发时会去掉「某某在某日写了…」类开场。不要把三行作者介绍合并成普通段落或拆成多个引用块。X 粘贴包例外：正文在文首，作者介绍放在文末，见下条。',
      '来源对账（#937）：任务 JSON 里有 `shortLinks` / `sourceLinks`（键为平台 id）时，在该平台粘贴前把正文、粘贴包里的首发短链 `https://2aran.com/s/…` 换成 `shortLinks[平台 id]`，需要填站内原文的字段用 `sourceLinks[平台 id]`。只替换链接本身，不改其他文字；没有对应键时保持原链接。',
      '文末「## 来源」节标题已写明来源；节内不要再写「来源」二字，直接列作者、原标题、原链、日期、刊物等。仅保留一条外部原文出处；不出现「原创」「转译原文」等标签，正文不出现「转译」二字，不写「非站内原创」，也不重复文首已写的首发短链 `https://2aran.com/s/…`。无外部出处时整节省略，不要用短链或「原创」占位。建任务已预处理。',
      '平台编辑页有独立「标题」输入框时：标题只填该输入框，正文不得再保留与标题相同的首条 `#` 标题（建任务时已去掉；若仍出现，发布前先删掉）。',
      '正文里指代站点的「本站」改成「我的个人站」，其他内容不改写。',
      '掘金：站内图床（2aran.com）与预览「转存失败」/裂图必须走「下载 → 编辑器上传 → 替换 Markdown 链接」；含 `<figure>`/`<svg>` 的 HTML 需截图或导出 PNG 后上传替换，不能只粘贴原始 HTML。详见掘金手册「图床替换」。',
      '站内 TL;DR 旁的作者介绍不在 `article.prose-tuaran` 里。掘金/CSDN/51CTO/思否 用任务 `markdown`（含文首作者 blockquote 与首发短链单行）；富文本平台（知乎、今日头条、微博头条、微信公众号）须先粘 `authorIntroHtml`，再粘领取 JSON 的 `richArticleBodyPaste.html`（已去掉文首作者 blockquote 与短链行），**勿**把整份 `markdown` 渲染进正文（会重复两遍作者介绍）。平台「简要介绍 / 导语 / 摘要」只填任务 `summary` 或 `richArticleBodyPaste.subtitle`（文章 TL;DR），**禁止**填 `authorIntroHtml` 纯文本或作者署名。**X 例外**：只粘一次领取 JSON 的 `xArticlePaste`（正文 → 首发短链行 → 分隔线后的文末作者介绍三段，作者介绍放最末尾）；缩略简介 / 卡片摘要填 `xArticlePaste.cardSummary`（只取正文首段，不是短链也不是作者介绍）；若有 Subtitle 字段可填 `subtitle`（TL;DR）。banner 必填，用 `xArticlePaste.coverImageUrl`。**抖音文章例外**：作者介绍放整篇最末尾，参考 X 的顺序：正文用 `richArticleBodyPaste.html`，文末加分隔线后再粘 `authorIntroHtml` 三段，不再放文首。**小红书长文例外**：禁止把 `authorIntroHtml` / 三行 blockquote 粘进 tiptap（一键排版后第 1 张图易空白）；标题只填长文标题框，tiptap 文首勿再粘同款标题。tiptap 只用 `xhsTiptapPaste` 或 `distributor-xhs-paste.mjs` 输出：`keyboard.paste` 后文首为摘要首句 + 正文。51CTO 与思否优先整篇 Markdown，不行再走 HTML。思否正文写入 `.sf-editor .CodeMirror`。公众号正文是另一个 `.ProseMirror`，作者栏最多 8 字，只填署名，不把三行作者介绍粘进作者栏。抖音文章标题和摘要各上限 30 字，摘要按上限从 `summary` 压缩，正文用 `.tiptap.ProseMirror`，文章头图和封面均必填。',
      '标题超过平台字数上限时，取原标题冒号前的部分；仍超出就从原标题里删减，不新编措辞，并记进回报。',
      '文章类型：正文开头注明转译或转载外部原文时，按「翻译」或「转载」发布并填写那个原文链接；否则选「原创」。**CSDN 例外（站长任务台）**：转译文章基本都经过二次创作，直接选「原创」发布，不选「翻译」、不填原文链接；站长已授权，这一项不用再问。',
      '摘要按平台字数限制从任务里的 `summary` 压缩，不编造正文没有的信息。**任何平台的摘要都禁止使用作者介绍、作者署名、`authorIntroHtml` 纯文本或文首作者 blockquote**；任务 `summary` 为空时取正文首段（去掉作者介绍、短链和标题）。摘要框若默认带出正文开头或作者介绍，先清空再填；不得把文首作者介绍或正文开头原样复制到摘要字段。',
      '标签从任务里的站内标签就近匹配平台可选标签。',
    ],
  },
  {
    title: '核对',
    rules: [
      '每个平台发布前在预览里核对：标题、图片全部加载、代码块数量、章节标题。',
      '正文开头顺序（X、抖音文章除外）：一块三行作者介绍 → 单独一行首发短链（各平台一致）。X 粘贴包开头是正文，文末依次是单独一行首发短链（若有）→ 分隔线后的作者介绍三段（放最末尾）。抖音文章正文用 `richArticleBodyPaste.html`，文末加分隔线后粘 `authorIntroHtml` 作者介绍三段，放整篇最末尾，不放文首。其他富文本平台先粘 `authorIntroHtml` 再粘正文后，若文首出现两块以上引用、短链错位或与标题相同的标题行，按任务 `markdown` 顺序改正再发布。',
      '平台确认收稿即为发布成功，统一回报 `published`。审核中或审核未通过都不等审、不重投。notes 写明收稿凭据、稿件 ID 和当时的审核状态。仅点击按钮、保存草稿或提交前被拦截不算成功。',
      '任务台回报前必须完成该平台手册「核对」；未完成不得 POST `action:result` 为 `published` / `reviewing`。',
      'X Articles 要逐图对照原文核验。内联 SVG 必须先转 PNG 再上传，不能把图形代码、转义标签或“原页该段为页面渲染的 SVG 示意图”等转换说明贴进正文。转换失败、缺图或占位未替换时停止发布，记录原因。',
      '正文里还残留 `[[IMG1]]` 这类图片占位、外链图没转存到平台图床、发布设置仍提示「图片上传未完成」时，不得报 `published` / `reviewing`，先补完图片。',
      '一个平台核对通过、回报成功后再开下一个平台；不并行赶进度，不因为耗时、弹窗或多标签页跳过手册步骤。',
      '`articleUrl` 填成稿链接或对应稿件的收稿回执链接（各平台手册「成功标志」）；勿填编辑器、compose、write、publish 发布页或仅草稿箱入口。标题与任务不完全一致时（平台截断标题），按手册用前缀或任务 title 子串在列表里匹配。',
      '掘金：`.../editor/drafts/<sid>` ≠ 成稿 `article_id`；须 `creator/home` 或 `query_list` 取 `/post/<id>`。',
      'CSDN：`editor.csdn.net` 仅是编辑页；成稿链在成功页或 `blog.csdn.net` 文章页。',
      'X：须出现 `/status/<id>` 或 Articles「Published」列表；勿把 `/compose/articles/edit/<id>` 当已发布。',
      '知乎：回报链为 `https://zhuanlan.zhihu.com/p/<id>`，不能带 `/edit`。',
      '头条：仅在 `profile_v4/graphic/articles`（或带「审核中」）出现才可记 published；只在 `manage/draft` 则为 draft。',
      '小红书：须在笔记管理的非草稿投稿记录中看到标题匹配项；长文排版页停留不算成功。',
      '51CTO：须在创作中心文章管理出现该标题；勿把 `/blogger/draft/` 编辑链当已发布。',
      '思否：须离开 `/write` 并打开 `https://segmentfault.com/a/<id>` 核对标题；`/write` 与 `/howtowrite` 不是成稿。',
      '公众号：须在近期发表或发表记录看到该标题，读者链为 `https://mp.weixin.qq.com/s/…` 且不含 `tempkey`；草稿箱、`cgi-bin/appmsg` 编辑页和临时预览记草稿。',
      '抖音文章：须在创作者中心内容管理文章列表看到该标题并取得可达的稿件链接；`creator-micro/content/upload`、`content/post/article` 编辑页和草稿不算已发布。',
      '微博：须有个人主页「文章」或已发布列表中的成稿链；`#/draft/` 仅为草稿。',
    ],
  },
]

export const REPORT_FIELDS = [
  '执行者：智能体客户端（Codex、Claude Code、Claude Desktop、Cursor、Grok Bot 等）和具体模型 ID（如 `gpt-5.5`、`claude-opus-5-5`、`grok-bot-default`），照实填写，不要猜；Grok Bot 的模型统一写 `grok-bot-default`，不要写 `unknown`、`未知`、`不知道`，其他客户端确认不了写 `unknown`',
  '平台',
  '结果：已发布（含待审和审核未通过） / 草稿 / 失败 / 跳过',
  '文章链接或文章 ID',
  '问题与处理：遇到的异常和处理方式，没有就写「无」',
  '手册偏差：页面和手册不一致的地方（按钮改名、选择器失效、新增弹窗等）和建议的改法，没有就写「无」',
  '复盘（全部平台之后写一次）：本次执行情况、踩过的问题（分类与归因）、下次给自己 / 手册 / harness 的改进建议；任务台模式下与提交的 `action:retro` 一致',
]

// 结果取值：回报字段「结果」与任务台接口 status 一一对应。
export const RESULT_STATUS_LABELS = {
  published: '已发布',
  reviewing: '已发布，旧版审核中回报',
  draft: '草稿',
  failed: '失败',
  skipped: '跳过',
}

export const GUEST_MODE_RULES = [
  '任务标明「自备账号（guest）」时走本节；含「任务地址」和「token」的是站长任务台，访客不要混用。',
  '先运行 `ego-browser skill`。创建任务空间时使用任务给出的 `profileId`（默认 SyncBlog），专用于各平台登录态，不要与日常上网 profile 混用。',
  '每个平台先确认已登录；未登录就把任务空间交给任务创建者登录（handOff），对方回复后再继续。',
  '正文默认不含全文：打开任务里的站内原文 URL，按「内容处理」从页面取正文；其他富文本平台先粘文首作者介绍 HTML（见 skill「内容处理」），再粘正文；X Articles 只用 `xArticlePaste`（正文在文首，作者介绍在文末分隔线后）；禁止从第三方镜像粘贴整篇替代原文。',
  '发布到自己的平台账号；文首或文末保留原文链接。转载或翻译须填原文 URL，权利声明勾选前必须经任务创建者确认。',
  '不要使用他人的 Bearer token，不要调用站长的任务台接口。',
  `安装或更新 skill：按 ${SITE_ORIGIN}/tools/aran-distributor/install.md 操作（GET ${SITE_ORIGIN}${PUBLIC_SKILL_DOWNLOAD_PATH} 保存为各 Agent skills 目录下的 \`2aran-distributor/SKILL.md\`；Claude Code、Codex、Cursor、WorkBuddy、豆包办公均已支持）。`,
  '全部平台处理完后关闭任务空间（`finish({ keep: [] })`），在对话里按「回报」逐平台说明结果。',
]

// 站长当前优先调稳的执行路径（Grok Bot → 调度电脑浏览器）；skill「开工前」与任务台模式共用。
export const PRIMARY_EXECUTION_PATH_RULES = [
  '站长通过 Grok Bot 调度分发时：任务在调度电脑上由译文和分发助手领取并执行，使用调度电脑上已有的浏览器（见「站长任务台 · 浏览器与账号」）。',
  '本 skill 当前优先服务上述路径；站长未另行要求复制前，不要拆成给其他智能体客户端或其他模型的并行手册。',
]

export const AGENT_JOB_MODE_RULES = [
  '任务给出「任务地址」和「token」时用任务台模式；任务直接带 Markdown 原文时是离线任务，跳过本节，处理完在对话里回报。',
  '领取：`curl -sS -H "Authorization: Bearer <token>" <任务地址>`。长文 JSON：title、url、summary、tags、platformIds、`contentShape: article`、markdown、`authorIntroHtml`、`richArticleBodyPaste`（含 X/知乎/头条/微博/公众号/抖音文章时）、`xArticlePaste`（含 twitter 时）、`xhsTiptapPaste`（含 xiaohongshu 时）、harnessVersion、results。观点帖 JSON：`contentShape: short`、body、variants、media、platformModes、appendSourceLink，无 markdown/authorIntroHtml。长文：Markdown 平台用 markdown；富文本先 authorIntroHtml 再 `richArticleBodyPaste.html`；X 只用 `xArticlePaste`；小红书长文只用 `xhsTiptapPaste`。观点帖：按各平台 short 手册用 `variants` 填对应产品编辑器（沸点/推文/想法等）。电子书是 `contentShape: ebook`，开源项目是 `contentShape: opensource`；这两种以及平台清单里待支持的平台目前没有手册，任务里如果出现，按「平台清单」跳过。',
  '领取 JSON 的 harnessVersion 与本 skill 版本不一致时，先按 skill「开工前」主动更新 skill，确认已加载后再继续；无法自行更新时再停下说明。',
  '每条回报必填 `agent`（智能体客户端名，如 `Codex`、`Claude Code`、`Claude Desktop`、`Cursor`、`Grok Bot`）和 `model`（当前会话实际使用的模型 ID，如 `gpt-5.5`、`claude-opus-5-5`、`grok-bot-default`；系统提示里写明的模型 ID 优先）。照实填写，无法确认时填 `unknown`，不得编造；Grok Bot 例外：`agent` 写 `Grok Bot`，`model` 统一写 `grok-bot-default`，不要写 `unknown`、`未知`、`不知道`，台账、复盘和备注都按此记录。同一任务中途换了模型，就按各平台实际执行时的模型填。缺这两个字段接口返回 400 `AGENT_REQUIRED` / `MODEL_REQUIRED`。',
  'results 里已有 `published` / `reviewing` 的平台直接跳过，不重复发布、不改已公开页；对 `draft` / `failed` 先查投稿记录，已收稿只更正回报，确认未收稿才从已有草稿接着发，发成后重新回报。任务里若已有大量草稿或失败记录，优先用已有草稿补完发布，对失败平台在本单内按手册重试，不要为此停下来问站长。',
  '目标是每个平台都发成（`published`），全程不等站长审批：遇到弹窗、敏感词误判、按钮不出现、图片上传失败，先按手册排查，换手册里的备用做法，在同一会话里重试；`draft` 不算成功。',
  '单次任务 `platformIds` 不要超过 4 个平台；要发满 8 个平台时由站长拆成多批任务，不要把 8 个平台一次塞进一单。失败的平台单独开新任务重试，不要靠单会话硬扛全量平台。',
  '每个平台处理完立刻回报，不要等全部结束。用 heredoc 把 JSON 从标准输入传给 curl，避免引号转义：`curl -sS -X POST -H "Authorization: Bearer <token>" -H "Content-Type: application/json" --data-binary @- <任务地址>`，请求体 `{"action":"result","platformId":"juejin","status":"published","articleUrl":"…","notes":"…","playbookDeviation":"…","agent":"Claude Code","model":"claude-opus-5-5"}`。`articleUrl` 填手册「成功标志」里的成稿或收稿回执链接；各平台编辑器/compose/drafts 链仅在 `status: draft` 且手册核对确认未成稿时使用。',
  `status 取值：${Object.entries(RESULT_STATUS_LABELS).map(([key, label]) => `\`${key}\`（${label}）`).join('、')}。notes 写收稿证据、平台反馈或问题与处理，playbookDeviation 写「手册偏差」，没有就写「无」。`,
  '`skipped`（跳过）只用于本轮确实不执行的平台：窗口计划不跑这一批、手册未写、站长停发该平台。notes 必须写明原因（否则 400 `SKIP_REASON_REQUIRED`）。跳过不算失败，不要求重试；打开过编辑器、尝试过发布的平台不能报跳过，按实际结果报 `failed` / `draft`。不要为了收尾把没执行的平台报成 `failed`。',
  '报 `published` / `reviewing` 必须带成稿或收稿回执链接；编辑器、草稿、写作入口、创作者后台首页会被接口拒绝（400 `ARTICLE_URL_REQUIRED` / `NON_FINAL_ARTICLE_URL:<原因>`），从投稿记录补齐链接再报，不得为获取链接重投。',
  `复盘：全部平台回报之后、收尾之前，POST 一次 \`action:retro\`，照实写本次执行情况和可改进之处，接口不调用大模型，按分类汇总给站长迭代手册和执行者备注。请求体 \`{"action":"retro","agent":"Claude Code","model":"claude-opus-5-5","summary":"本次执行情况（顺利 / 卡点 / 耗时环节）","issues":[{"category":"non_final_url","cause":"self","platformId":"juejin","detail":"先报了 drafts 链被 400 拒绝，改从 creator/home 取 /post/<id>"}],"suggestions":{"forSelf":"…","forPlaybook":"…","forHarness":"…"}}\`。category 取 ${RETRO_CATEGORY_HINT}；cause 取 ${RETRO_CAUSE_HINT}。被接口拒绝过、有平台回报过两次以上或有平台未成功时，issues 不能为空（400 \`RETRO_ISSUES_REQUIRED:<信号>\`），按信号逐条写清原因；确实顺利时 issues 可为 \`[]\`，suggestions 没有就留空字符串。复盘可重复提交覆盖；之后若再回报平台结果，需要重新提交复盘。`,
  '收尾：POST `{"action":"finish"}`。没有复盘或复盘早于最后一次平台回报时返回 400 `RETRO_REQUIRED` / `RETRO_STALE`，先补交复盘再收尾。每个平台都要先回报，否则返回 400 `PLATFORMS_NOT_REPORTED:<平台>`；未成功的平台（`skipped` 除外）至少回报两次（首次 + 一次完整重试），否则返回 400 `RETRY_REQUIRED:<平台>`，这时回去重试对应平台，不要问站长。收尾后 token 失效，台账按结果标成完成、部分完成或失败：跳过的平台不计入，其余全部 `published` / `reviewing` 才算完成；全部平台都跳过记为已取消。',
  'token 有效期从领取时起算 72 小时。领取后超时未收尾的任务，打开后台台账时会自动处理：一条回报都没有的退回待领取，已有回报的按已报结果收尾。所以每个平台处理完要立刻回报，不要只写本地记录。',
  '收尾响应带 `advice` 时，在对话回报末尾原样转述，方便站长下次换模型或拆任务。',
  '接口返回 401 `INVALID_TOKEN` 时 token 已过期或任务已取消：停下，请站长在后台 /admin/article-distribution 重新复制领取指令。',
  'token 只放在命令行参数里，不写进文件、提交或回报内容。',
]
