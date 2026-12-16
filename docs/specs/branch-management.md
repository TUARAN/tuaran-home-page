# 分支管理规范

适用于本仓库所有分支、PR 与 worktree，无论由站长本机、哪个 AI 工具还是聊天助手执行。后台 `/admin/books/branch-rules`（手册 → 现行规则 → 分支规范）直接读取本文件。与 [Issue 优先工作流](../runbooks/issue-first-workflow.md) 配合使用：该文件管“能不能开工、怎么合”，本文件管“分支怎么开、怎么收”。

分支名表达任务性质，不记录由哪个工具创建。同一件事的分支无论由 Codex、Cursor、Claude 还是助手开，前缀都按任务类型取，便于检索和归档。

## 基本模型

- 只有一条长期分支：`main`。不建 `develop`、`release` 等长期分支。
- 非琐碎改动走短命分支，PR 默认经 **merge commit** 合回 `main`（GitHub：**Create a merge commit**），分支寿命以天计。站长当次明确要求时再 squash。
- **小改动**：文案、文档、单点修复等可在主 worktree 的 `main` 上直接改、提交、推送；`pre-commit` 拦截时用 `ALLOW_MAIN_COMMIT=1 git commit ...`。
- **大改动 / 开工隔离**：非琐碎任务在独立 worktree 里写文件、提交、推送。主仓（`.git` 为目录）执行 `npm run worktree:add -- <类型> <任务名>`，会 `worktree add` 并把卫星目录的 `node_modules` 链到主仓那一份。等价原语：`git worktree add -b <类型>/<任务名> <路径> origin/main`，再加 `npm run worktree:link-deps`（在卫星目录）。主工作区常被多个智能体共享，在其中 `checkout` 新分支不算隔离——目录相同，他人未提交改动仍混在一起。钩子只在本机 clone（`core.hooksPath=scripts/hooks`）生效，云端 VM 靠本条自觉。
- 合入 `main` 是否触发 Cloudflare Pages 生产构建，看 **merge commit 说明** 是否以 `[CF-Pages-Skip]` 开头。规则见「预览与部署」。站长说「合」后，站长或助手用 **Create a merge commit** 合 PR；未说「合」之前不 merge。

## 预览与部署

Cloudflare Pages 的跳过方式只有一种：提交说明以 `[CF-Pages-Skip]` 开头。Pages 略过该次预览或部署。GitHub Actions 的 CI 仍会跑。不要写成 `[skip ci]`。

- 只有需要站长看过官方预览再说「合」的页面改动，才触发预览构建。公开站官方预览是 `tuaran`，后台站是 `tuaran-admin-git`。不是每个 Issue、PR 或推送都要预览。
- **文章类改动不走预览**：`research/` 调研 Markdown、内容稿与文章数据都由固定模板渲染，改动只落在内容层。这类提交一律以 `[CF-Pages-Skip]` 开头，CI 通过、站长说「合」即可用 merge commit 合 PR，不生成也不等待 `*.pages.dev` 预览。内容验收靠正文人工复核、`npm run research:style-audit` 与后台发布审批，预览构建替代不了这些。预览只保留给页面结构、样式、组件、运行时和接口改动。
- 纯文档、进度说明、中间变基、同分支连推：提交说明以 `[CF-Pages-Skip]` 开头。同分支上只有那一次需要站长看的页面提交不加标记。
- 合入 `main` 后同一标记继续生效。merge commit 说明以 `[CF-Pages-Skip]` 开头时，不作为完整的预览式生产部署。需要站长看过再合的页面改动，merge 说明不加该标记，合入后才走生产构建。
- 不改 Cloudflare 控制台，也不另造跳过机制。步骤见 [Issue 优先工作流](../runbooks/issue-first-workflow.md) 的「预览、内容与合并」。

## 命名

前缀白名单只有下面五个，按任务性质取，不按执行工具取：

| 前缀 | 用途 | 示例 |
| --- | --- | --- |
| `feat/<任务名>` | 新功能、体验调整 | `feat/x-home-reading-nav` |
| `fix/<任务名>` | 缺陷修复 | `fix/csdn-account-links` |
| `research/<主题>` | 单篇调研 | `research/bitverse` |
| `content/<任务名>` | 文章、资料稿、内容资产 | `content/weekly-rss` |
| `chore/<任务名>` | 运维、构建、依赖、巡检、文档 | `chore/security-scan-2026-11-23` |

历史遗留的 `codex/*`、`cursor/*`、`claude/*` 等工具前缀分支不再新开；已存在的按生命周期正常清理，不必改名。需要区分同一任务的多条分支时，用任务名区分，不要退回工具前缀。

- 一件事一个分支，一个分支一个 PR。几篇调研各开各的，不合并到同一个分支。
- 名称只写任务，不加 `-backup`、`-done`、`-v2` 之类后缀。需要保留旧版本时按「归档」推到 `refs/archive/*`，不另开分支，也不打标签。

## 生命周期

1. 从最新的 `main` 开分支。
2. 在分支上提交，推送，开 PR。PR 正文按 Issue 优先工作流写 `Closes #N` 或 `Related: #N`。
3. CI 通过后等站长说“合”，再用 **Create a merge commit** 合并（见下文「合并方式」）。合并前的分支线由 GitHub 的 `refs/pull/<N>/head` 保留，不另打标签（见下文「合并后追溯」）。
4. 合并后当天清理：远端分支由 GitHub 自动删除，本地分支和 worktree 由本机清理。
5. 分支超过 7 天没有新提交：要么推进，要么按“归档”处理后删除。

## 数量上限

| 项目 | 上限 |
| --- | --- |
| 本地分支 | 10 个 |
| 同时存在的 worktree | 5 个，含主仓库 |
| 单个分支的存活时间 | 7 天无动静即处理 |

超过上限时，先清理再开新分支。

## 合并方式

- **默认**：GitHub PR 用 **Create a merge commit**。`main` 图谱里保留分支合流点，SourceTree / Git Graph 能看出「哪条线并进了 main」。
- **merge commit 说明**：沿用 PR 标题与正文要点；`[CF-Pages-Skip]`、多行 `Closes #N` 写在 **merge commit 说明** 里（GitHub 合并时可编辑），以便 Pages 与 Issue 关闭逻辑与原先一致。
- **例外**：站长当次明确说 squash 时仍可用 squash；历史已 squash 的 PR 不必改述。
- **与 rebase merge 的区别**：不用 **Rebase and merge**（会改写分支提交哈希）；需要保留分支上的逐笔提交记录时用 merge commit，不要 rebase 进 `main`。

## 合并后清理

默认 merge commit 后，可用 `git branch --merged main` 辅助判断已合分支；远端删除后仍可用 “gone” 兜底：

```bash
git fetch --prune
git branch -vv | awk '/: gone]/{print $1}'
```

确认清单后再删除：

```bash
git branch -vv | awk '/: gone]/{print $1}' | xargs -r git branch -D
```

被 worktree 占用的分支删不掉，先移除 worktree：

```bash
git worktree list
git worktree remove <路径>
```

**自动收尾（推荐）**：`npm run worktree:prune` 为 dry-run；`npm run worktree:prune -- --apply` 会拆掉满足下列条件的**任务型**卫星（`chore/slot-*` 槽位永不自动拆）：

1. 工作区干净，或仅有 `public/data/memory/` 快照、`node_modules` 噪声；
2. 分支已合入 `origin/main`，或远端跟踪分支已是 `gone`。

`npm run worktree:add` 在检查 5 个上限前会先执行一轮上述自动拆除（仅已合并且干净）。长期搁置、未合并、干净、无 open PR 的卫星可用 `npm run worktree:prune -- --apply --stale`（默认 idle ≥ 7 天，可用 `--stale-days N` 调整）。

worktree 里有未提交手写改动时不会自动拆。先用 `git -C <路径> status` 看清楚：只有自动快照或断链 `node_modules` 时，脚本会用 `worktree remove --force`。

## 合并后追溯

merge commit 合入后，`main` 图谱保留 **合流提交** 与分支上的逐笔提交；SourceTree 等工具通常能直接看到「已合并」的分支线。GitHub 仍为每个 PR 永久保留 `refs/pull/<N>/head`，指向 PR 分支的最后一次提交；远端分支删除后这个引用仍在。需要对照 PR 上的原始提交序列时以它为准，合并前后都不另打标签。

需要在本机重新看某条已合并的分支线：

```bash
# 拉回 PR #540 的分支线，临时建一个本地分支查看
git fetch origin pull/540/head:<分支名>
# 看完删除，不长期占分支名额
git branch -D <分支名>
```

需要在 SourceTree 等工具里一次看到全部 PR 分支线，可以把所有 PR 引用拉到本机的 `refs/pull/` 命名空间。它们不算分支，不占数量上限：

```bash
git fetch origin '+refs/pull/*/head:refs/pull/*/head'
```

- **与 PR 的对应关系**：权威叙事在 GitHub PR / Issue；`refs/pull/<N>/head` 是 GitHub 维护的合并前代码状态，不需要本机补记。
- **不做的事**：不为「图上好看」长期保留已合并的远程分支；不用标签记录分支。

## 归档

只有**没有 PR**、但要留住代码的分支才需要归档，例如超过 7 天无提交、或不确定是否还要用的本地分支。归档推到自定义命名空间 `refs/archive/<名称>`，再删本地分支：

```bash
git push origin <分支名>:refs/archive/<名称>
git branch -D <分支名>
```

- 名称去掉任务类型前缀，例如 `content/weekly-rss` → `refs/archive/weekly-rss`。
- `refs/archive/*` 不出现在 GitHub 的 Branches / Tags 页，`git clone` 和默认 `git fetch` 也不会拉取。需要时显式取回：

```bash
git fetch origin 'refs/archive/*:refs/archive/*'   # 拉回全部归档
git branch <分支名> refs/archive/<名称>               # 恢复其中一条
git push origin --delete refs/archive/<名称>          # 确认不再需要后删除
```

- 删除本地分支前，用 `git ls-remote origin refs/archive/<名称>` 确认远端归档已指向预期提交。
- 已开过 PR 的分支不归档，直接依赖「合并后追溯」。

## 标签

标签只用于发布与版本，按 Git 约定：对外发布用带说明的 annotated tag（`git tag -a`），私人临时标记用 lightweight tag 且不推送。不用标签记录分支、PR 或合并前状态。

2026-11-25 之前按旧规范推送过 92 个 `archive/*` 标签，已于当天清理：62 个迁到 `refs/archive/*`，30 个与 PR 引用指向同一提交，随后删除全部标签。对照表见 Issue #622。

## 依赖与磁盘

Git worktree **共享** `.git/objects`，但 **`node_modules` 不进 Git**，不会随 worktree 自动共享。每个卫星目录若单独 `npm install`，大约再占一份完整依赖（本仓库约 2GB 量级），是本地磁盘暴涨的常见原因。

- **只在主 worktree**（`.git` 为目录的那棵）执行 `npm install` / `npm ci`。改 `package-lock.json` 后回主仓重装；卫星目录通过符号链接自动跟上。
- **新开卫星**：在主仓执行 `npm run worktree:add -- <类型> <任务名>`。类型取命名表白名单（`feat` / `fix` / `research` / `content` / `chore`）。
- **已有卫星缺链或链错**：在该卫星目录执行 `npm run worktree:link-deps`（误装出实体目录时用 `npm run worktree:link-deps -- --force` 先删掉再链）。
- **禁止**在卫星目录执行 `npm install`、`npm ci`、`pnpm install`（除非站长明确用 `ALLOW_LOCAL_NODE_MODULES=1` 绕过 `pre-commit`）。
- **自检**：`npm run worktree:doctor`，列出各 worktree 与 `node_modules` 是主仓实体、符号链接还是缺失。
- Git 层所谓「稀疏」只省对象库；**疏通磁盘靠共享依赖 + 合并当天拆 worktree**，见上表数量上限。

## Worktree：任务型与智能体槽位

目录隔离和分支命名是两件不同的事。

- **分支名**只按任务类型白名单（`feat/`、`fix/` 等）和任务名起，**不**用智能体名、工具名当分支前缀（历史 `codex/*`、`cursor/*` 已不再新开）。
- **worktree 目录**可以按任务开，也可以按智能体或工作环境开——前者适合单次 PR，后者适合长期并行的多个助手。

| 模式 | 何时用 | 创建方式 | 任务结束后 |
| --- | --- | --- | --- |
| **任务型** | 一次性功能 / 修复，合完就收 | `npm run worktree:add -- <类型> <任务名>` | 当天 `git worktree remove`，删本地分支 |
| **智能体槽位** | 固定给 WorkBuddy、豆包、Cursor 等一头长期占坑 | 首次：`npm run worktree:add -- chore slot-<标识>`（`标识` 如 `workbuddy`、`doubao`）；目录落在 `…-slot-<标识>` | **保留目录**；推 PR、等合并后在该目录 `git fetch origin && git switch -c <类型>/<新任务> origin/main` |

**主 worktree（`main`）**：小改动与站长当次点名的直接修改在这里完成；非琐碎助手默认进自己的槽位或任务型卫星目录写文件、提交。未经站长明确同意，助手不要在主 worktree 上随意切换分支。

智能体槽位是否合理：**合理**，前提是槽位里仍然「一件事一个分支、一个 PR」，换任务就换分支，不把多个 Issue 混在同一未提交工作区。槽位占的是**并行写文件的坑位**，不是把分支永久绑在智能体名上。上限 5（含 `main`）时，典型分配是：`main` + 最多 4 个长期槽位，或 `main` + 若干任务型卫星；超过先 `npm run worktree:doctor` 再开。

同一槽位内开工新任务前，确认无未提交手写改动；有 WIP 先提交、stash 或开任务型 worktree，避免多任务混目录。

## 工作区卫生

- `public/data/memory/` 下的加密快照由 `pre-push` 钩子自动生成，会让每个 worktree 都显示“有未提交改动”。提交时只暂存任务相关文件，不把快照混进功能提交。
- `lib/research/styleAudit.js` 由 `npm run research:style-audit` 生成，文件头写明不要手改。它只在调研批量治理的 PR 里提交。
- **任务型** worktree：任务结束当天移除，不长期保留。**智能体槽位**可长期保留，但分支仍按上文换任务、按合并后清理删已合分支。
- 本地 Codex、聊天助手与云端代理并行时，同一条 Issue 只走一条落地路径，不为同一件事再开第二个分支。同一文件路径或同一原文 URL 也只由一条路径写入，步骤见 [Issue 优先工作流](../runbooks/issue-first-workflow.md) 的「稿件认领」。

## 不做的事

- 不引入 GitFlow 或 release 分支。
- 不对个人站强制多人 review。站长在 merge 前确认即是 review。
- 不用 `git push --force` 改写 `main`。
- 不在 `main` 上直接提交非琐碎改动（多文件功能、页面结构、运行时与架构类变更仍走分支 + PR）。

## 每周自检

每周或每次合并一批 PR 后执行一次：

1. `git fetch --prune`
2. 核对没有 PR 的搁置分支，在删除前已推到 `refs/archive/*`。
3. 按“合并后清理”处理远端已删除的分支。
4. `git branch | wc -l` 与 `git worktree list`，确认没有超过上限。
5. 对超过 7 天没动的分支，二选一：推进，或归档后删除。
