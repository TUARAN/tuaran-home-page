---
name: 2aran-distributor
description: >
  东尼分发 Skill（2aran-distributor）。站长任务台用调度电脑浏览器、自备账号模式用 ego lite，把观点、文章发到各内容平台；电子书和开源项目已列入平台清单，没有手册的平台不要执行。
  Use when: 用户粘贴「2aran 分发任务」或「自备账号」分发任务，或要求把观点、文章、电子书、开源项目同步到自己的内容平台账号。
metadata:
  version: "1.25.0"
---

# 2aran-distributor

由 2aran.com 的 `lib/distribution/` 生成，不要直接修改本文件。公开下载见站内「东尼分发 Skill」；在调度电脑维护 skill 时可运行 `npm run distributor:skill:install` 同步到本机，或按 install.md 下载 SKILL.md。

## 开工前

- 任务里写明了 harness 版本。本 skill 的版本是 `1.25.0`；与任务不一致时，先主动把本机 skill 更新到任务要求的版本（任务台在调度电脑按 install.md 或 `npm run distributor:skill:install` 更新；访客见「自备账号模式」安装说明），新开一轮会话确认 skill 已加载后再开工；无法自行更新时再停下说明。
- 站长通过 Grok Bot 调度分发时：任务在调度电脑上由译文和分发助手领取并执行，使用调度电脑上已有的浏览器（见「站长任务台 · 浏览器与账号」）。
- 本 skill 当前优先服务上述路径；站长未另行要求复制前，不要拆成给其他智能体客户端或其他模型的并行手册。
- 只执行任务里列出、且本 skill 有对应形态手册的平台。平台清单里标为待支持、或下文没有手册的平台，直接跳过，回报写「手册未写」；不要边探索边发布，也不要为此询问。
- 按任务里的平台顺序逐个处理：一个平台发布并核对完，再开始下一个。

## 平台清单

分发分成四种形态：观点（`short`）、文章（`article`）、电子书（`ebook`）、开源项目（`opensource`）。每一项写明「已支持」才有下文手册，可以执行。标成待支持的平台只在清单里占位：任务里如果出现，跳过并回报「手册未写」，不要探索发布，不要询问。电子书和开源项目目前整类都没有手册，任务台也不会为它们建任务。

### 分发观点（`short`）已支持 5/28

- 即时观点：微博（`weibo`，已支持）、即刻（待支持）、X（`twitter`，已支持）、知乎-写想法（`zhihu`，已支持）、掘金沸点（`juejin`，已支持）、脉脉（待支持）、雪球（待支持）、Bsky（待支持）、Threads（待支持）
- 图文短内容：小红书（待支持）、抖音(图文)（待支持）、视频号(图文)（待支持）、快手(图文)（待支持）、B站（待支持）、Instagram（待支持）、Pinterest（待支持）、Facebook（待支持）
- 社区与专栏：知识星球（待支持）、微信公众号(图文)（待支持）、百家号（待支持）、豆瓣（待支持）、小黑盒（待支持）、得到（待支持）、微头条（`toutiao`，已支持）、LinkedIn（待支持）、Substack（待支持）、Reddit（待支持）
- 私域社群：飞书/企微/钉钉社群（待支持）

### 分发文章（`article`）已支持 11/31

- 媒体：微信公众号（`wechat`，已支持）、知乎（`zhihu`，已支持）、网易号（待支持）、微博头条（`weibo`，已支持）、少数派（待支持）、抖音文章（`douyin-article`，已支持）、豆瓣（待支持）、今日头条（`toutiao`，已支持）、百家号（待支持）、搜狐号（待支持）、B站专栏（待支持）、Twitter Articles（`twitter`，已支持）、小红书（`xiaohongshu`，已支持）
- 博客：CSDN（`csdn`，已支持）、掘金（`juejin`，已支持）、51CTO（`51cto`，已支持）、开源中国（待支持）、简书（待支持）、博客园（待支持）、Medium（待支持）、思否（`segmentfault`，已支持）、InfoQ（待支持）
- 云与开发者：腾讯云开发者社区（待支持）、华为云开发者博客（待支持）、百度云千帆（待支持）、ModelScope 魔搭（待支持）、阿里云开发者社区（待支持）、华为开发者文章（待支持）、支付宝开放平台（待支持）、火山引擎开发者社区（待支持）、电子发烧友（待支持）

### 分发电子书（`ebook`）已支持 0/14

- 知识付费 / 小册：小报童（待支持）、知识星球（待支持）、掘金小册（待支持）、知乎盐选（待支持）、得到（待支持）、极客时间（待支持）
- 网文小说：起点中文网（待支持）、番茄小说（待支持）、七猫小说（待支持）、晋江文学城（待支持）、纵横中文网（待支持）、刺猬猫（待支持）
- 电子书长尾：微信读书（待支持）、传统出版社（待支持）

### 分发开源项目（`opensource`）已支持 0/26

- 开源发布：GitHub（待支持）、Gitee（待支持）、GitCode（待支持）、GitLab（待支持）、Product Hunt（待支持）、Show HN（待支持）
- 开发者社区：掘金（待支持）、CSDN（待支持）、V2EX（待支持）、开源中国（待支持）、思否（待支持）、InfoQ（待支持）、DEV（待支持）、Medium（待支持）
- 社交扩散：微博（待支持）、X（待支持）、即刻（待支持）、Reddit（待支持）、LinkedIn（待支持）、Bsky（待支持）
- 云与技术生态：腾讯云开发者社区（待支持）、阿里云开发者社区（待支持）、华为云开发者博客（待支持）、华为开发者文章（待支持）、ModelScope 魔搭（待支持）、火山引擎开发者社区（待支持）

## 站长任务台 · 浏览器与账号

- 在调度电脑上使用已有浏览器完成领取与发布，由译文和分发助手操作；不依赖站长 Mac 上的 Cursor private worker，也不要求安装 ego lite。
- 每个平台先确认已登录；调度电脑上可能已有各平台登录态，先核对再决定是否需要 handOff。未登录时 handOff 给站长本人登录；验证码、扫码须站长在场，站长回复后再继续。
- 全部平台处理完后关闭本次任务使用的浏览器会话或标签页，不要留下未关闭的编辑页。
- 富文本正文（Tiptap / ProseMirror / Draft.js）与知乎、T3 任务成功路径一致：聚焦后 `page.keyboard.paste({ text, html })`，`text` 与 `html` 须同时提供。不要用 `innerHTML` / `innerText` / `execCommand` 当捷径。
- `page.evaluate(fn, data)` 的 `data` 只能是单个 JSON 可序列化对象；多个字段包进一个对象，勿把 `title`、`summary` 当作第二、第三个参数。

## 安全规则

- 「原创声明」统一勾选「原创」，不再停下来问站长。`翻译授权`、`转载许可` 仍须先问站长，不能自行勾选；CSDN 转译文章选「原创」见「内容处理」。
- 编辑器里已有标题或正文时不要覆盖，先问站长是继续编辑还是新建。
- 同一平台发布失败后，先到平台的草稿箱和文章列表确认有没有留下内容，再决定是否重试，避免重复发布。
- 只处理任务里列出的平台。

## 内容处理 · 观点帖

- 任务 `contentShape` 为 `short` 时表示观点帖（沸点、推文、想法、微博、微头条等），不叫「短文章」。与对应平台 `mode: short` 手册配合；长文仍走「内容处理」长文规则。
- 正文以领取 JSON 的 `variants.<platformId>.text` 为准，不要改写任务措辞；无 `authorIntroHtml`，不要粘三行 blockquote。
- 文内「本站」改成「我的个人站」。`appendSourceLink` 为 true 时文末可能已含 `原文：<url>`，勿重复追加。
- 观点帖按各平台手册核对字数与链接；图片仅当 `media` 非空且手册要求时处理。
- 回报 `articleUrl` 仍为各平台公开帖链（推文 status、沸点 pin、想法等）。

## 内容处理

- 正文使用任务里的 Markdown 原文，保留图片、代码块、引用和标题层级；文首顺序为：单块三行作者 blockquote → 单独一行本篇首发短链（`https://2aran.com/s/…`）→ 正文（建任务已预处理）。不要把短链放在作者介绍前，也不要删掉短链。建任务时已将「适用范围」等边界说明引用挪到文末（紧贴「## 来源」之前）；转译稿分发时会去掉「某某在某日写了…」类开场。不要把三行作者介绍合并成普通段落或拆成多个引用块。X 粘贴包例外：正文在文首，作者介绍放在文末，见下条。
- 来源对账（#937）：任务 JSON 里有 `shortLinks` / `sourceLinks`（键为平台 id）时，在该平台粘贴前把正文、粘贴包里的首发短链 `https://2aran.com/s/…` 换成 `shortLinks[平台 id]`，需要填站内原文的字段用 `sourceLinks[平台 id]`。只替换链接本身，不改其他文字；没有对应键时保持原链接。
- 文末「## 来源」节标题已写明来源；节内不要再写「来源」二字，直接列作者、原标题、原链、日期、刊物等。仅保留一条外部原文出处；不出现「原创」「转译原文」等标签，正文不出现「转译」二字，不写「非站内原创」，也不重复文首已写的首发短链 `https://2aran.com/s/…`。无外部出处时整节省略，不要用短链或「原创」占位。建任务已预处理。
- 平台编辑页有独立「标题」输入框时：标题只填该输入框，正文不得再保留与标题相同的首条 `#` 标题（建任务时已去掉；若仍出现，发布前先删掉）。
- 正文里指代站点的「本站」改成「我的个人站」，其他内容不改写。
- 掘金：站内图床（2aran.com）与预览「转存失败」/裂图必须走「下载 → 编辑器上传 → 替换 Markdown 链接」；含 `<figure>`/`<svg>` 的 HTML 需截图或导出 PNG 后上传替换，不能只粘贴原始 HTML。详见掘金手册「图床替换」。
- 站内 TL;DR 旁的作者介绍不在 `article.prose-tuaran` 里。掘金/CSDN/51CTO/思否 用任务 `markdown`（含文首作者 blockquote 与首发短链单行）；富文本平台（知乎、今日头条、微博头条、微信公众号）须先粘 `authorIntroHtml`，再粘领取 JSON 的 `richArticleBodyPaste.html`（已去掉文首作者 blockquote 与短链行），**勿**把整份 `markdown` 渲染进正文（会重复两遍作者介绍）。平台「简要介绍 / 导语 / 摘要」只填任务 `summary` 或 `richArticleBodyPaste.subtitle`（文章 TL;DR），**禁止**填 `authorIntroHtml` 纯文本或作者署名。**X 例外**：只粘一次领取 JSON 的 `xArticlePaste`（正文 → 首发短链行 → 分隔线后的文末作者介绍三段，作者介绍放最末尾）；缩略简介 / 卡片摘要填 `xArticlePaste.cardSummary`（只取正文首段，不是短链也不是作者介绍）；若有 Subtitle 字段可填 `subtitle`（TL;DR）。banner 必填，用 `xArticlePaste.coverImageUrl`。**抖音文章例外**：作者介绍放整篇最末尾，参考 X 的顺序：正文用 `richArticleBodyPaste.html`，文末加分隔线后再粘 `authorIntroHtml` 三段，不再放文首。**小红书长文例外**：禁止把 `authorIntroHtml` / 三行 blockquote 粘进 tiptap（一键排版后第 1 张图易空白）；标题只填长文标题框，tiptap 文首勿再粘同款标题。tiptap 只用 `xhsTiptapPaste` 或 `distributor-xhs-paste.mjs` 输出：`keyboard.paste` 后文首为摘要首句 + 正文。51CTO 与思否优先整篇 Markdown，不行再走 HTML。思否正文写入 `.sf-editor .CodeMirror`。公众号正文是另一个 `.ProseMirror`，作者栏最多 8 字，只填署名，不把三行作者介绍粘进作者栏。抖音文章标题和摘要各上限 30 字，摘要按上限从 `summary` 压缩，正文用 `.tiptap.ProseMirror`，文章头图和封面均必填。
- 标题超过平台字数上限时，取原标题冒号前的部分；仍超出就从原标题里删减，不新编措辞，并记进回报。
- 文章类型：正文开头注明转译或转载外部原文时，按「翻译」或「转载」发布并填写那个原文链接；否则选「原创」。**CSDN 例外（站长任务台）**：转译文章基本都经过二次创作，直接选「原创」发布，不选「翻译」、不填原文链接；站长已授权，这一项不用再问。
- 摘要按平台字数限制从任务里的 `summary` 压缩，不编造正文没有的信息。**任何平台的摘要都禁止使用作者介绍、作者署名、`authorIntroHtml` 纯文本或文首作者 blockquote**；任务 `summary` 为空时取正文首段（去掉作者介绍、短链和标题）。摘要框若默认带出正文开头或作者介绍，先清空再填；不得把文首作者介绍或正文开头原样复制到摘要字段。
- 标签从任务里的站内标签就近匹配平台可选标签。

## 核对

- 每个平台发布前在预览里核对：标题、图片全部加载、代码块数量、章节标题。
- 正文开头顺序（X、抖音文章除外）：一块三行作者介绍 → 单独一行首发短链（各平台一致）。X 粘贴包开头是正文，文末依次是单独一行首发短链（若有）→ 分隔线后的作者介绍三段（放最末尾）。抖音文章正文用 `richArticleBodyPaste.html`，文末加分隔线后粘 `authorIntroHtml` 作者介绍三段，放整篇最末尾，不放文首。其他富文本平台先粘 `authorIntroHtml` 再粘正文后，若文首出现两块以上引用、短链错位或与标题相同的标题行，按任务 `markdown` 顺序改正再发布。
- 平台确认收稿即为发布成功，统一回报 `published`。审核中或审核未通过都不等审、不重投。notes 写明收稿凭据、稿件 ID 和当时的审核状态。仅点击按钮、保存草稿或提交前被拦截不算成功。
- 任务台回报前必须完成该平台手册「核对」；未完成不得 POST `action:result` 为 `published` / `reviewing`。
- X Articles 要逐图对照原文核验。内联 SVG 必须先转 PNG 再上传，不能把图形代码、转义标签或“原页该段为页面渲染的 SVG 示意图”等转换说明贴进正文。转换失败、缺图或占位未替换时停止发布，记录原因。
- 正文里还残留 `[[IMG1]]` 这类图片占位、外链图没转存到平台图床、发布设置仍提示「图片上传未完成」时，不得报 `published` / `reviewing`，先补完图片。
- 一个平台核对通过、回报成功后再开下一个平台；不并行赶进度，不因为耗时、弹窗或多标签页跳过手册步骤。
- `articleUrl` 填成稿链接或对应稿件的收稿回执链接（各平台手册「成功标志」）；勿填编辑器、compose、write、publish 发布页或仅草稿箱入口。标题与任务不完全一致时（平台截断标题），按手册用前缀或任务 title 子串在列表里匹配。
- 掘金：`.../editor/drafts/<sid>` ≠ 成稿 `article_id`；须 `creator/home` 或 `query_list` 取 `/post/<id>`。
- CSDN：`editor.csdn.net` 仅是编辑页；成稿链在成功页或 `blog.csdn.net` 文章页。
- X：须出现 `/status/<id>` 或 Articles「Published」列表；勿把 `/compose/articles/edit/<id>` 当已发布。
- 知乎：回报链为 `https://zhuanlan.zhihu.com/p/<id>`，不能带 `/edit`。
- 头条：仅在 `profile_v4/graphic/articles`（或带「审核中」）出现才可记 published；只在 `manage/draft` 则为 draft。
- 小红书：须在笔记管理的非草稿投稿记录中看到标题匹配项；长文排版页停留不算成功。
- 51CTO：须在创作中心文章管理出现该标题；勿把 `/blogger/draft/` 编辑链当已发布。
- 思否：须离开 `/write` 并打开 `https://segmentfault.com/a/<id>` 核对标题；`/write` 与 `/howtowrite` 不是成稿。
- 公众号：须在近期发表或发表记录看到该标题，读者链为 `https://mp.weixin.qq.com/s/…` 且不含 `tempkey`；草稿箱、`cgi-bin/appmsg` 编辑页和临时预览记草稿。
- 抖音文章：须在创作者中心内容管理文章列表看到该标题并取得可达的稿件链接；`creator-micro/content/upload`、`content/post/article` 编辑页和草稿不算已发布。
- 微博：须有个人主页「文章」或已发布列表中的成稿链；`#/draft/` 仅为草稿。

## 平台手册

手册里的选择器和代码片段优先使用；失效时自己看页面处理，并记进回报的「手册偏差」。

### 掘金（`juejin`，2026-11-28 实测）

- 入口：https://juejin.cn/editor/drafts/new?v=2
- 登录判断：页面弹出登录框，或右上角出现「登录」按钮，就是未登录。
- 步骤：
  1. 编辑器是 bytemd（CodeMirror）。标题只填顶部标题输入框；正文用下方片段一次性写入（不要逐字输入），且不得含与标题相同的首条 `#` 标题。
  2. 写入后切预览核对：标题不重复；统计 `![](…)` 数量，预览里每张图须能加载。
  3. 图床替换（本站图或预览「转存失败」/裂图必做）：`await page.fetch(图片绝对URL, { saveAs: "/绝对路径/文件名.ext" })` 下载；点工具栏「图片」上传该文件；用返回的掘金 CDN 地址，在 CodeMirror 中把对应 `![](旧URL)` 整段替换为 `![](新URL)`，逐张处理直至预览无裂图。
  4. HTML/SVG 示意图：掘金不渲染 `<figure>`/`<svg>`。打开任务 `url` 站内原文，对示意图 `page.screenshot({ ... })` 存为 PNG 后按上一步上传，正文改为 `![图注](掘金URL)`；无法截图时删除原始标签，只保留图注文字。
  5. 点「发布」打开弹窗：分类按内容选（技术文章一般选「人工智能」或「前端」）；标签要先聚焦 `.publish-popup input.byte-select__input` 再输入，然后点击匹配的 `.byte-select-option`，最多 3 个；封面选正文第一张可用图；摘要 50–100 字，必须用任务 `summary` 压缩，禁止用正文开头或作者介绍（正文以作者介绍 blockquote 开头；弹窗若预填作者介绍先清空再填）。
  6. 确认弹窗内容后，点弹窗底部的发布按钮。
  7. 发布后必须按「核对」执行：编辑器 URL 里的 `.../editor/drafts/<id>` 是草稿 sid，不等于成稿 `article_id`；仅凭草稿页仍可打开不得记为已发布。
- 写入正文（page.evaluate）：

  ```js
  document.querySelector('.CodeMirror').CodeMirror.setValue(markdown)
  ```

- 核对：创作者首页按标题取成稿链接：

  ```js
  await page.goto('https://juejin.cn/creator/home', { timeout: 60000 });
const match = [...document.querySelectorAll('a')].find((a) => a.textContent?.includes(title));
const articleId = match?.href?.match(/\/post\/(\d+)/)?.[1];
  ```

- 核对：query_list API（POST，带 Cookie）：

  ```js
  const res = await fetch('https://api.juejin.cn/content_api/v1/article/query_list', {
  method: 'POST',
  credentials: 'include',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ user_id, sort_type: 2, cursor: '0' }),
});
const row = (await res.json()).data?.find((x) => x.article_info?.title === title);
  ```

- 核对：按任务 title 核对成稿：打开 `https://juejin.cn/creator/home`（勿用已失效的 `creator/content/article`）在列表里匹配标题并取 `/post/<article_id>`；或在当前页 `POST https://api.juejin.cn/content_api/v1/article/query_list`（`user_id` 来自 `GET https://api.juejin.cn/user_api/v1/user/get` 的 `data.user_id`，`sort_type: 2`，`cursor: "0"`）按标题取 `article_id`。已公开时再 `goto https://juejin.cn/post/<article_id>` 核对 `h1` 与任务标题一致。不要用 GET `list_by_user`（实测 `err_no: 2`）。
- 成功标志：创作者首页或个人 `/user/<user_id>/posts` 出现该标题，并取得投稿 ID 即为已收稿，审核中或未通过无需等待公开。任务台 `articleUrl` 必须是该 post 链接；仅当只有草稿编辑器 URL、且上述校验均失败时，才用 `status: draft` 并写编辑器 drafts 链。

### 知乎（`zhihu`，2026-11-28 实测）

- 入口：https://zhuanlan.zhihu.com/write
- 登录判断：跳到 www.zhihu.com/signin 登录页，就是未登录。
- 步骤：
  1. 标题填 `textarea[placeholder="请输入标题（最多 100 个字）"]`。
  2. 正文是 Draft.js（`.public-DraftEditor-content`）：聚焦后**先** `page.keyboard.paste({ text, html: authorIntroHtml })` **再** `paste({ text, html: 正文HTML })`（`text` 必填）。顺序不能反；作者介绍不在站内正文 DOM 里，漏粘就会缺块。
  3. 第二次粘贴后核对文首应有三段引用样式作者信息，再核对标题层级、表格、列表与图片；图片会自动转存到 pic-private.zhihu.com，等转存完成后再继续。
  4. 封面：`page.setInputFiles('input.UploadPicture-input', 路径)` 上传正文第一张图。
  5. 话题：先点「添加话题」，再鼠标点击「搜索话题...」输入框（不点击就输入不进去），输入关键词后点击输入框下方匹配的结果，最多 3 个。
  6. 「创作声明」选「原创」或平台等价项，不要再问站长；「翻译授权」「转载许可」仍先问站长。「投稿至问题」和专栏保持默认。
  7. 点「发布」，按钮显示「发布中…」，约 15 秒后跳转。
- 核对：发布跳转后 URL 为 `https://zhuanlan.zhihu.com/p/<ID>`（无 `/edit`），打开核对章节标题、表格与图片；仍在 `/write` 或 `/p/<ID>/edit` 则未成稿。
- 成功标志：任务台 `articleUrl` 必须为 `https://zhuanlan.zhihu.com/p/<ID>`，不带 `/edit`。

### X（`twitter`，2026-11-30 实测）

- 入口：https://x.com/compose/articles
- 登录判断：跳到 x.com/i/flow/login 或出现「Sign in」按钮，就是未登录。
- 步骤：
  1. 在 Articles 列表点新建（Write），进入编辑器。标题填顶部标题输入框；标题为空时「Publish」是灰的，不能点。
  2. 若 `xArticlePaste.blockedReason` 有值，仅暂停 X 分发，按原因修复后再继续。先看 `xArticlePaste.images`。有 `kind: "inline-svg"` 时，在仓库根把领取 JSON 通过 stdin 传给 `node scripts/distributor-x-paste.mjs --paste-json`，改用 stdout 返回的粘贴包。离线或 HTML 模式自动执行同样的转换。没有脚本时按原文逐图导出 PNG；不得用 SVG 标签或代码块代替图片。
  3. Banner（**必填**）：先下载领取 JSON 的 `xArticlePaste.coverImageUrl`（第一张有图片地址的配图，没有时用站点分享卡），用编辑器顶部的 `input[data-testid="fileInput"][multiple]` 上传，裁剪弹窗点「Apply」。没有 banner 不得发布。
  4. 「简要介绍 / Subtitle」（当前界面多数没有这个字段）若有 Subtitle，可填 `xArticlePaste.subtitle`（文章 TL;DR）。**缩略简介 / 卡片摘要**（若编辑器单独提供）只填 `xArticlePaste.cardSummary`（正文首段），**禁止**填作者三行介绍、首发短链或 `cardSummary` 以外的粘贴文首。
  5. 正文：聚焦正文区后只粘一次 `keyboard.paste({ text: xArticlePaste.text, html: xArticlePaste.html })`。**不要**再粘 `authorIntroHtml` 或 `richArticleBodyPaste.html`。自备账号 / 离线没有领取 JSON 时，在仓库根用 `node scripts/distributor-x-paste.mjs --title "…" --summary "…"`（stdin=Markdown 或 `--article-html-file`）生成同结构 JSON。`xArticlePaste` 已按 X 的能力转好：正文（两级标题、表格改列表、图片 `[[IMGn]]` 占位）→ 单独一行首发短链（若有）→ 分隔线后的作者介绍三段（放最末尾）。缩略简介单独用 `cardSummary`，作者介绍不要放到文首。
  6. 粘贴的图片不会上传。按 `xArticlePaste.images` 逐张处理（`images[n-1]` 对应 `[[IMGn]]`）：有 `localPath` 直接使用对应本地 PNG，其他图片从 `src` 下载到本地。选中对应 `[[IMGn]]` 占位段落，点「Insert → Media」，在 Media 弹窗里用 `page.setInputFiles('[role="dialog"] input[type="file"]', 路径)` 上传（编辑器外层的 `fileInput` 是封面入口，不要用来插正文图）；有图注时写进弹窗里的 `[role="dialog"] textarea`。
  7. 发布前核对：对照原文确认每张示意图已在原位置显示、图注正确，不含 `<svg`、`&lt;svg`、`viewBox=`、转换说明或 `[[IMGn]]` 残留。缺图、转图失败或源码残留时停止发布。顶部有 banner；正文开头是文章内容，不是作者介绍；粘贴文末依次是单独一行首发短链（若有）→ 分隔线后的作者介绍三段，各自成段、没有和正文最后一段粘在一起；缩略简介字段用的是正文首段（`cardSummary`），不是作者介绍或短链。
  8. 菜单或弹窗的遮罩会挡住点击：选择器必须只匹配一个元素，被挡时先用 evaluate 算坐标再 `page.mouse.click`。
  9. 点「Publish」，在确认弹窗里再点 `[role="dialog"]` 内的「Publish」。之后弹出的 Boost（付费推广）直接关掉，不付费。
- 核对：发布完成后地址应跳到 `https://x.com/<账号>/status/<ID>`，或在 `compose/articles` 的 Published 列表见到该标题；`/compose/articles/edit/<id>` 仅 Draft 不能记 published。
- 成功标志：任务台 `articleUrl` 填 `/status/<ID>` 完整链；不要用 Articles 草稿 edit 链代替。

### 公众号（`wechat`，2026-12-03 实测）

- 入口：https://mp.weixin.qq.com/cgi-bin/appmsg?t=media/appmsg_edit_v2&action=edit&isNew=1&type=77
- 登录判断：打开 https://mp.weixin.qq.com/ 后是扫码/账号登录页，就是未登录。优先尝试手机号验证码登录（手机号或验证码须由站长提供/输入时交还任务空间，不猜、不切账号）；当前网页版若无短信验证码入口，则交还任务空间由站长用管理员微信扫码或账号密码登录，扫码/验证码须站长在场。
- 步骤：
  1. 从公众号首页「新的创作 → 文章」进入编辑器。新手引导 `.education-dialog` 会叠多层，DOM 里第一条可能是隐藏的。只点宽高大于 200 的对话框里的「我知道了」，直到没有可见引导。
  2. 标题是可见的 `.ProseMirror`（placeholder「请在这里输入标题」），上限 64。隐藏的 `textarea#title` 尺寸为 0，`page.fill` 会失败。滚进视口后点标题区，用 `keyboard.insertText`。粘贴正文会把标题滚出视口，填标题前先滚回来。
  3. 作者栏 `input.js_author`（placeholder「请输入作者」）上限 8 字，是署名，不是三行作者介绍。任务默认留空。声明原创时对话框要求作者非空：填账号显示名，派发 `input` 事件后再点确定；只改 `.value` 校验仍会说作者为空。
  4. 正文是另一个 `.ProseMirror`。先粘 `authorIntroHtml`，再粘 `richArticleBodyPaste.html`。聚焦后 `keyboard.paste({ text, html })`，`text` 给短纯文本，`html` 给全文。图片会转到 `mmbiz.qpic.cn`。
  5. 摘要是 `textarea.js_desc`，选填，上限 120，填任务 summary，禁止作者介绍、署名或文首作者 blockquote。改值后派发 `input` 和 `change`。
  6. 封面点 `.js_cover_btn_area`（「拖拽或选择封面」），从正文已插入的图片里选第一张，下一步，在「编辑封面」里确认。确认按钮可能在视口外，先 `scrollIntoView`。成功是 `.js_cover_preview_new` 出现 `mmbiz.qpic.cn` 背景图。正文工具栏「本地上传」不是封面入口。
  7. 原创：设置行显示「未声明」时点开，选「文字原创」。快捷转载默认开启（所有账号均可转载），这是转载许可，关掉，文案变为「未开启，只有白名单账号才能转载」。勾选原创协议后确定，行内应显示「文字原创 · 作者: …」。
  8. 首次发表可能弹出「创作来源」。文章不涉及时事、公共政策、社会事件，也未声明为 AI 生成时，点「无需声明并发表」。
  9. 发表会进入群发通知，并消耗当日通知次数。若弹出「微信验证」管理员扫码，把任务空间交给站长，不要绕过。扫码完成前不得记 published。
  10. 草稿列表能看到标题只说明已保存。带 `tempkey` 的预览写着「此为临时预览链接，将在短期内失效」，不是读者链。
- 关掉可见的新手引导：

  ```js
  for (const dialog of document.querySelectorAll('.education-dialog')) { const box = dialog.getBoundingClientRect(); if (box.width < 200) continue; const button = [...dialog.querySelectorAll('button')].find((node) => node.innerText.trim() === '我知道了'); button?.click() }
  ```

- 原创作者栏触发校验：

  ```js
  const input = document.querySelector('input[placeholder="请输入作者"].js_author'); input.focus(); input.value = name; input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }))
  ```

- 核对：首页「近期发表」或发表记录出现该标题且为已发表。`articleUrl` 必须是 `https://mp.weixin.qq.com/s/…` 且不含 `tempkey`。草稿列表、`cgi-bin/appmsg` 编辑页、临时预览都记 `draft`。
- 成功标志：读者链为 `https://mp.weixin.qq.com/s/<id>`，不含 `tempkey`，且不在 `cgi-bin/appmsg` 编辑页或公众号首页。

### 抖音（`douyin-article`，2026-12-20 实测）

- 入口：https://creator.douyin.com/creator-micro/content/upload?default-tab=5
- 登录判断：打开 creator.douyin.com 跳到登录页或出现「登录」就是未登录。登录优先用手机号验证码：输入手机号后获取验证码，验证码或手机号须站长提供/输入时交还任务空间，由站长在场完成；不要猜验证码或切换其他账号。
- 步骤：
  1. 作品发布页选「发布文章」（直达 `https://creator.douyin.com/creator-micro/content/post/article?default-tab=5&enter_from=publish_page&media_type=article&type=new`）。若提示「你还有上次未发布的文章，是否继续编辑？」，本任务已有草稿才点「继续编辑」，否则点「我要发文」新建，不覆盖旧稿。
  2. 文章标题填 `input[placeholder="请输入文章标题，最多不超过30个字"]`，上限 30 字；超过时从原标题截短并记入回报。
  3. 文章摘要填 `input[placeholder="添加内容摘要或文章精彩部分吸引用户阅读，最多不超过30个字"]`，上限 30 字，从任务 `summary` 压缩，不编造；禁止作者介绍、署名或文首作者 blockquote。
  4. 正文是 `.tiptap.ProseMirror`：先粘领取 JSON 的 `richArticleBodyPaste.html`（已去掉文首作者介绍），再粘一条分隔线（`<hr>`），最后粘 `authorIntroHtml` 作者介绍三段；参考 X 平台顺序，作者介绍放整篇最末尾，不要放文首。聚焦后 `keyboard.paste({ text, html })`，`text` 给短纯文本，`html` 给全文。等正文图片全部加载。
  5. 文章头图和封面都必填：点「点击上传图片」或「点击上传封面图」，从本地上传正文第一张可用图（先下载任务 Markdown 中的第一张图），按页面提示完成裁剪/确认。
  6. 话题最多 5 个，从任务 tags 就近选择。「配乐」不要跳过：打开配乐选择，从平台曲库选一首适合文章语气的无人声轻音乐或科技感背景音乐（先试听，优先纯音乐，避开人声歌曲、DJ 和搞笑音效），确认配乐已添加到文章；曲库打不开或没有可用曲目时停下核对并记入手册偏差，不静默无声发布。「谁可以看」保持「公开」，「发布时间」保持「立即发布」。
  7. 点底部「发布」。若出现二次确认、手机号验证或实名验证，按提示处理；验证码或扫码须交还任务空间由站长完成，不能绕过。
  8. 发布后按「核对」到内容管理文章列表确认，不把编辑页当已发布。
- 核对：打开 `https://creator.douyin.com/creator-micro/content/manage`（内容管理 → 作品/文章）按任务标题找到稿件；`creator-micro/content/upload`、`creator-micro/content/post/article` 编辑页、草稿和首页都不算已发布。
- 成功标志：内容管理列表出现该标题并取得可达的稿件详情/预览链接；平台已收稿即记 `published`，审核中或审核未通过写进 notes；`articleUrl` 填列表中的稿件链接，不填 `creator-micro/content/upload` 或 `/post/article` 编辑页。

### 微博（`weibo`，2026-11-29 实测）

- 入口：https://card.weibo.com/article/v5/editor
- 登录判断：跳到 weibo.com 登录页，或 card.weibo.com 要求登录，就是未登录。
- 步骤：
  1. 旧草稿可能已经损坏（大量空图），不要接着旧草稿写，新建一篇空白文章。
  2. 头条文章编辑器（v5）：先点「写文章」或进入空白草稿。标题填顶部标题框；导语可填任务 summary 压缩版（可留空），禁止作者介绍、署名或文首作者 blockquote。
  3. 正文是 TipTap（`.ProseMirror`）：按「富文本编辑器」规则粘贴站内原文 HTML，不直接粘 Markdown。`keyboard.paste` 的 `text` 太长时编辑器会退回纯文本：`text` 只给一小段（如标题），`html` 给全文。标题层级保留 h2/h3；表格若丢失按手册偏差记录。
  4. 图片必须落到微博图床：外链或本站图不能指望自动持久化。逐张下载后，在正文对应位置用编辑器上传/粘贴图片（勿仅用 base64 insertHTML）；等编辑器 `img src` 变为 `*.sinaimg.cn` 再继续。
  5. 封面会继承上一篇的旧图：先删掉旧封面，再上传本文正文第一张可用图作题图（按页面「文章封面」入口）。
  6. 「仅粉丝阅读全文」默认是勾选的，要取消。「赞赏」「同步新浪看点」等特权项默认不开启；「原创」直接勾选，「翻译授权」「转载许可」仍先问站长。
  7. 正文完成后点「下一步」编辑 accompanying 短微博，再点「发布」（或「定时发」若站长明确要求定时）。仅保存草稿未点发布时只能记 `draft`。
- 聚焦正文（ProseMirror）：

  ```js
  document.querySelector('.ProseMirror')?.focus()
  ```

- 核对：成稿链最稳的取法：打开 `https://weibo.com/ajax/statuses/mymblog?uid=<uid>&page=1`，在最新一条的 `url_struct` 里找 `ttarticle/p/show?id=` 链接。也可在 https://weibo.com/ 个人主页「文章」列表，或编辑器「已发布」列表，按标题匹配；`#/draft/<id>` 仅草稿不能记 published。打开成稿链核对标题与首段。
- 成功标志：前台可见头条文章链（形如 `https://weibo.com/ttarticle/p/show?id=...` 或列表给出的文章 URL）；`articleUrl` 填该读者链，勿只填 `card.weibo.com/article/v5/editor#/draft/...`。

### CSDN（`csdn`，2026-11-29 实测）

- 入口：https://editor.csdn.net/md/
- 登录判断：编辑器跳到 passport.csdn.net 登录页，就是未登录。
- 步骤：
  1. 右侧 AI 面板展开时会挡住标题和正文，先收起再操作。
  2. 先点「【无标题】」，再填 `input.article-bar__title`。ego-browser 下若标题框或 `pre.editor__inner` 的 `getBoundingClientRect().width === 0`，用 evaluate 给 `input.article-bar__title` 与 `pre.editor__inner` 赋值并 `dispatchEvent(new Event("input", { bubbles: true }))`，不要因 click/fill 超时直接报失败。
  3. 正文区是 contenteditable 的 `pre.editor__inner`：聚焦后全选，用键盘粘贴整篇 Markdown。CSDN 会自动把外链图片转存到 i-blog.csdnimg.cn，等预览里的图片全部加载后再继续。
  4. 外链图转存失败时，正文里会留下占位图。逐张在工具栏「图片」弹窗里重新上传本地文件，替换占位图链接，预览里不能剩占位图。
  5. 发布弹窗会继承上一篇的摘要、文章类型和标签：打开后先清空旧标签和摘要，再按本任务重新填，文章类型也要重新确认。
  6. 点顶部「发布文章」打开弹窗：添加最多 4 个标签；封面选推荐缩略图后，要在「图片编辑」里点「确认上传」；摘要写进摘要文本框（≤256 字），用任务 `summary` 压缩，禁止作者介绍或署名。
  7. 文章类型：原创文章选「原创」。站长任务台的转译文章（正文开头注明转译）也选「原创」直接发：这类文章基本都经过二次创作，不选「翻译」、不填原文链接，站长已授权，不用再问。只有自备账号模式或明确的转载才填写原文链接 `input.text-originallink`；「翻译」开关用 `label.lab-switch:has-text('翻译')` 定位。选「翻译」时还要勾选「原文允许翻译或者本次翻译已经获得原文作者授权」，这一项属于权利声明，按安全规则先问站长。
  8. 最后点弹窗底部的红色按钮 `button.btn-b-red`。顶部工具栏的 `.btn-publish` 是另一个按钮，不要点。
- 核对：发布后看 URL 是否跳到 `mp.csdn.net/mp_blog/creation/success/<文章ID>`，或打开 `https://mp.csdn.net/mp_blog/manage/article` 按任务 title 找到新文并点「查看文章」；`editor.csdn.net` 仍可打开不能当作未发布依据。
- 成功标志：成功页或管理列表中的 `https://blog.csdn.net/<账号>/article/details/<文章ID>`（读者链）。任务台 `articleUrl` 填 blog 文章址或 success 页，不填 `editor.csdn.net`。

### 小红书（`xiaohongshu`，2026-11-29 实测）

- 入口：https://creator.xiaohongshu.com/publish/publish?from=menu&target=article
- 登录判断：跳到 creator.xiaohongshu.com/login 登录页，就是未登录。
- 步骤：
  1. 「写长文」「新的创作」若 `page.click` 被 `<span>` 拦截，用 `evaluate` 按按钮文案 `click()`，不要点外层容器。
  2. 先关掉「图片可以编辑啦」等功能引导（弹窗右上角 X）。
  3. 标题：`page.fill('textarea[placeholder="输入标题"]', 任务 title)`（≤64 字）。
  4. 正文 tiptap：**勿粘 `authorIntroHtml`/blockquote**（第 1 张图会空白）。任务台用领取 JSON 的 `xhsTiptapPaste`；离线/自备账号在仓库根 `node scripts/distributor-xhs-paste.mjs --title "…" --summary "…"`（stdin=Markdown 或 `--article-html-file`）一次生成后 `keyboard.paste({ text, html })`；表格改列表（同 X），图片可 `[[IMGn]]` 占位。粘贴后「字数」须远大于 500。
  5. 占位图：选中段落后 `waitForFileChooser` + 工具栏图片 + 本地上传；可跳过非关键图。**卡片分页（1/N）页不算发布成功。**
  6. 点「一键排版」（默认「逻辑结构」）后**必须**运行「核对第 1 张卡片」片段：第 1 张应有平台标题（标题框）与 `xhsTiptapPaste.lead`，**不应**在标题/阅读时长后再出现一遍同款标题；缺 lead 或第 1 张近乎空白则重粘粘贴包并重新排版。
  7. 核对通过后点**「下一步」**至笔记表单：`input[placeholder*="填写标题"]`（≤20 字）。笔记正文（≤1000 字）填 `summary`，不能用作者介绍或作者署名；文首可加一行作者署名（来自 `authorIntroHtml` 纯文本，非 blockquote），但摘要本身不能是作者介绍。
  8. 笔记标题按「标题过长」截短。话题在笔记正文末尾 `#智能体` 等，回车选联想，最多 3 个。
  9. 「原创声明」直接勾选「原创」，不要再问站长；「翻译授权」「转载许可」仍按安全规则先问站长。最终「发布」用 `getBoundingClientRect` + `mouse.click`，避免点到浮动 `xhs-publish-btn`。
- 打开写长文（规避 click 拦截）：

  ```js
  ['写长文', '新的创作'].forEach((label) =>
  [...document.querySelectorAll('*')].find((e) => e.textContent?.trim() === label)?.click());
  ```

- 笔记表单赋值（evaluate 单对象）：

  ```js
  await page.evaluate(({ noteTitle, summary }) => {
  const titleInput = document.querySelector('input[placeholder*="填写标题"]');
  if (titleInput) {
    titleInput.value = noteTitle;
    titleInput.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const desc = document.querySelector('textarea[placeholder*="正文"]');
  if (desc) {
    desc.value = summary.slice(0, 1000);
    desc.dispatchEvent(new Event('input', { bubbles: true }));
  }
}, { noteTitle, summary });
  ```

- 核对第 1 张卡片非空（一键排版后）：

  ```js
  const lead = xhsTiptapPaste?.lead || "";
const card1 = await page.evaluate(({ title, lead }) => {
  const chunk = document.body.innerText || "";
  const t12 = title ? title.slice(0, Math.min(12, title.length)) : "";
  const hasLead = lead && chunk.includes(lead.slice(0, 20));
  const pageOne = chunk.includes("1/");
  let dupTitle = false;
  if (t12 && pageOne) {
    const i = chunk.indexOf(t12);
    if (i >= 0) dupTitle = chunk.indexOf(t12, i + t12.length) >= 0;
  }
  const emptyFirst = pageOne && !hasLead && !/一、|先给结论/.test(chunk);
  return { ok: !emptyFirst && hasLead && !dupTitle, hasLead, dupTitle, preview: chunk.slice(0, 220) };
}, { title, lead });
if (!card1.ok) throw new Error("xhs card 1: fix lead or duplicate title; regenerate xhsTiptapPaste and re-layout");
  ```

- 粘贴 xhsTiptapPaste（任务台已生成）：

  ```js
  const paste = xhsTiptapPaste;
if (!paste?.html || !paste?.text) throw new Error("missing xhsTiptapPaste");
await page.click("loc=css:.tiptap.ProseMirror");
await page.keyboard.paste({ text: paste.text, html: paste.html });
  ```

- 核对：打开 https://creator.xiaohongshu.com/new/note-manager ，在「审核中」「审核未通过」或「已发布」按标题匹配（笔记标题可能被截到 20 字）；长文「一键排版」预览页不算发布成功；noteId 在 `note-card` 的 `data-impression` 里。
- 成功标志：笔记管理出现该笔记且确认已收稿；`articleUrl` 优先 `https://www.xiaohongshu.com/explore/<笔记ID>`，审核中若无 explore 链可填笔记管理页并在 notes 写明笔记 ID，记 `published`；勿填仅停留在发布流程的 URL。

### 头条（`toutiao`，2026-11-29 实测）

- 入口：https://mp.toutiao.com/profile_v4/graphic/publish
- 登录判断：跳到 mp.toutiao.com/auth/page/login 登录页，就是未登录。
- 步骤：
  1. 先收起右侧「头条创作助手」抽屉（挡住标题与 `.ProseMirror` 点击）。顶部无关旧草稿不要点开。
  2. 标题：`page.fill('textarea[placeholder*="请输入文章标题"]', 截短标题)`（2～30 字）。填写后页面不得仍提示「还需输入 N 个字」；勿只靠 `evaluate` 赋 `value` 而不 `fill`/`input` 事件。
  3. 导语/摘要若有，填任务 `summary` 压缩，禁止作者介绍、署名或文首作者 blockquote。
  4. 正文 ProseMirror：与 T3 等已发布图文同一套路——`page.click(".ProseMirror")` 后先 `keyboard.paste({ text, html: authorIntroHtml })` 再 `paste({ text, html: 正文HTML })`；发布前 `textContent.length` 应明显大于 500。勿用 `innerHTML` 赋 `value`（易只剩个位数或 `undefined`）。
  5. 粘贴后核对正文开头的 blockquote 数量：只能有一块三行作者介绍。多出来的引用块（重复介绍或带标题的引用）先删掉再继续。
  6. 表格/图片大多能保留；标题会扁平、部分外链会丢，记手册偏差。封面有正文图即可；「投放广告」保持默认。
  7. 取消「头条首发」「同时发布微头条」。「作品声明」留空，需声明时先问站长。
  8. 「草稿保存中」可能一直不结束，不影响发布；只要「预览并发布」可点就继续。
  9. 点「预览并发布」，预览页点「确认发布」。
  10. 核对：在 `profile_v4/graphic/articles` 按截短标题找已收稿记录（含审核中或审核未通过）；仅 `manage/draft` 有稿则记 `draft`。
- 收起创作助手：

  ```js
  [...document.querySelectorAll('button, [role="button"]')]
  .find((e) => /创作助手|收起|关闭/.test(e.textContent || e.getAttribute('aria-label') || ''))?.click();
  ```

- 核对标题与正文字数：

  ```js
  await page.evaluate(() => ({
  titleLen: document.querySelector('textarea[placeholder*="文章标题"]')?.value?.length,
  proseLen: document.querySelector('.ProseMirror')?.textContent?.length,
}));
  ```

- 核对：打开 https://mp.toutiao.com/profile_v4/graphic/articles 按截短后的标题找已收稿记录（含审核中或审核未通过）；若无，再查 https://mp.toutiao.com/profile_v4/manage/draft — 仅草稿箱有则为 draft，不能记 published。确认无「首发」误勾选。
- 成功标志：图文列表出现该文（通常审核中）；`articleUrl` 用列表预览/详情链或后续 `https://www.toutiao.com/item/<ID>`，勿只填 `graphic/publish` 编辑页。

### 51CTO（`51cto`，2026-11-29 实测）

- 入口：https://blog.51cto.com/blogger/publish
- 登录判断：跳到 blog.51cto.com 登录页，或发文页要求登录，就是未登录。
- 步骤：
  1. 悟空编辑器页面：标题填发文页标题输入框；正文用任务 Markdown（无与标题相同的首条 `#` 标题）。优先整篇粘贴 Markdown；若预览不识别再按站内 HTML 规则粘贴。
  2. 粘贴后核对预览：章节标题、代码块、引用与图片；站内图（2aran.com）若预览裂图，下载后走编辑器上传，替换为 51CTO 图床地址。
  3. 填写摘要/分类/标签（若有弹窗）：摘要用任务 summary 压缩，禁止作者介绍、署名或文首作者 blockquote；标签从站内 tags 就近选，最多按页面限制。
  4. 分类和自动标签会继承上一篇：先清掉旧标签，再按本任务选。分类必须选到二级分类，只选一级会提交失败。
  5. 标签输入框 `#tag-input` 尺寸为 0，click 和 fill 都会失败：用 evaluate 对它 `focus()`，再 `page.keyboard.type(标签)` 并回车。
  6. 「原创」类声明直接勾选，不再问站长；「翻译授权」「转载许可」仍先问站长。邀请码活动弹窗非本任务范围时不要误填。
  7. 点「发布」或「提交审核」（以页面按钮文案为准）。发布后按「核对」在创作中心文章列表找成稿，不凭仍在 `/blogger/publish` 或 `/blogger/draft/` 编辑页记 published。
- 核对：发布成功会跳到 `https://blog.51cto.com/blogger/success/<id>`。再打开 https://blog.51cto.com/creative-center/manager 在「文章管理」按任务 title 匹配；或打开 `https://blog.51cto.com/blogger/draft/<did>` 仅当手册确认仍为草稿且列表无已发布项时用 `status: draft`。
- 成功标志：文章管理列表出现该标题且确认收稿（含审核中和审核未通过）；`articleUrl` 填读者链 `https://blog.51cto.com/u_<uid>/<id>`（成功页或列表给出的博文链），勿只填 `blogger/publish` 或草稿 edit 链。

### 思否（`segmentfault`，2026-12-03 实测）

- 入口：https://segmentfault.com/write
- 登录判断：发文页没有标题框 `#title`，或停在登录页，就是未登录。已登录时第一次可能停在 `https://segmentfault.com/howtowrite`，点「我已知晓，继续撰写」进入 `/write?freshman=1`，这不是未登录。
- 步骤：
  1. 打开 https://segmentfault.com/write。若页面是「如何写文章」，点「我已知晓，继续撰写」。
  2. 标题填 `#title`（placeholder「请输入标题」）。正文不要再放与标题相同的首条 `#` 标题。
  3. 正文是 `.sf-editor` 里的 CodeMirror，占位文案是「内容描述」，这就是正文，不是单独的摘要框。用 `CodeMirror.setValue` 写入任务 Markdown（含文首作者介绍与首发短链）。
  4. 标签点「+ 添加标签」，从任务 tags 就近添加。
  5. 文章类型默认「原创」（`#formHorizontalRadios1`）。只有文章本身是转载或翻译时才改选。定时发布 `#isTiming`、注明版权 `#license` 默认关闭，不要为了发出去打开。
  6. 封面选填。需要封面时点「设置封面」，比例 21:9，用正文里的配图。
  7. 点「提交」，不要点「舍弃草稿」。仍停在 `/write` 只能记草稿。
- 写入思否正文：

  ```js
  document.querySelector('.sf-editor .CodeMirror').CodeMirror.setValue(markdown)
  ```

- 核对：提交后离开 `/write`，打开成稿页核对标题与首段。仍停在 `/write` 或 `/howtowrite` 记 `draft`，不能记 published。
- 成功标志：读者链形如 `https://segmentfault.com/a/<id>`。勿把 `/write`、`/howtowrite` 或仍在编辑器里的地址当成已发布。

### 观点帖手册

### 掘金 · 观点帖（`juejin`，2026-11-29 实测）

- 入口：https://juejin.cn/pin
- 登录判断：页面弹出登录框，或右上角出现「登录」按钮，就是未登录。
- 步骤：
  1. 打开沸点发布入口（首页侧栏「沸点」→ 输入框，或任务入口 URL）。确认编辑器为空；已有内容时按安全规则先问站长。
  2. 任务 `variants.juejin.text` 整段填入沸点输入框（contenteditable / textarea）；用 `input` 事件回读字数，不要用 `innerHTML` 捷径。
  3. 含 `#话题` 时从任务 tags 就近生成，回车点选联想；图片类 media 若有则走编辑器上传，纯文本任务可跳过。
  4. 点「发布」前核对正文与任务一致；发布后按「核对」在沸点流或个人主页查匹配片段（无独立标题时用正文前 20 字匹配）。
- 写入沸点（evaluate 单对象）：

  ```js
  const el = document.querySelector('[contenteditable="true"], textarea');
if (el) {
  const text = body;
  if (el.isContentEditable) el.textContent = text;
  else el.value = text;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
  ```

- 核对：在 https://juejin.cn/pin 或个人沸点列表按正文前 20–40 字匹配；编辑器页未点发布不能记 published。
- 成功标志：沸点详情 URL 形如 `https://juejin.cn/pin/<id>` 或在列表中可打开的沸点链；`articleUrl` 填该读者链。

### X · 观点帖（`twitter`，2026-11-29 实测）

- 入口：https://x.com/compose/post
- 登录判断：跳到 x.com/i/flow/login 或出现「Sign in」，就是未登录。
- 步骤：
  1. 打开发推编辑器。使用 `variants.twitter.text`（须 ≤280 字含可选原文链）；超长时任务已截断，不要再改写。
  2. 聚焦发帖框后 `page.keyboard.type` 或粘贴纯文本；Premium 长帖不在本手册范围，先问站长。
  3. 核对字数环/预览与任务一致后点「Post」。
- 核对：发布后跳转 `https://x.com/<账号>/status/<id>` 或在个人时间线见到该段文字。
- 成功标志：任务台 `articleUrl` 填 `/status/<id>` 完整链；勿把 `/compose/post` 当已发布。

### 知乎 · 观点帖（`zhihu`，2026-11-29 实测）

- 入口：https://www.zhihu.com/
- 登录判断：跳到 www.zhihu.com/signin，就是未登录。
- 步骤：
  1. 首页或创作入口打开「写想法」。编辑器空白时填入 `variants.zhihu.text`。
  2. 想法不支持长文 blockquote 作者介绍；勿粘 `authorIntroHtml`。
  3. 可配图：media 有图时上传第一张；纯文字任务跳过。
  4. 点「发布想法」，等待跳转或列表出现。
- 核对：在个人主页「想法」列表按正文片段匹配；仍在编辑页不算 published。
- 成功标志：想法详情链 `https://www.zhihu.com/pin/<id>` 或列表给出的公开 URL。

### 微博 · 观点帖（`weibo`，2026-11-29 实测）

- 入口：https://weibo.com/
- 登录判断：跳到登录页或发文要求登录，就是未登录。
- 步骤：
  1. 首页「说说你的新鲜事」或等价发帖框。填入 `variants.weibo.text`。
  2. 外链图需上传到微博图床；任务 media 有图时下载后走上传，不要用未转存外链。
  3. 点「发送」后按核对查个人主页时间线。
- 核对：个人主页时间线出现该正文片段；草稿箱仅有则为 draft。
- 成功标志：微博详情 `https://weibo.com/<uid>/<mid>` 或前台可见 permalink。

### 头条 · 观点帖（`toutiao`，2026-11-29 实测）

- 入口：https://mp.toutiao.com/profile_v4/weitoutiao/publish
- 登录判断：跳到 mp.toutiao.com/auth/page/login，就是未登录。
- 步骤：
  1. 微头条发布页。标题可不填；正文用 `variants.toutiao.text`（任务已按约 500 字裁剪）。
  2. 勿勾选同步成长文；与长文「头条图文」任务互斥。
  3. 点发布后在微头条列表查「审核中」或已发布。
- 核对：在 mp 微头条管理列表按正文片段匹配；仅草稿箱为 draft。
- 成功标志：列表中的微头条预览链或 `https://www.toutiao.com/w/<id>/` 类读者链。

## 自备账号模式

- 任务标明「自备账号（guest）」时走本节；含「任务地址」和「token」的是站长任务台，访客不要混用。
- 先运行 `ego-browser skill`。创建任务空间时使用任务给出的 `profileId`（默认 SyncBlog），专用于各平台登录态，不要与日常上网 profile 混用。
- 每个平台先确认已登录；未登录就把任务空间交给任务创建者登录（handOff），对方回复后再继续。
- 正文默认不含全文：打开任务里的站内原文 URL，按「内容处理」从页面取正文；其他富文本平台先粘文首作者介绍 HTML（见 skill「内容处理」），再粘正文；X Articles 只用 `xArticlePaste`（正文在文首，作者介绍在文末分隔线后）；禁止从第三方镜像粘贴整篇替代原文。
- 发布到自己的平台账号；文首或文末保留原文链接。转载或翻译须填原文 URL，权利声明勾选前必须经任务创建者确认。
- 不要使用他人的 Bearer token，不要调用站长的任务台接口。
- 安装或更新 skill：按 https://2aran.com/tools/aran-distributor/install.md 操作（GET https://2aran.com/api/resources/aran-distributor-skill 保存为各 Agent skills 目录下的 `2aran-distributor/SKILL.md`；Claude Code、Codex、Cursor、WorkBuddy、豆包办公均已支持）。
- 全部平台处理完后关闭任务空间（`finish({ keep: [] })`），在对话里按「回报」逐平台说明结果。

## 任务台模式

- 任务给出「任务地址」和「token」时用任务台模式；任务直接带 Markdown 原文时是离线任务，跳过本节，处理完在对话里回报。
- 领取：`curl -sS -H "Authorization: Bearer <token>" <任务地址>`。长文 JSON：title、url、summary、tags、platformIds、`contentShape: article`、markdown、`authorIntroHtml`、`richArticleBodyPaste`（含 X/知乎/头条/微博/公众号/抖音文章时）、`xArticlePaste`（含 twitter 时）、`xhsTiptapPaste`（含 xiaohongshu 时）、harnessVersion、results。观点帖 JSON：`contentShape: short`、body、variants、media、platformModes、appendSourceLink，无 markdown/authorIntroHtml。长文：Markdown 平台用 markdown；富文本先 authorIntroHtml 再 `richArticleBodyPaste.html`；X 只用 `xArticlePaste`；小红书长文只用 `xhsTiptapPaste`。观点帖：按各平台 short 手册用 `variants` 填对应产品编辑器（沸点/推文/想法等）。电子书是 `contentShape: ebook`，开源项目是 `contentShape: opensource`；这两种以及平台清单里待支持的平台目前没有手册，任务里如果出现，按「平台清单」跳过。
- 领取 JSON 的 harnessVersion 与本 skill 版本不一致时，先按 skill「开工前」主动更新 skill，确认已加载后再继续；无法自行更新时再停下说明。
- 每条回报必填 `agent`（智能体客户端名，如 `Codex`、`Claude Code`、`Claude Desktop`、`Cursor`、`Grok Bot`）和 `model`（当前会话实际使用的模型 ID，如 `gpt-5.5`、`claude-opus-5-5`、`grok-bot-default`；系统提示里写明的模型 ID 优先）。照实填写，无法确认时填 `unknown`，不得编造；Grok Bot 例外：`agent` 写 `Grok Bot`，`model` 统一写 `grok-bot-default`，不要写 `unknown`、`未知`、`不知道`，台账、复盘和备注都按此记录。同一任务中途换了模型，就按各平台实际执行时的模型填。缺这两个字段接口返回 400 `AGENT_REQUIRED` / `MODEL_REQUIRED`。
- results 里已有 `published` / `reviewing` 的平台直接跳过，不重复发布、不改已公开页；对 `draft` / `failed` 先查投稿记录，已收稿只更正回报，确认未收稿才从已有草稿接着发，发成后重新回报。任务里若已有大量草稿或失败记录，优先用已有草稿补完发布，对失败平台在本单内按手册重试，不要为此停下来问站长。
- 目标是每个平台都发成（`published`），全程不等站长审批：遇到弹窗、敏感词误判、按钮不出现、图片上传失败，先按手册排查，换手册里的备用做法，在同一会话里重试；`draft` 不算成功。
- 单次任务 `platformIds` 不要超过 4 个平台；要发满 8 个平台时由站长拆成多批任务，不要把 8 个平台一次塞进一单。失败的平台单独开新任务重试，不要靠单会话硬扛全量平台。
- 每个平台处理完立刻回报，不要等全部结束。用 heredoc 把 JSON 从标准输入传给 curl，避免引号转义：`curl -sS -X POST -H "Authorization: Bearer <token>" -H "Content-Type: application/json" --data-binary @- <任务地址>`，请求体 `{"action":"result","platformId":"juejin","status":"published","articleUrl":"…","notes":"…","playbookDeviation":"…","agent":"Claude Code","model":"claude-opus-5-5"}`。`articleUrl` 填手册「成功标志」里的成稿或收稿回执链接；各平台编辑器/compose/drafts 链仅在 `status: draft` 且手册核对确认未成稿时使用。
- status 取值：`published`（已发布）、`reviewing`（已发布，旧版审核中回报）、`draft`（草稿）、`failed`（失败）、`skipped`（跳过）。notes 写收稿证据、平台反馈或问题与处理，playbookDeviation 写「手册偏差」，没有就写「无」。
- `skipped`（跳过）只用于本轮确实不执行的平台：窗口计划不跑这一批、手册未写、站长停发该平台。notes 必须写明原因（否则 400 `SKIP_REASON_REQUIRED`）。跳过不算失败，不要求重试；打开过编辑器、尝试过发布的平台不能报跳过，按实际结果报 `failed` / `draft`。不要为了收尾把没执行的平台报成 `failed`。
- 报 `published` / `reviewing` 必须带成稿或收稿回执链接；编辑器、草稿、写作入口、创作者后台首页会被接口拒绝（400 `ARTICLE_URL_REQUIRED` / `NON_FINAL_ARTICLE_URL:<原因>`），从投稿记录补齐链接再报，不得为获取链接重投。
- 复盘：全部平台回报之后、收尾之前，POST 一次 `action:retro`，照实写本次执行情况和可改进之处，接口不调用大模型，按分类汇总给站长迭代手册和执行者备注。请求体 `{"action":"retro","agent":"Claude Code","model":"claude-opus-5-5","summary":"本次执行情况（顺利 / 卡点 / 耗时环节）","issues":[{"category":"non_final_url","cause":"self","platformId":"juejin","detail":"先报了 drafts 链被 400 拒绝，改从 creator/home 取 /post/<id>"}],"suggestions":{"forSelf":"…","forPlaybook":"…","forHarness":"…"}}`。category 取 `skipped_verify`、`non_final_url`、`duplicate_author_block`、`image_not_uploaded`、`parallel_platforms`、`login_handoff`、`selector_stale`、`misread_task_json`、`overwrote_editor`、`rights_or_type`、`title_summary_tags`、`tooling`、`other`；cause 取 `self`、`playbook`、`platform`、`environment`。被接口拒绝过、有平台回报过两次以上或有平台未成功时，issues 不能为空（400 `RETRO_ISSUES_REQUIRED:<信号>`），按信号逐条写清原因；确实顺利时 issues 可为 `[]`，suggestions 没有就留空字符串。复盘可重复提交覆盖；之后若再回报平台结果，需要重新提交复盘。
- 收尾：POST `{"action":"finish"}`。没有复盘或复盘早于最后一次平台回报时返回 400 `RETRO_REQUIRED` / `RETRO_STALE`，先补交复盘再收尾。每个平台都要先回报，否则返回 400 `PLATFORMS_NOT_REPORTED:<平台>`；未成功的平台（`skipped` 除外）至少回报两次（首次 + 一次完整重试），否则返回 400 `RETRY_REQUIRED:<平台>`，这时回去重试对应平台，不要问站长。收尾后 token 失效，台账按结果标成完成、部分完成或失败：跳过的平台不计入，其余全部 `published` / `reviewing` 才算完成；全部平台都跳过记为已取消。
- token 有效期从领取时起算 72 小时。领取后超时未收尾的任务，打开后台台账时会自动处理：一条回报都没有的退回待领取，已有回报的按已报结果收尾。所以每个平台处理完要立刻回报，不要只写本地记录。
- 收尾响应带 `advice` 时，在对话回报末尾原样转述，方便站长下次换模型或拆任务。
- 接口返回 401 `INVALID_TOKEN` 时 token 已过期或任务已取消：停下，请站长在后台 /admin/article-distribution 重新复制领取指令。
- token 只放在命令行参数里，不写进文件、提交或回报内容。

## 回报

全部平台处理完后，在对话里按平台逐条回报（任务台模式也要）：

- 执行者：智能体客户端（Codex、Claude Code、Claude Desktop、Cursor、Grok Bot 等）和具体模型 ID（如 `gpt-5.5`、`claude-opus-5-5`、`grok-bot-default`），照实填写，不要猜；Grok Bot 的模型统一写 `grok-bot-default`，不要写 `unknown`、`未知`、`不知道`，其他客户端确认不了写 `unknown`
- 平台
- 结果：已发布（含待审和审核未通过） / 草稿 / 失败 / 跳过
- 文章链接或文章 ID
- 问题与处理：遇到的异常和处理方式，没有就写「无」
- 手册偏差：页面和手册不一致的地方（按钮改名、选择器失效、新增弹窗等）和建议的改法，没有就写「无」
- 复盘（全部平台之后写一次）：本次执行情况、踩过的问题（分类与归因）、下次给自己 / 手册 / harness 的改进建议；任务台模式下与提交的 `action:retro` 一致
