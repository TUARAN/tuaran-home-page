# tuaran-home-page Agent Instructions

本文件是仓库内所有 AI 开发代理的通用规则与项目上下文的唯一正本。工具专属入口文件只引用本文件，不重复维护通用内容。

## Codex 开发八荣八耻（强制遵守）

- 以臆猜接口为耻，以查档求证为荣。
- 以模糊排期为耻，以对齐需求为荣。
- 以脑补业务为耻，以依规请示为荣。
- 以新增冗余为耻，以复用存量为荣。
- 以省略校验为耻，以完备测例为荣。
- 以擅改架构为耻，以恪守规范为荣。
- 以不懂装懂为耻，以坦诚存疑为荣。
- 以批量乱改为耻，以分步迭代为荣。

## 模型分工与 Token 节约（强制遵守）

- 允许主代理主动委派边界清晰的只读检索、日志筛选、字段提取、文件定位与批量资料归纳任务，优先使用当前环境已配置、可调用的 DeepSeek Flash。单条命令或一次小范围读取即可完成的任务直接使用工具，不为委派而拆任务。
- 主模型负责需求判断、方案设计、代码实现、复杂问题诊断与最终验收。委派时只提供必要的任务背景、路径、约束和验收标准，不默认复制整个会话；子任务仅返回结论、证据路径及行号、疑点，不倾倒全文。
- 委派前确认模型与工具可用，遵守当前宿主的调度规则。使用 `v4_flash_worker` 前必须读取并遵守 `use-v4-flash-worker` 技能；使用 T3 跨提供商委派时显式指定模型。指定模型不可用时如实说明，不悄悄切换提供商或模型；主代理负责抽查证据和整合结果。
- 搜索先用 `rg --files` 或 `rg -l` 定位文件，再限行读取相关片段。内容搜索限制目录、文件类型、匹配数与行长（例如 `rg -n -m 10 --max-columns 240 --max-columns-preview`），排除依赖、构建产物、生成数据和含 Base64 的大文件。`head` 只能限制行数，不能防止单行巨大 JSON 或 Base64 输出。
- 大文件、日志、JSON 和工具结构化结果优先在工具侧过滤、统计和提取字段，只返回完成当前判断需要的信息。发现输出被截断时先缩小范围，不重复扩大读取。规则与文档已读且未变化时，不反复全文读取。
- 构建和推送使用合理等待时长，避免短间隔反复查询；PR 等待使用宿主提供的事件监控，不轮询。测试通过后，只有新增改动、失败或未解决疑点才追加检查。节省 Token 不得省略必要验证，也不得把原始输出量冒充实际计费量。
- 这些规则是项目级工作约定，不代表 T3 已开启全局自动模型路由，也不改变网站运行时不调用大模型的约束。

## 项目概览

- Next.js 15 App Router 个人站，部署在 Cloudflare Pages（Functions + D1）。
- 使用 JavaScript（无 TypeScript）、Tailwind CSS 3、React 19。

## 通用组件优先复用开源（强制遵守）

- 漏斗、图表、日历、表格等通用界面能力，先检查项目已有依赖与组件，再查 GitHub 和官方文档；优先使用广泛采用、维护活跃、接入简单的成熟开源组件，不默认自行重写。
- 已有依赖能满足需求时优先复用。图表当前已有 Apache ECharts，应先评估它的原生图表；漏斗使用原生漏斗图，不以进度条代替。
- 选型同时核对许可证、框架兼容、移动端与无障碍、维护情况和包体积，不仅按 star 数决策。按需导入、延迟加载并保持后台统一样式；只有现有组件确实不适用时才新增依赖或自研，并说明原因。
- 图形必须忠实表达真实数据：不为了凑形状虚构阶段、补假数或夸大零值；缺数据展示未接入，零样本展示空状态，并保留可读取的数字说明。

## 关键目录

- `app/`：页面、布局、API 路由；`app/(admin)/admin/*` 为站长后台，由 `AdminPageGate` 鉴权。后台书籍式手册只放在 `app/(admin)/admin/books/`，规则见「后台手册」。
- `ios/`：SwiftUI iPhone/iPad 应用。首页读取 `https://2aran.com/api/content`；内容、工具、圈子、我的用 WKWebView 打开对应公开页。签名和 TestFlight 需要本机完整 Xcode 与 Apple Developer 团队。
- `lib/`：运行时封装与数据，按域分子目录，不再往根上加文件。`lib/auth/edgeSession.js` 处理自定义 GitHub OAuth 与签名 Cookie；`lib/db/d1.js` 读取 D1 binding；`lib/research/researchStyleTemplates.js` 是调研风格库；`lib/content/contentPipeline.js` 是文章、调研、资源的统一内容注册表，`contentKey` 与评论的 `articleKey`、燃币的 `resourceKey` 使用同一套约定。
- `research/`：调研知识库（companies / topics / people），Markdown 落盘，构建时由 loader 渲染到 `/articles`。
- `migrations/`：D1 SQL。
- `docs/`：项目文档。总索引见 `docs/README.md`。`docs/context/` 是带日期的历史快照，索引见 `docs/context/README.md`，以各文档落款日期判断时效。`docs/specs/` 是现行规范。

## 规则与资料的优先级

- 通用代理规则与项目上下文：以本文件 `AGENTS.md` 为唯一正本。
- 调研 frontmatter 与目录契约：以 `research/README.md` 为准。
- 调研风格与措辞：以 `lib/research/researchStyleTemplates.js` 中 `status === 'active'` 的版本为唯一正本；写调研前必须先选择并读取当前生效风格，不得凭旧模板复述。
- 架构细节：参考 `docs/context/architecture.md`，但它是带日期的历史快照；与当前代码冲突时，以当前代码和配置为准。
- 工具专属入口只负责兼容加载或专属命令，不得复制通用规则；发现重复时应回收到本文件。
- 后台书籍式手册：以 `docs/specs/admin-books.md` 为准。页面只做阅读入口，不另写一份正文。

## 后台手册（强制遵守）

- 后台用书籍外壳阅读的规则、规范和站点认知页，只放在 `app/(admin)/admin/books/<手册名>/`，URL 为 `/admin/books/<手册名>`。工作台入口是 `/admin/books`。
- 新手册不得在 `app/(admin)/admin/` 其他目录新建。操作台、可写控制台、任务台账不进这个目录。
- 正本仍在 `docs/specs/`、`docs/context/` 或 `lib/`。新手册默认用 `AdminBook`；写作方法论继续用 `ResearchBook`。
- 各手册共用同一套体例：封面书名是一句判断，目录按篇、章、节，章内分段、分点，表和图在章内编号。说明在 `docs/specs/admin-books.md`「手册体例」。阅读页只在目录最前放一行入口。
- 旧地址写入 `ADMIN_LEGACY_REDIRECTS`，不留空壳 `page.jsx`。细则见 `docs/specs/admin-books.md`。

## 调研知识库协作

- 写任何调研前先选风格，例如默认调研、人味调研、周刊解释、投研备忘、资料档案。
- Claude Code 可使用 `/research-company <名称>`、`/research-topic <事项>`；命令定义位于 `.claude/commands/`。
- 不要自动提交调研产出，须由站长确认后再提交。
- 外文转译和舆情入库写文件前先认领路径。同一天的舆情转译共用一张清单，写明原文 URL 和 `research/` 落盘路径；清单里已有的 URL 不再另派。细则见 `docs/runbooks/issue-first-workflow.md`「稿件认领」。
- 网站不调用任何大模型；调研作者统一记为 `TUARAN`，AI 仅作为协助工具标注在 `assistance` 字段。
- 必要的适用范围、风险与合规说明写成白名单引用，渲染在文末。写法以 `research/README.md` 为准。不要用「写在前面」当通用外壳。
- 外文稿件翻译成中文时固定走两步工具，顺序不能反：先用 [JimLiu/baoyu-skills](https://github.com/JimLiu/baoyu-skills) 的 `baoyu-translate` 精翻去英文味（`/translate <文件或链接> --mode refined --to zh-CN`），再用 [op7418/Humanizer-zh](https://github.com/op7418/Humanizer-zh) 润色去 AI 味（`/humanizer-zh`，只改腔调，不改事实与数字），最后按流畅转译风格收尾并运行 `npm run research:style-audit`。中文稿只需去 AI 味时，直接用 Humanizer-zh。每日自动翻译流程（DeepSeek）不在此列。说明页见 `/admin/books/research-methods?method=styles`「翻译与去 AI 味」。

## 避免自我指涉（强制遵守）

- 公开内容默认从读者要理解的问题、可获得的信息和可执行动作出发，不围绕“本站为什么这样写”“作者接下来要讲什么”“系统为什么要设计这套机制”展开。
- 作者正文禁用模板化假对比句“不是 X，而是 Y”。应直接陈述 Y，或拆成可以验证的具体事实；不得把普通事实强行包装成对立、转折或价值拔高。
- 作者正文禁用“谁接住谁”“没人接得住”“有人托住 / 兜住某人”等悬浮比喻来概括人物、组织、代际或制度关系。直接写清责任归属、支持方式、继承机制、资源条件或失败原因；“接住实物”“承接产业转移”等具有明确字面含义的表达不受影响。
- “本文 / 本篇 / 本调研 / 本页 / 下面 / 接下来”等元指涉没有实际范围或导航作用时必须删除，直接进入主题。真实界面导航、章节范围、适用边界和时间顺序可以保留。
- 引用原文、法律或安全声明、风险边界、必要范围说明，以及专门研究语言现象或自我指涉的内容属于例外；不得为了满足字面规则而改坏事实、引文和研究对象。
- 功能设计优先呈现读者可理解的明确动作，例如分享、复制、下载、获取、使用和查询权益。发布、分发、同步、维护等站长工作流必须按权限收口，不向普通读者暴露为公共能力。
- 信息架构应为同一说明保留一个权威入口；重复的站点自述应合并或重定向。创作过程、路线图、维护成本、上下文记忆和内部运营记录默认下沉到页脚、个人实验区、站长入口或 `noindex` 页面。
- 批量治理必须按 Markdown 结构和语义上下文逐项判断，不得对全库执行无差别正则替换。修改后运行 `npm run research:style-audit`，确认目标规则没有待修复项，并复核被保护的引用、安全声明和范围说明。

## 普通文章发布

- 普通文章必须通过 `/admin/articles` 或对应管理 API 写入线上 `article_posts`；图片通过文章上传接口进入公开 R2，发布时同步生成 `content_index` 记录。
- `app/(site)/articles/articlesData.js` 与 `public/data/article-archive/` 只保存历史归档。不得把新文章追加到历史归档，也不得用 D1 migration 代替日常文章创建或发布。
- 只有用户明确要求初始化系统数据、恢复历史内容或编写数据库迁移时，才允许通过 migration 写入文章相关数据。
- 完成普通文章发布前必须核对：后台 `article_posts` 有记录、`content_index` 有对应公开索引、正文图片可访问、公开文章 URL 返回成功。仅提交代码、等待部署或留下待执行迁移不算发布完成。

## 运行时约束

- 三层运行时并存：静态/ISR 页面、Cloudflare Edge API（`runtime = 'edge'`）、浏览器端推理（`/web-llm`，WebGPU）。
- Cloudflare 构建：公开站使用 `npm run pages:build:public`，后台站使用 `npm run pages:build`（`@cloudflare/next-on-pages`）；配置位于 `wrangler.toml` 与 Cloudflare Pages Build settings。
- Edge 路由不能使用 Node-only API；D1 必须通过 `lib/db/d1.js` 获取 binding。

## 历史遗留

- NextAuth 相关文件已废弃，`[...nextauth]` 路由返回 410。
- `lib/db/stompDb.js` 是 better-sqlite3 本地版本，线上不使用。

## Cursor 调试

- 在本仓库用 Cursor 调试时，不要打开浏览器，不要调用浏览器工具、页面截图或页面自动化。
- 用手机远程调用 Cursor 在本机执行任务时，同样不要打开浏览器，不要做这个操作。远程会话没有人看着屏幕，打开浏览器会阻塞，任务停在那里。
- 既往经验：打开浏览器会阻塞，而且经常打不开、验不完。
- 界面和接口改动用测试、`curl`、读渲染结果和代码路径核对。只有用户当次明确要求看页面时，才打开浏览器。

## Issue 优先（强制遵守）

站长在聊天或助手侧提出的非琐碎需求，按 `docs/runbooks/issue-first-workflow.md` 执行。

- 先搜索 open/closed Issue 与相关 PR，开新 Issue 或复用已有 Issue，再开 PR。
- 本机 Mac、Codex 与本机助手开的分支是正式贡献路径，同样先走 Issue 优先；分支名按任务类型选前缀，见「Git 发布规则」。
- 本地 Codex、聊天助手与云端代理并行时，同一条 Issue 只走一条落地路径。落到同一文件路径或同一原文 URL 的稿件也只由一条路径写入，即使 Issue 号不同。写之前按 `docs/runbooks/issue-first-workflow.md`「稿件认领」查 `main`、未合并 PR 和打开的 Issue。
- 本 PR 做完某 Issue 的建议动作时，每条写一行 `Closes #N`（可多条；一个 PR 可以关闭多条）。做完的不要写成 `Related`。
- `Related: #N` 只用于合并后仍应打开的 Issue：部分推进、依赖或后续。
- 合并后若做完的 Issue 因只写了 `Related` 仍开着，Issues 助手或站长按已完成关闭，并引用该 PR。细则见 `docs/runbooks/issue-first-workflow.md` 的「关闭关键词」。
- 打分诊标签。不得跳过。带 `needs:design`、`needs:decision` 或 `needs:assets` 时停在 Issue。
- 只有 `priority:now` 且没有上述 `needs:*` 时才开 PR。
- 例外：纯笔误、修复已经变红的 CI、站长当次明确说「直接改」或「别开 Issue」。
- 站长说「合」时，助手用 **Create a merge commit** 合入 PR（`gh pr merge --merge` 即可）。未听到「合」之前不 merge。仅当站长当次明确要求 squash 时才用 squash。

## Git 发布规则

- **提交作者名**：向本仓提交时 Git `user.name` 统一为 `TUARAN`（与 GitHub 账号一致）；勿使用 `CodeMiner-掘金安东尼` 等历史署名。邮箱保持站长常用邮箱不变；不重写历史提交的作者字段。
- **改动规模**：**小改动**（文案、文档、单点修复、规范小补丁，或站长当次说「直接改」「别开 Issue」）默认在主 worktree 的 `main` 上改、提交、推送，不必开分支或卫星 worktree。`pre-commit` 拒绝主工作区提交时，用 `ALLOW_MAIN_COMMIT=1 git commit ...` 绕过。**非琐碎改动**（多文件、页面结构、运行时/接口、共享组件、架构、调研批量治理等）在独立 worktree 的短分支上开工：`npm run worktree:add -- <类型> <任务名>` 创建卫星并链主仓 `node_modules`（会先自动拆掉已合并且干净的卫星）；`npm run worktree:prune` / `worktree:prune -- --apply` 见 `docs/specs/branch-management.md`「合并后清理」。数量上限、任务型 worktree 与按智能体占坑的槽位见同文件「Worktree：任务型与智能体槽位」与「依赖与磁盘」。**卫星 worktree 禁止 `npm install` / `npm ci`**；缺依赖只在主仓安装。主工作区常被多个智能体共享，在其中 `checkout` 新分支**不算隔离**——目录相同，他人未提交改动仍混在一起。助手未经站长明确点名，不要在主 worktree 上随意 `git switch` 到其他分支。云端 VM 的 clone 不带本机钩子配置，仍须按本条自觉开工。
- 分支命名、数量上限、合并后清理与归档，以 `docs/specs/branch-management.md` 为准（后台 `/admin/books/branch-rules`）。默认用 merge commit 合 PR，图谱与 `git branch --merged` 可保留分支合流关系；分支线上的逐笔提交由 GitHub `refs/pull/<N>/head` 追溯，不打标签。没有 PR 的搁置分支推到 `refs/archive/<名称>` 归档。标签只用于发布与版本。
- 用户说“push”时，只提交当前任务范围内的改动并推送当前分支；如果当前分支是 `main`，就直接推送 `main`。不要因此自动创建分支或 Pull Request。
- 用户说“开 PR”或“建分支”时，按任务类型选前缀，创建 `<类型>/<简短任务名>` 分支，提交任务范围内的改动，推送分支并创建 Pull Request。前缀白名单与选型见 `docs/specs/branch-management.md`。
- 非琐碎需求即使站长说「开 PR」，也先完成「Issue 优先」里的 Issue 和分诊，除非命中该节的例外。
- 工作区混有其他改动时，默认只暂存当前任务相关文件；只有用户明确要求提交全部待提交改动时，才一并提交。
- 用户对本次发布方式的明确指令优先于默认工作流或工具建议。

## Cloudflare Pages 预览与部署

只有需要站长看过官方预览再说「合」的页面改动，才触发 Cloudflare Pages 预览构建。公开站官方预览是 `tuaran`，后台站是 `tuaran-admin-git`。不是每个 Issue、PR 或推送都要预览。

- **文章类改动不走预览**：`research/` 调研 Markdown、内容稿与文章数据由固定模板渲染，改动只在内容层。这类提交一律以 `[CF-Pages-Skip]` 开头，CI 通过、站长说「合」即可用 merge commit 合 PR，不等 `*.pages.dev` 预览。内容验收靠正文人工复核、`npm run research:style-audit` 与后台发布审批；预览只留给页面结构、样式、组件、运行时和接口改动。
- 纯文档、进度说明、中间变基、同分支连推：提交说明以 `[CF-Pages-Skip]` 开头，跳过 Pages 预览和部署。GitHub Actions 的 CI 仍会跑。不要写成 `[skip ci]`。
- 合入 `main` 后看同一标记。merge commit 说明以 `[CF-Pages-Skip]` 开头时，这次合入不作为完整的预览式生产部署。需要站长看过再合的页面改动，merge 说明不加该标记，合入后才走生产构建。
- 跳过方式只有提交说明开头的 `[CF-Pages-Skip]`。不另造标记，不改 `wrangler.toml`、GitHub Actions、钩子或 Cloudflare 控制台。
- 细则见 `docs/runbooks/issue-first-workflow.md` 的「预览、内容与合并」和 `docs/specs/branch-management.md`。

未听到站长说「合」之前，不合并、不发布。

## Codex 协助署名

- Codex 实质参与编写、且由 Codex 创建的提交，在提交说明末尾留空行后添加 `Co-authored-by: Codex <noreply@openai.com>`。仅审阅、解释、检索或运行检查时不添加；不得把其他工具的工作记到 Codex 名下。
- 作者仍使用站长的 Git 身份。该尾注用于 GitHub 提交页展示共同作者，不改变作者归属。
- 创建 PR 时核对提交尾注；站长用 merge commit 合 PR 时，在 **merge commit 说明** 中保留该尾注（或确保分支末笔提交已带尾注），GitHub 才能在合并记录里继续显示。已合并的历史提交不改写。
