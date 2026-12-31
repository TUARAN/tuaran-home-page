// 平台手册（playbook）：东尼分发 Skill 在每个平台上的操作要点。
import { DISTRIBUTION_SHORT_PLAYBOOKS } from './shortPlaybooks.js'
// 每条手册来自一次真实发布的实测；verifiedAt 是最近一次实测日期。
// 平台改版、智能体回报「手册偏差」后在这里更新，并提升 ./harness.js 的 HARNESS_VERSION。

export const DISTRIBUTION_PLAYBOOKS = {
  juejin: {
    verifiedAt: '2026-11-28',
    entry: 'https://juejin.cn/editor/drafts/new?v=2',
    login: '页面弹出登录框，或右上角出现「登录」按钮，就是未登录。',
    steps: [
      '编辑器是 bytemd（CodeMirror）。标题只填顶部标题输入框；正文用下方片段一次性写入（不要逐字输入），且不得含与标题相同的首条 `#` 标题。',
      '写入后切预览核对：标题不重复；统计 `![](…)` 数量，预览里每张图须能加载。',
      '图床替换（本站图或预览「转存失败」/裂图必做）：`await page.fetch(图片绝对URL, { saveAs: "/绝对路径/文件名.ext" })` 下载；点工具栏「图片」上传该文件；用返回的掘金 CDN 地址，在 CodeMirror 中把对应 `![](旧URL)` 整段替换为 `![](新URL)`，逐张处理直至预览无裂图。',
      'HTML/SVG 示意图：掘金不渲染 `<figure>`/`<svg>`。打开任务 `url` 站内原文，对示意图 `page.screenshot({ ... })` 存为 PNG 后按上一步上传，正文改为 `![图注](掘金URL)`；无法截图时删除原始标签，只保留图注文字。',
      '点「发布」打开弹窗：分类按内容选（技术文章一般选「人工智能」或「前端」）；标签要先聚焦 `.publish-popup input.byte-select__input` 再输入，然后点击匹配的 `.byte-select-option`，最多 3 个；封面选正文第一张可用图；摘要 50–100 字，必须用任务 `summary` 压缩，禁止用正文开头或作者介绍（正文以作者介绍 blockquote 开头；弹窗若预填作者介绍先清空再填）。',
      '确认弹窗内容后，点弹窗底部的发布按钮。',
      '发布后必须按「核对」执行：编辑器 URL 里的 `.../editor/drafts/<id>` 是草稿 sid，不等于成稿 `article_id`；仅凭草稿页仍可打开不得记为已发布。',
    ],
    snippets: [
      {
        label: '写入正文（page.evaluate）',
        code: "document.querySelector('.CodeMirror').CodeMirror.setValue(markdown)",
      },
      {
        label: '核对：创作者首页按标题取成稿链接',
        code: "await page.goto('https://juejin.cn/creator/home', { timeout: 60000 });\nconst match = [...document.querySelectorAll('a')].find((a) => a.textContent?.includes(title));\nconst articleId = match?.href?.match(/\\/post\\/(\\d+)/)?.[1];",
      },
      {
        label: '核对：query_list API（POST，带 Cookie）',
        code: "const res = await fetch('https://api.juejin.cn/content_api/v1/article/query_list', {\n  method: 'POST',\n  credentials: 'include',\n  headers: { 'content-type': 'application/json' },\n  body: JSON.stringify({ user_id, sort_type: 2, cursor: '0' }),\n});\nconst row = (await res.json()).data?.find((x) => x.article_info?.title === title);",
      },
    ],
    verify:
      '按任务 title 核对成稿：打开 `https://juejin.cn/creator/home`（勿用已失效的 `creator/content/article`）在列表里匹配标题并取 `/post/<article_id>`；或在当前页 `POST https://api.juejin.cn/content_api/v1/article/query_list`（`user_id` 来自 `GET https://api.juejin.cn/user_api/v1/user/get` 的 `data.user_id`，`sort_type: 2`，`cursor: "0"`）按标题取 `article_id`。已公开时再 `goto https://juejin.cn/post/<article_id>` 核对 `h1` 与任务标题一致。不要用 GET `list_by_user`（实测 `err_no: 2`）。',
    success:
      '创作者首页或个人 `/user/<user_id>/posts` 出现该标题，并取得投稿 ID 即为已收稿，审核中或未通过无需等待公开。任务台 `articleUrl` 必须是该 post 链接；仅当只有草稿编辑器 URL、且上述校验均失败时，才用 `status: draft` 并写编辑器 drafts 链。',
  },
  csdn: {
    verifiedAt: '2026-11-29',
    entry: 'https://editor.csdn.net/md/',
    login: '编辑器跳到 passport.csdn.net 登录页，就是未登录。',
    steps: [
      '右侧 AI 面板展开时会挡住标题和正文，先收起再操作。',
      '先点「【无标题】」，再填 `input.article-bar__title`。ego-browser 下若标题框或 `pre.editor__inner` 的 `getBoundingClientRect().width === 0`，用 evaluate 给 `input.article-bar__title` 与 `pre.editor__inner` 赋值并 `dispatchEvent(new Event("input", { bubbles: true }))`，不要因 click/fill 超时直接报失败。',
      '正文区是 contenteditable 的 `pre.editor__inner`：聚焦后全选，用键盘粘贴整篇 Markdown。CSDN 会自动把外链图片转存到 i-blog.csdnimg.cn，等预览里的图片全部加载后再继续。',
      '外链图转存失败时，正文里会留下占位图。逐张在工具栏「图片」弹窗里重新上传本地文件，替换占位图链接，预览里不能剩占位图。',
      '发布弹窗会继承上一篇的摘要、文章类型和标签：打开后先清空旧标签和摘要，再按本任务重新填，文章类型也要重新确认。',
      '点顶部「发布文章」打开弹窗：添加最多 4 个标签；封面选推荐缩略图后，要在「图片编辑」里点「确认上传」；摘要写进摘要文本框（≤256 字），用任务 `summary` 压缩，禁止作者介绍或署名。',
      '文章类型：原创文章选「原创」。站长任务台的转译文章（正文开头注明转译）也选「原创」直接发：这类文章基本都经过二次创作，不选「翻译」、不填原文链接，站长已授权，不用再问。只有自备账号模式或明确的转载才填写原文链接 `input.text-originallink`；「翻译」开关用 `label.lab-switch:has-text(\'翻译\')` 定位。选「翻译」时还要勾选「原文允许翻译或者本次翻译已经获得原文作者授权」，这一项属于权利声明，按安全规则先问站长。',
      '最后点弹窗底部的红色按钮 `button.btn-b-red`。顶部工具栏的 `.btn-publish` 是另一个按钮，不要点。',
    ],
    snippets: [],
    verify:
      '发布后看 URL 是否跳到 `mp.csdn.net/mp_blog/creation/success/<文章ID>`，或打开 `https://mp.csdn.net/mp_blog/manage/article` 按任务 title 找到新文并点「查看文章」；`editor.csdn.net` 仍可打开不能当作未发布依据。',
    success:
      '成功页或管理列表中的 `https://blog.csdn.net/<账号>/article/details/<文章ID>`（读者链）。任务台 `articleUrl` 填 blog 文章址或 success 页，不填 `editor.csdn.net`。',
  },
  twitter: {
    verifiedAt: '2026-11-30',
    entry: 'https://x.com/compose/articles',
    login: '跳到 x.com/i/flow/login 或出现「Sign in」按钮，就是未登录。',
    steps: [
      '在 Articles 列表点新建（Write），进入编辑器。标题填顶部标题输入框；标题为空时「Publish」是灰的，不能点。',
      '若 `xArticlePaste.blockedReason` 有值，仅暂停 X 分发，按原因修复后再继续。先看 `xArticlePaste.images`。有 `kind: "inline-svg"` 时，在仓库根把领取 JSON 通过 stdin 传给 `node scripts/distributor-x-paste.mjs --paste-json`，改用 stdout 返回的粘贴包。离线或 HTML 模式自动执行同样的转换。没有脚本时按原文逐图导出 PNG；不得用 SVG 标签或代码块代替图片。',
      'Banner（**必填**）：先下载领取 JSON 的 `xArticlePaste.coverImageUrl`（第一张有图片地址的配图，没有时用站点分享卡），用编辑器顶部的 `input[data-testid="fileInput"][multiple]` 上传，裁剪弹窗点「Apply」。没有 banner 不得发布。',
      '「简要介绍 / Subtitle」（当前界面多数没有这个字段）若有 Subtitle，可填 `xArticlePaste.subtitle`（文章 TL;DR）。**缩略简介 / 卡片摘要**（若编辑器单独提供）只填 `xArticlePaste.cardSummary`（正文首段），**禁止**填作者三行介绍、首发短链或 `cardSummary` 以外的粘贴文首。',
      '正文：聚焦正文区后只粘一次 `keyboard.paste({ text: xArticlePaste.text, html: xArticlePaste.html })`。**不要**再粘 `authorIntroHtml` 或 `richArticleBodyPaste.html`。自备账号 / 离线没有领取 JSON 时，在仓库根用 `node scripts/distributor-x-paste.mjs --title "…" --summary "…"`（stdin=Markdown 或 `--article-html-file`）生成同结构 JSON。`xArticlePaste` 已按 X 的能力转好：正文（两级标题、表格改列表、图片 `[[IMGn]]` 占位）→ 单独一行首发短链（若有）→ 分隔线后的作者介绍三段（放最末尾）。缩略简介单独用 `cardSummary`，作者介绍不要放到文首。',
      '粘贴的图片不会上传。按 `xArticlePaste.images` 逐张处理（`images[n-1]` 对应 `[[IMGn]]`）：有 `localPath` 直接使用对应本地 PNG，其他图片从 `src` 下载到本地。选中对应 `[[IMGn]]` 占位段落，点「Insert → Media」，在 Media 弹窗里用 `page.setInputFiles(\'[role="dialog"] input[type="file"]\', 路径)` 上传（编辑器外层的 `fileInput` 是封面入口，不要用来插正文图）；有图注时写进弹窗里的 `[role="dialog"] textarea`。',
      '发布前核对：对照原文确认每张示意图已在原位置显示、图注正确，不含 `<svg`、`&lt;svg`、`viewBox=`、转换说明或 `[[IMGn]]` 残留。缺图、转图失败或源码残留时停止发布。顶部有 banner；正文开头是文章内容，不是作者介绍；粘贴文末依次是单独一行首发短链（若有）→ 分隔线后的作者介绍三段，各自成段、没有和正文最后一段粘在一起；缩略简介字段用的是正文首段（`cardSummary`），不是作者介绍或短链。',
      '菜单或弹窗的遮罩会挡住点击：选择器必须只匹配一个元素，被挡时先用 evaluate 算坐标再 `page.mouse.click`。',
      '点「Publish」，在确认弹窗里再点 `[role="dialog"]` 内的「Publish」。之后弹出的 Boost（付费推广）直接关掉，不付费。',
    ],
    snippets: [],
    verify:
      '发布完成后地址应跳到 `https://x.com/<账号>/status/<ID>`，或在 `compose/articles` 的 Published 列表见到该标题；`/compose/articles/edit/<id>` 仅 Draft 不能记 published。',
    success:
      '任务台 `articleUrl` 填 `/status/<ID>` 完整链；不要用 Articles 草稿 edit 链代替。',
  },
  xiaohongshu: {
    verifiedAt: '2026-11-29',
    entry: 'https://creator.xiaohongshu.com/publish/publish?from=menu&target=article',
    login: '跳到 creator.xiaohongshu.com/login 登录页，就是未登录。',
    steps: [
      '「写长文」「新的创作」若 `page.click` 被 `<span>` 拦截，用 `evaluate` 按按钮文案 `click()`，不要点外层容器。',
      '先关掉「图片可以编辑啦」等功能引导（弹窗右上角 X）。',
      '标题：`page.fill(\'textarea[placeholder="输入标题"]\', 任务 title)`（≤64 字）。',
      '正文 tiptap：**勿粘 `authorIntroHtml`/blockquote**（第 1 张图会空白）。任务台用领取 JSON 的 `xhsTiptapPaste`；离线/自备账号在仓库根 `node scripts/distributor-xhs-paste.mjs --title "…" --summary "…"`（stdin=Markdown 或 `--article-html-file`）一次生成后 `keyboard.paste({ text, html })`；表格改列表（同 X），图片可 `[[IMGn]]` 占位。粘贴后「字数」须远大于 500。',
      '占位图：选中段落后 `waitForFileChooser` + 工具栏图片 + 本地上传；可跳过非关键图。**卡片分页（1/N）页不算发布成功。**',
      '点「一键排版」（默认「逻辑结构」）后**必须**运行「核对第 1 张卡片」片段：第 1 张应有平台标题（标题框）与 `xhsTiptapPaste.lead`，**不应**在标题/阅读时长后再出现一遍同款标题；缺 lead 或第 1 张近乎空白则重粘粘贴包并重新排版。',
      '核对通过后点**「下一步」**至笔记表单：`input[placeholder*="填写标题"]`（≤20 字）。笔记正文（≤1000 字）填 `summary`，不能用作者介绍或作者署名；文首可加一行作者署名（来自 `authorIntroHtml` 纯文本，非 blockquote），但摘要本身不能是作者介绍。',
      '笔记标题按「标题过长」截短。话题在笔记正文末尾 `#智能体` 等，回车选联想，最多 3 个。',
      '「原创声明」直接勾选「原创」，不要再问站长；「翻译授权」「转载许可」仍按安全规则先问站长。最终「发布」用 `getBoundingClientRect` + `mouse.click`，避免点到浮动 `xhs-publish-btn`。',
    ],
    snippets: [
      {
        label: '打开写长文（规避 click 拦截）',
        code: '[\'写长文\', \'新的创作\'].forEach((label) =>\n  [...document.querySelectorAll(\'*\')].find((e) => e.textContent?.trim() === label)?.click());',
      },
      {
        label: '笔记表单赋值（evaluate 单对象）',
        code: 'await page.evaluate(({ noteTitle, summary }) => {\n  const titleInput = document.querySelector(\'input[placeholder*="填写标题"]\');\n  if (titleInput) {\n    titleInput.value = noteTitle;\n    titleInput.dispatchEvent(new Event(\'input\', { bubbles: true }));\n  }\n  const desc = document.querySelector(\'textarea[placeholder*="正文"]\');\n  if (desc) {\n    desc.value = summary.slice(0, 1000);\n    desc.dispatchEvent(new Event(\'input\', { bubbles: true }));\n  }\n}, { noteTitle, summary });',
      },
      {
        label: '核对第 1 张卡片非空（一键排版后）',
        code: 'const lead = xhsTiptapPaste?.lead || "";\nconst card1 = await page.evaluate(({ title, lead }) => {\n  const chunk = document.body.innerText || "";\n  const t12 = title ? title.slice(0, Math.min(12, title.length)) : "";\n  const hasLead = lead && chunk.includes(lead.slice(0, 20));\n  const pageOne = chunk.includes("1/");\n  let dupTitle = false;\n  if (t12 && pageOne) {\n    const i = chunk.indexOf(t12);\n    if (i >= 0) dupTitle = chunk.indexOf(t12, i + t12.length) >= 0;\n  }\n  const emptyFirst = pageOne && !hasLead && !/一、|先给结论/.test(chunk);\n  return { ok: !emptyFirst && hasLead && !dupTitle, hasLead, dupTitle, preview: chunk.slice(0, 220) };\n}, { title, lead });\nif (!card1.ok) throw new Error("xhs card 1: fix lead or duplicate title; regenerate xhsTiptapPaste and re-layout");',
      },
      {
        label: '粘贴 xhsTiptapPaste（任务台已生成）',
        code: 'const paste = xhsTiptapPaste;\nif (!paste?.html || !paste?.text) throw new Error("missing xhsTiptapPaste");\nawait page.click("loc=css:.tiptap.ProseMirror");\nawait page.keyboard.paste({ text: paste.text, html: paste.html });',
      },
    ],
    verify:
      '打开 https://creator.xiaohongshu.com/new/note-manager ，在「审核中」「审核未通过」或「已发布」按标题匹配（笔记标题可能被截到 20 字）；长文「一键排版」预览页不算发布成功；noteId 在 `note-card` 的 `data-impression` 里。',
    success:
      '笔记管理出现该笔记且确认已收稿；`articleUrl` 优先 `https://www.xiaohongshu.com/explore/<笔记ID>`，审核中若无 explore 链可填笔记管理页并在 notes 写明笔记 ID，记 `published`；勿填仅停留在发布流程的 URL。',
  },
  zhihu: {
    verifiedAt: '2026-11-28',
    entry: 'https://zhuanlan.zhihu.com/write',
    login: '跳到 www.zhihu.com/signin 登录页，就是未登录。',
    steps: [
      '标题填 `textarea[placeholder="请输入标题（最多 100 个字）"]`。',
      '正文是 Draft.js（`.public-DraftEditor-content`）：聚焦后**先** `page.keyboard.paste({ text, html: authorIntroHtml })` **再** `paste({ text, html: 正文HTML })`（`text` 必填）。顺序不能反；作者介绍不在站内正文 DOM 里，漏粘就会缺块。',
      '第二次粘贴后核对文首应有三段引用样式作者信息，再核对标题层级、表格、列表与图片；图片会自动转存到 pic-private.zhihu.com，等转存完成后再继续。',
      '封面：`page.setInputFiles(\'input.UploadPicture-input\', 路径)` 上传正文第一张图。',
      '话题：先点「添加话题」，再鼠标点击「搜索话题...」输入框（不点击就输入不进去），输入关键词后点击输入框下方匹配的结果，最多 3 个。',
      '「创作声明」选「原创」或平台等价项，不要再问站长；「翻译授权」「转载许可」仍先问站长。「投稿至问题」和专栏保持默认。',
      '点「发布」，按钮显示「发布中…」，约 15 秒后跳转。',
    ],
    snippets: [],
    verify:
      '发布跳转后 URL 为 `https://zhuanlan.zhihu.com/p/<ID>`（无 `/edit`），打开核对章节标题、表格与图片；仍在 `/write` 或 `/p/<ID>/edit` 则未成稿。',
    success:
      '任务台 `articleUrl` 必须为 `https://zhuanlan.zhihu.com/p/<ID>`，不带 `/edit`。',
  },
  toutiao: {
    verifiedAt: '2026-11-29',
    entry: 'https://mp.toutiao.com/profile_v4/graphic/publish',
    login: '跳到 mp.toutiao.com/auth/page/login 登录页，就是未登录。',
    steps: [
      '先收起右侧「头条创作助手」抽屉（挡住标题与 `.ProseMirror` 点击）。顶部无关旧草稿不要点开。',
      '标题：`page.fill(\'textarea[placeholder*="请输入文章标题"]\', 截短标题)`（2～30 字）。填写后页面不得仍提示「还需输入 N 个字」；勿只靠 `evaluate` 赋 `value` 而不 `fill`/`input` 事件。',
      '导语/摘要若有，填任务 `summary` 压缩，禁止作者介绍、署名或文首作者 blockquote。',
      '正文 ProseMirror：与 T3 等已发布图文同一套路——`page.click(".ProseMirror")` 后先 `keyboard.paste({ text, html: authorIntroHtml })` 再 `paste({ text, html: 正文HTML })`；发布前 `textContent.length` 应明显大于 500。勿用 `innerHTML` 赋 `value`（易只剩个位数或 `undefined`）。',
      '粘贴后核对正文开头的 blockquote 数量：只能有一块三行作者介绍。多出来的引用块（重复介绍或带标题的引用）先删掉再继续。',
      '表格/图片大多能保留；标题会扁平、部分外链会丢，记手册偏差。封面有正文图即可；「投放广告」保持默认。',
      '取消「头条首发」「同时发布微头条」。「作品声明」留空，需声明时先问站长。',
      '「草稿保存中」可能一直不结束，不影响发布；只要「预览并发布」可点就继续。',
      '点「预览并发布」，预览页点「确认发布」。',
      '核对：在 `profile_v4/graphic/articles` 按截短标题找已收稿记录（含审核中或审核未通过）；仅 `manage/draft` 有稿则记 `draft`。',
    ],
    snippets: [
      {
        label: '收起创作助手',
        code: '[...document.querySelectorAll(\'button, [role="button"]\')]\n  .find((e) => /创作助手|收起|关闭/.test(e.textContent || e.getAttribute(\'aria-label\') || \'\'))?.click();',
      },
      {
        label: '核对标题与正文字数',
        code: 'await page.evaluate(() => ({\n  titleLen: document.querySelector(\'textarea[placeholder*="文章标题"]\')?.value?.length,\n  proseLen: document.querySelector(\'.ProseMirror\')?.textContent?.length,\n}));',
      },
    ],
    verify:
      '打开 https://mp.toutiao.com/profile_v4/graphic/articles 按截短后的标题找已收稿记录（含审核中或审核未通过）；若无，再查 https://mp.toutiao.com/profile_v4/manage/draft — 仅草稿箱有则为 draft，不能记 published。确认无「首发」误勾选。',
    success:
      '图文列表出现该文（通常审核中）；`articleUrl` 用列表预览/详情链或后续 `https://www.toutiao.com/item/<ID>`，勿只填 `graphic/publish` 编辑页。',
  },
  '51cto': {
    verifiedAt: '2026-11-29',
    entry: 'https://blog.51cto.com/blogger/publish',
    login: '跳到 blog.51cto.com 登录页，或发文页要求登录，就是未登录。',
    steps: [
      '悟空编辑器页面：标题填发文页标题输入框；正文用任务 Markdown（无与标题相同的首条 `#` 标题）。优先整篇粘贴 Markdown；若预览不识别再按站内 HTML 规则粘贴。',
      '粘贴后核对预览：章节标题、代码块、引用与图片；站内图（2aran.com）若预览裂图，下载后走编辑器上传，替换为 51CTO 图床地址。',
      '填写摘要/分类/标签（若有弹窗）：摘要用任务 summary 压缩，禁止作者介绍、署名或文首作者 blockquote；标签从站内 tags 就近选，最多按页面限制。',
      '分类和自动标签会继承上一篇：先清掉旧标签，再按本任务选。分类必须选到二级分类，只选一级会提交失败。',
      '标签输入框 `#tag-input` 尺寸为 0，click 和 fill 都会失败：用 evaluate 对它 `focus()`，再 `page.keyboard.type(标签)` 并回车。',
      '「原创」类声明直接勾选，不再问站长；「翻译授权」「转载许可」仍先问站长。邀请码活动弹窗非本任务范围时不要误填。',
      '点「发布」或「提交审核」（以页面按钮文案为准）。发布后按「核对」在创作中心文章列表找成稿，不凭仍在 `/blogger/publish` 或 `/blogger/draft/` 编辑页记 published。',
    ],
    snippets: [],
    verify:
      '发布成功会跳到 `https://blog.51cto.com/blogger/success/<id>`。再打开 https://blog.51cto.com/creative-center/manager 在「文章管理」按任务 title 匹配；或打开 `https://blog.51cto.com/blogger/draft/<did>` 仅当手册确认仍为草稿且列表无已发布项时用 `status: draft`。',
    success:
      '文章管理列表出现该标题且确认收稿（含审核中和审核未通过）；`articleUrl` 填读者链 `https://blog.51cto.com/u_<uid>/<id>`（成功页或列表给出的博文链），勿只填 `blogger/publish` 或草稿 edit 链。',
  },
  segmentfault: {
    verifiedAt: '2026-12-03',
    entry: 'https://segmentfault.com/write',
    login: '发文页没有标题框 `#title`，或停在登录页，就是未登录。已登录时第一次可能停在 `https://segmentfault.com/howtowrite`，点「我已知晓，继续撰写」进入 `/write?freshman=1`，这不是未登录。',
    steps: [
      '打开 https://segmentfault.com/write。若页面是「如何写文章」，点「我已知晓，继续撰写」。',
      '标题填 `#title`（placeholder「请输入标题」）。正文不要再放与标题相同的首条 `#` 标题。',
      '正文是 `.sf-editor` 里的 CodeMirror，占位文案是「内容描述」，这就是正文，不是单独的摘要框。用 `CodeMirror.setValue` 写入任务 Markdown（含文首作者介绍与首发短链）。',
      '标签点「+ 添加标签」，从任务 tags 就近添加。',
      '文章类型默认「原创」（`#formHorizontalRadios1`）。只有文章本身是转载或翻译时才改选。定时发布 `#isTiming`、注明版权 `#license` 默认关闭，不要为了发出去打开。',
      '封面选填。需要封面时点「设置封面」，比例 21:9，用正文里的配图。',
      '点「提交」，不要点「舍弃草稿」。仍停在 `/write` 只能记草稿。',
    ],
    snippets: [
      {
        label: '写入思否正文',
        code: "document.querySelector('.sf-editor .CodeMirror').CodeMirror.setValue(markdown)",
      },
    ],
    verify:
      '提交后离开 `/write`，打开成稿页核对标题与首段。仍停在 `/write` 或 `/howtowrite` 记 `draft`，不能记 published。',
    success:
      '读者链形如 `https://segmentfault.com/a/<id>`。勿把 `/write`、`/howtowrite` 或仍在编辑器里的地址当成已发布。',
  },
  wechat: {
    verifiedAt: '2026-12-03',
    entry: 'https://mp.weixin.qq.com/cgi-bin/appmsg?t=media/appmsg_edit_v2&action=edit&isNew=1&type=77',
    login: '打开 https://mp.weixin.qq.com/ 后是扫码/账号登录页，就是未登录。优先尝试手机号验证码登录（手机号或验证码须由站长提供/输入时交还任务空间，不猜、不切账号）；当前网页版若无短信验证码入口，则交还任务空间由站长用管理员微信扫码或账号密码登录，扫码/验证码须站长在场。',
    steps: [
      '从公众号首页「新的创作 → 文章」进入编辑器。新手引导 `.education-dialog` 会叠多层，DOM 里第一条可能是隐藏的。只点宽高大于 200 的对话框里的「我知道了」，直到没有可见引导。',
      '标题是可见的 `.ProseMirror`（placeholder「请在这里输入标题」），上限 64。隐藏的 `textarea#title` 尺寸为 0，`page.fill` 会失败。滚进视口后点标题区，用 `keyboard.insertText`。粘贴正文会把标题滚出视口，填标题前先滚回来。',
      '作者栏 `input.js_author`（placeholder「请输入作者」）上限 8 字，是署名，不是三行作者介绍。任务默认留空。声明原创时对话框要求作者非空：填账号显示名，派发 `input` 事件后再点确定；只改 `.value` 校验仍会说作者为空。',
      '正文是另一个 `.ProseMirror`。先粘 `authorIntroHtml`，再粘 `richArticleBodyPaste.html`。聚焦后 `keyboard.paste({ text, html })`，`text` 给短纯文本，`html` 给全文。图片会转到 `mmbiz.qpic.cn`。',
      '摘要是 `textarea.js_desc`，选填，上限 120，填任务 summary，禁止作者介绍、署名或文首作者 blockquote。改值后派发 `input` 和 `change`。',
      '封面点 `.js_cover_btn_area`（「拖拽或选择封面」），从正文已插入的图片里选第一张，下一步，在「编辑封面」里确认。确认按钮可能在视口外，先 `scrollIntoView`。成功是 `.js_cover_preview_new` 出现 `mmbiz.qpic.cn` 背景图。正文工具栏「本地上传」不是封面入口。',
      '原创：设置行显示「未声明」时点开，选「文字原创」。快捷转载默认开启（所有账号均可转载），这是转载许可，关掉，文案变为「未开启，只有白名单账号才能转载」。勾选原创协议后确定，行内应显示「文字原创 · 作者: …」。',
      '首次发表可能弹出「创作来源」。文章不涉及时事、公共政策、社会事件，也未声明为 AI 生成时，点「无需声明并发表」。',
      '发表会进入群发通知，并消耗当日通知次数。若弹出「微信验证」管理员扫码，把任务空间交给站长，不要绕过。扫码完成前不得记 published。',
      '草稿列表能看到标题只说明已保存。带 `tempkey` 的预览写着「此为临时预览链接，将在短期内失效」，不是读者链。',
    ],
    snippets: [
      {
        label: '关掉可见的新手引导',
        code: "for (const dialog of document.querySelectorAll('.education-dialog')) { const box = dialog.getBoundingClientRect(); if (box.width < 200) continue; const button = [...dialog.querySelectorAll('button')].find((node) => node.innerText.trim() === '我知道了'); button?.click() }",
      },
      {
        label: '原创作者栏触发校验',
        code: "const input = document.querySelector('input[placeholder=\"请输入作者\"].js_author'); input.focus(); input.value = name; input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }))",
      },
    ],
    verify:
      '首页「近期发表」或发表记录出现该标题且为已发表。`articleUrl` 必须是 `https://mp.weixin.qq.com/s/…` 且不含 `tempkey`。草稿列表、`cgi-bin/appmsg` 编辑页、临时预览都记 `draft`。',
    success:
      '读者链为 `https://mp.weixin.qq.com/s/<id>`，不含 `tempkey`，且不在 `cgi-bin/appmsg` 编辑页或公众号首页。',
  },
  weibo: {
    verifiedAt: '2026-11-29',
    entry: 'https://card.weibo.com/article/v5/editor',
    login: '跳到 weibo.com 登录页，或 card.weibo.com 要求登录，就是未登录。',
    steps: [
      '旧草稿可能已经损坏（大量空图），不要接着旧草稿写，新建一篇空白文章。',
      '头条文章编辑器（v5）：先点「写文章」或进入空白草稿。标题填顶部标题框；导语可填任务 summary 压缩版（可留空），禁止作者介绍、署名或文首作者 blockquote。',
      '正文是 TipTap（`.ProseMirror`）：按「富文本编辑器」规则粘贴站内原文 HTML，不直接粘 Markdown。`keyboard.paste` 的 `text` 太长时编辑器会退回纯文本：`text` 只给一小段（如标题），`html` 给全文。标题层级保留 h2/h3；表格若丢失按手册偏差记录。',
      '图片必须落到微博图床：外链或本站图不能指望自动持久化。逐张下载后，在正文对应位置用编辑器上传/粘贴图片（勿仅用 base64 insertHTML）；等编辑器 `img src` 变为 `*.sinaimg.cn` 再继续。',
      '封面会继承上一篇的旧图：先删掉旧封面，再上传本文正文第一张可用图作题图（按页面「文章封面」入口）。',
      '「仅粉丝阅读全文」默认是勾选的，要取消。「赞赏」「同步新浪看点」等特权项默认不开启；「原创」直接勾选，「翻译授权」「转载许可」仍先问站长。',
      '正文完成后点「下一步」编辑 accompanying 短微博，再点「发布」（或「定时发」若站长明确要求定时）。仅保存草稿未点发布时只能记 `draft`。',
    ],
    snippets: [
      {
        label: '聚焦正文（ProseMirror）',
        code: 'document.querySelector(\'.ProseMirror\')?.focus()',
      },
    ],
    verify:
      '成稿链最稳的取法：打开 `https://weibo.com/ajax/statuses/mymblog?uid=<uid>&page=1`，在最新一条的 `url_struct` 里找 `ttarticle/p/show?id=` 链接。也可在 https://weibo.com/ 个人主页「文章」列表，或编辑器「已发布」列表，按标题匹配；`#/draft/<id>` 仅草稿不能记 published。打开成稿链核对标题与首段。',
    success:
      '前台可见头条文章链（形如 `https://weibo.com/ttarticle/p/show?id=...` 或列表给出的文章 URL）；`articleUrl` 填该读者链，勿只填 `card.weibo.com/article/v5/editor#/draft/...`。',
  },
  'douyin-article': {
    verifiedAt: '2026-12-20',
    entry: 'https://creator.douyin.com/creator-micro/content/upload?default-tab=5',
    login: '打开 creator.douyin.com 跳到登录页或出现「登录」就是未登录。登录优先用手机号验证码：输入手机号后获取验证码，验证码或手机号须站长提供/输入时交还任务空间，由站长在场完成；不要猜验证码或切换其他账号。',
    steps: [
      '作品发布页选「发布文章」（直达 `https://creator.douyin.com/creator-micro/content/post/article?default-tab=5&enter_from=publish_page&media_type=article&type=new`）。若提示「你还有上次未发布的文章，是否继续编辑？」，本任务已有草稿才点「继续编辑」，否则点「我要发文」新建，不覆盖旧稿。',
      '文章标题填 `input[placeholder="请输入文章标题，最多不超过30个字"]`，上限 30 字；超过时从原标题截短并记入回报。',
      '文章摘要填 `input[placeholder="添加内容摘要或文章精彩部分吸引用户阅读，最多不超过30个字"]`，上限 30 字，从任务 `summary` 压缩，不编造；禁止作者介绍、署名或文首作者 blockquote。',
      '正文是 `.tiptap.ProseMirror`：先粘领取 JSON 的 `richArticleBodyPaste.html`（已去掉文首作者介绍），再粘一条分隔线（`<hr>`），最后粘 `authorIntroHtml` 作者介绍三段；参考 X 平台顺序，作者介绍放整篇最末尾，不要放文首。聚焦后 `keyboard.paste({ text, html })`，`text` 给短纯文本，`html` 给全文。等正文图片全部加载。',
      '文章头图和封面都必填：点「点击上传图片」或「点击上传封面图」，从本地上传正文第一张可用图（先下载任务 Markdown 中的第一张图），按页面提示完成裁剪/确认。',
      '话题最多 5 个，从任务 tags 就近选择。「配乐」不要跳过：打开配乐选择，从平台曲库选一首适合文章语气的无人声轻音乐或科技感背景音乐（先试听，优先纯音乐，避开人声歌曲、DJ 和搞笑音效），确认配乐已添加到文章；曲库打不开或没有可用曲目时停下核对并记入手册偏差，不静默无声发布。「谁可以看」保持「公开」，「发布时间」保持「立即发布」。',
      '点底部「发布」。若出现二次确认、手机号验证或实名验证，按提示处理；验证码或扫码须交还任务空间由站长完成，不能绕过。',
      '发布后按「核对」到内容管理文章列表确认，不把编辑页当已发布。',
    ],
    snippets: [],
    verify:
      '打开 `https://creator.douyin.com/creator-micro/content/manage`（内容管理 → 作品/文章）按任务标题找到稿件；`creator-micro/content/upload`、`creator-micro/content/post/article` 编辑页、草稿和首页都不算已发布。',
    success:
      '内容管理列表出现该标题并取得可达的稿件详情/预览链接；平台已收稿即记 `published`，审核中或审核未通过写进 notes；`articleUrl` 填列表中的稿件链接，不填 `creator-micro/content/upload` 或 `/post/article` 编辑页。',
  },
}

// 长文任务默认执行顺序（任务台建任务、智能体逐平台发布均按此排序；后台勾选顺序也会被规范化到此列表）。
export const DISTRIBUTION_AGENT_PLATFORM_IDS = [
  'juejin',
  'zhihu',
  'twitter',
  'wechat',
  'douyin-article',
  'weibo',
  'csdn',
  'xiaohongshu',
  'toutiao',
  '51cto',
  'segmentfault',
]

for (const id of DISTRIBUTION_AGENT_PLATFORM_IDS) {
  if (!DISTRIBUTION_PLAYBOOKS[id]) throw new Error(`DISTRIBUTION_PLAYBOOKS missing: ${id}`)
}
for (const id of Object.keys(DISTRIBUTION_PLAYBOOKS)) {
  if (!DISTRIBUTION_AGENT_PLATFORM_IDS.includes(id)) throw new Error(`DISTRIBUTION_AGENT_PLATFORM_IDS missing: ${id}`)
}

export { DISTRIBUTION_SHORT_AGENT_PLATFORM_IDS, DISTRIBUTION_SHORT_PLAYBOOKS } from './shortPlaybooks.js'

export function getDistributionPlaybook(id, mode = 'article') {
  const key = String(id || '').trim().toLowerCase()
  if (mode === 'short') return DISTRIBUTION_SHORT_PLAYBOOKS[key] || null
  return DISTRIBUTION_PLAYBOOKS[key] || null
}
