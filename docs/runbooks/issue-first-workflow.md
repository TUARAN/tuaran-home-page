# Issue 优先工作流

助手执行前先读 [AGENTS.md](../../AGENTS.md) 的「Issue 优先」一节。那一节是硬规则，本文件是步骤。

适用：站长在聊天或助手侧提出的需求。定时巡检继续走 [站点自迭代 Autopilot](site-autopilot.md)：扫描、待修 Issue、Draft PR，站长说「合」后由助手或站长 merge commit 合入。巡检单不要改走本流程。

非琐碎改动先有 Issue，这条顺序参考 OpenClaw 对代理改动的要求。本站没有多维护者路由：分诊标签决定能不能开工，合并只等站长说「合」。

## 标准流程

1. 站长在聊天或助手侧提出需求。
2. 助手先搜重。open、closed 的 Issue 和相关 PR 都要看。命令见下方「去重」。稿件还要按「稿件认领」查落盘路径和原文 URL。
3. 开新 Issue，或复用已有 Issue。正文写清五段：问题、影响、建议动作、阻塞、来源聊天摘要。来源摘要只保留这次聊天里和需求有关的事实，不贴 token、密码、私人联系方式。
4. 打分诊标签。类型至少一个，优先级恰好一个。规则见「分诊标签」。
5. `priority:now` 且没有任何 `needs:*`：开 PR。正文按「关闭关键词」列出每条 `Closes #N` 或 `Related: #N`，并套用 `.github/pull_request_template.md`。
6. 带 `needs:design`、`needs:decision` 或 `needs:assets`：停在 Issue。把缺什么写进评论。不直接开 PR。`priority:now` 不能压过 `needs:*`；now 只表示阻塞一解除就开工。
7. 站长说「合」之后用 **Create a merge commit** 合 PR（助手可用 `gh pr merge --merge`）。未说「合」之前不 merge。需要站长看过官方预览再说「合」的页面改动，先看对应 Cloudflare Pages 项目的官方预览；纯文档、进度说明、中间变基和同分支连推以 `[CF-Pages-Skip]` 跳过预览。内容稿可以 `review_ready: false` 入库，不自动发布。细节见「预览、内容与合并」。

本地 Codex 与聊天助手同时在场时，落地路径见「本地 Codex 与助手协同」。

## 本地 Codex 与助手协同

需要 Issue 的任务以 GitHub Issue 为唯一台账；分支任务通过 PR 合入。多页面、共享组件或架构调整默认走 PR；小改动可直接修改 main，站长当次明确指令优先。修改 main 不自动授权推送或发布。

本地 Codex、聊天助手和云端代理可以同时在场。同一条 Issue 只由一条路径落地。落到同一文件路径或同一原文 URL 的稿件也只由一条路径写入。搜重、稿件认领、五段正文、分诊标签和关闭关键词仍按「标准流程」「去重」「稿件认领」和「关闭关键词」执行。

**路径 A：站长或 Codex 先在本地改**

1. 先搜重。同一问题已有 open Issue 就复用，没有再新开。正文仍写五段：问题、影响、建议动作、阻塞、来源聊天摘要。
2. 打上至少一个 `type:*`、恰好一个 `priority:*`。缺设计、决策或素材时，再打对应的 `needs:*`。
3. `priority:now` 且没有任何 `needs:*`：在本地改完，开 PR，正文写 `Closes #N`。
4. 在该 Issue 下评论，或在聊天里告诉助手：「Codex 已本地落地 #N」，并附上 PR 链接。
5. 之后只审阅这条 PR。站长说「合」之后，由开发助手按「预览、内容与合并」用 merge commit 合入。不为同一条 Issue 再启动云端代理，也不另开第二条 PR。

**路径 B：站长在聊天里交给助手**

1. 开发助手去重，开新 Issue 或复用已有 Issue，并打分诊标签。
2. `priority:now` 且没有任何 `needs:*` 时，由 CloudAgent 开 PR。
3. 云端任务还在这条 Issue 上进行时，Codex 不改同一条。站长当次明确说「改由 Codex 接手，云端停」之后，停掉云端任务，改走路径 A，并在 Issue 评论里写明接手。

**冲突**

同一条 Issue 出现两个 PR 时，以先出现的 PR 为准。后出现的 PR 关闭，不合并。在 Issue 评论里写明谁负责落地、哪条 PR 继续、哪条已关闭。

Issue 号不同、但目标是同一个文件路径或同一篇原文 URL 时，以先占住该路径的 PR 为准。后写的 PR 关闭，不留着等人工解冲突。`main` 上还没有、且没有和其他稿撞路径的文件，可以单独拆出来再合。步骤见「稿件认领」。

**合并**

合并策略不随路径改变。需要站长看过官方预览再说「合」的页面改动，先看对应 Cloudflare Pages 项目的官方预览，站长说「合」之后用 merge commit 合 PR。纯文档、进度说明、中间变基和同分支连推不打预览。内容稿可以以 `review_ready: false` 入库，不自动发布。细节见「预览、内容与合并」。

**分工**

| 角色 | 职责 |
| --- | --- |
| Issues 助手 | 去重、分诊、补标签 |
| 开发助手 | 开 PR；站长说「合」之后 **Create a merge commit** 合并 |

开 PR 与合 PR 由开发助手做（合并方式为 merge commit，除非站长当次要求 squash）。站长说「合」时开发助手负责 merge commit 合入；未说「合」之前不 merge。

## 关闭关键词

本机 Mac、Codex 插件和本地助手开的分支是正式贡献路径，与云端助手同级；分支前缀按任务类型取，见分支管理规范。Issue 优先照走。本地改插件很常见；PR 正文要写对关闭关键词，合并后 GitHub 才会关掉对应 Issue。

- 本 PR 做完了某条 Issue 的建议动作：该条写 `Closes #N`。做完几条就写几条，一行一个。一个 PR 可以关闭多条 Issue。X 大互动智能体插件的本地批次经常一次交付多条，每条做完的都要 `Closes`。
- 已经做完的 Issue 不要写成 `Related: #N`。`Related` 不会在合并时关闭 Issue。
- `Related: #N` 只用于合并之后这条 Issue 仍应保持打开：只推进了一部分、存在依赖，或留下后续动作。
- 合并后若某条已经做完的 Issue 仍开着，原因是正文只写了 `Related`：Issues 助手或站长按已完成关闭，评论里引用该 PR。

先例：PR #105 交付了 #106、#108、#117、#118、#119、#120、#121、#122，正文只有 `Closes #104`，其余写成 `Related`。合并后那些 Issue 仍开着，站长另行按已完成关闭。

## 去重

```bash
gh search issues --repo TUARAN/tuaran-home-page --state open --limit 20 "关键词"
gh search issues --repo TUARAN/tuaran-home-page --state closed --limit 20 "关键词"
gh search prs --repo TUARAN/tuaran-home-page --state open --limit 20 "关键词"
gh search prs --repo TUARAN/tuaran-home-page --state closed --limit 20 "关键词"
```

- 同一问题已有 open Issue：在原 Issue 补上这次聊天的新事实，不另开。
- 已关闭且问题再次出现：复开原 Issue。复开权限不足时新开，正文写 `Related: #旧号` 和复开理由。
- 只是相邻主题：新开，正文写 `Related: #旧号`。
- 调研、转译和内容稿还要按「稿件认领」查落盘路径和原文 URL。Issue 号不同不能当作两篇稿。

## 稿件认领

Issue 号不同，仍可能写到同一个文件。调研、转译和内容稿在新建或覆盖 `research/`、`public/research-media/` 下的路径之前，先认领。下面三处有一处已经占了，就跳过这一篇，只写还没有人认领的：

1. `main` 上这个路径已经存在。
2. 未合并的 PR 改了这个路径。
3. 打开的 Issue 正文里有同一篇原文 URL，或写了同一个落盘路径。

同一天的舆情转译只发一张清单。清单写在一条 Issue 里，每篇一行：原文 URL、中文标题、落盘路径。云端代理和本机助手都先读这张清单。清单里已有的 URL 不再另开 Issue，也不再另写一份。

后写的 PR 若和已经合进 `main` 的正文冲突，关掉后写的 PR。`main` 上还没有、且没有和其他稿撞路径的文件，可以单独拆出来再合。在先占住该路径的 Issue 下评论：哪条 PR 继续，哪条已关闭，关掉的原因是哪一个路径或 URL。

```bash
git fetch origin main
git cat-file -e "origin/main:<路径>"
gh search prs --repo TUARAN/tuaran-home-page --state open --limit 20 "<路径或原文 URL>"
gh search issues --repo TUARAN/tuaran-home-page --state open --limit 20 "<原文 URL 或落盘路径>"
```

## 例外

下面三种情况不必先开 Issue；小改动可直接修改 main，需要 PR 时直接开 PR：

- 小改动：文案、文档、局部样式或独立的小修复，可直接修改 main，无需为此新建 Issue 或 PR。
- CI 红修：这次只修已经变红的检查，不顺手改别的。
- 站长当次明确说「直接改」或「别开 Issue」。

命中例外时，PR 正文写明命中哪一条。已经有相关 Issue 的，做完写 `Closes #N`，没做完写 `Related: #N`。能对应上的 `type:*` 和 `priority:*` 仍要打上；令牌不能改标签时，把应打的标签名写进 PR 正文。

## 分诊标签

至少打一个 `type:*`，再打恰好一个 `priority:*`。界面改动追加 `type:ui`。缺设计、决策或素材时追加对应 `needs:*`，可以同时有多个。

| 标签 | 何时使用 |
| --- | --- |
| `type:bug` | 缺陷：行为与预期不符 |
| `type:enhancement` | 改进：新能力或体验调整 |
| `type:content` | 内容：文章、调研或资料稿 |
| `type:ui` | 界面：访客或站长能看见的改动 |
| `type:ops` | 运维：流程、构建、巡检与发布 |
| `priority:now` | 现在做：没有 needs 阻塞即可开 PR |
| `priority:next` | 下一轮：先记下，不立刻开工 |
| `priority:parked` | 搁置：有结论前不排期 |
| `needs:design` | 缺设计：停在 Issue，不直接开 PR |
| `needs:decision` | 缺站长决策：停在 Issue，不直接开 PR |
| `needs:assets` | 缺素材：停在 Issue，不直接开 PR |

颜色只用来区分类型、优先级和阻塞。标签定义在 GitHub 仓库上，不进 git diff。`.github/workflows/triage-labels.yml` 在该文件变更或手动触发时幂等创建；已存在则跳过。本机账号有 Issues 写权限时，也可以按上表同名执行 `gh label create`。

`priority:next` 和 `priority:parked` 保持 Issue 打开，不开 PR。

## 开 PR

- 分支只包含这些 Issue 范围内的改动。站长本机说「开 PR」时，分支名用 `<任务类型>/<简短任务名>`，前缀按改动性质从 `feat/`、`fix/`、`research/`、`content/`、`chore/` 里选。云端代理使用当次指定的分支模板。
- 标题说明这次解决的问题。正文按模板写：问题（链到 Issue）、改了什么、没改什么、验证、每条已完成 Issue 的 `Closes #N`、仍应打开的 `Related: #N`、这次是否要官方预览后再合。关键词见「关闭关键词」。
- 纯文档、进度说明、中间变基、同分支连推的提交说明以 `[CF-Pages-Skip]` 开头，跳过 Cloudflare Pages 预览和部署。合入 `main` 时 **merge commit 说明** 以该标记开头则不作为完整的预览式生产部署。GitHub Actions 的 CI 仍会跑。不要写成 `[skip ci]`。只有需要站长看过官方预览再说「合」的页面改动才不加这个标记。细则见「预览、内容与合并」。

## 预览、内容与合并

只有需要站长看过官方预览再说「合」的页面改动，才触发 Cloudflare Pages 预览构建。公开站官方预览是 `tuaran`，后台站是 `tuaran-admin-git`。不是每个 Issue、PR 或推送都要预览。这类改动先留在 PR 上，那一次需要看的提交不加 `[CF-Pages-Skip]`。推送后从对应项目的 Preview 取得 `*.pages.dev` 链接，写进 PR。站长看过预览再说「合」。预览链接还没有时，PR 保持打开，不合并。

文章类改动不走预览：`research/` 调研 Markdown、内容稿与文章数据都由固定模板渲染，改动只落在内容层，预览页看不出内容层面的问题。这类提交一律以 `[CF-Pages-Skip]` 开头，CI 通过、站长说「合」就用 merge commit 合 PR，不生成也不等待 `*.pages.dev` 预览。内容验收靠正文人工复核、`npm run research:style-audit` 和后台发布审批。页面结构、样式、组件、运行时和接口改动仍按下面的预览流程走。

纯文档、进度说明、中间变基、同分支连推不打预览。这些提交说明以 `[CF-Pages-Skip]` 开头，Pages 略过该次预览和部署。GitHub Actions 的 CI 仍会跑。不要写成 `[skip ci]`。同分支上，只有需要站长看过新的官方预览再说「合」的那一次页面提交不加标记；进度说明、中间变基和其余连推都加标记，避免每次推送再排队一次构建。

合入 `main` 后，Pages 看 **merge commit 说明** 开头的同一标记。说明以 `[CF-Pages-Skip]` 开头时，这次合入不作为完整的预览式生产部署，Pages 略过该次部署。需要站长看过再合的页面改动，merge 说明不加该标记，合入后才走生产构建。跳过方式只有这一个标记。不改 Cloudflare 控制台，也不另造跳过机制。

内容稿可以以 `review_ready: false` 进入 Git。助手不把该字段改成 `true`，也不调用后台发布或审批接口。`review_ready` 标记人工复核是否完成，不代替发布动作。调研的创作正本、后台审批和 72 小时待审批写入 D1 的规则，以 [research/README.md](../../research/README.md) 和 [content-storage-rollout.md](content-storage-rollout.md) 为准。未得到站长「合」之前，内容稿留在 PR 上，不直接推 `main`，避免启动那段计时。普通文章仍只通过 `/admin/articles` 或对应管理 API 发布。

站长说「合」之后用 GitHub **Create a merge commit** 合入（除非当次明确要求 squash）。合并前的分支线由 GitHub 的 `refs/pull/<N>/head` 保留，不另打标签，见 [分支管理规范](../specs/branch-management.md) 的「合并方式」「合并后追溯」。助手不自行合并，也不用 **Rebase and merge** 改写提交历史。

## 模板

| 文件 | 用途 |
| --- | --- |
| `.github/ISSUE_TEMPLATE/feedback.yml` | 原有反馈，保留 |
| `.github/ISSUE_TEMPLATE/bug.yml` | 复现、期望、实际、页面路径、影响 |
| `.github/ISSUE_TEMPLATE/enhancement.yml` | 问题、建议方案、是否依赖设计/决策/素材、优先级建议 |
| `.github/ISSUE_TEMPLATE/content.yml` | 内容与调研：slug、`review_ready` 预期 |
| `.github/ISSUE_TEMPLATE/config.yml` | 关闭空白 Issue，并链接到本 runbook |
| `.github/pull_request_template.md` | PR 正文 |
