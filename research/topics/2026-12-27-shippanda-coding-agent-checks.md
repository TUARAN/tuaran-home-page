---
title: ShipPanda：核对编码智能体的“完成”声明，并用任务胶囊减少长会话的 token 开销
category: topics
date: 2026-12-27
time: 11:15
tags: [ShipPanda, 编码智能体, Claude Code, 代码检查, token, 开源, Node.js]
topic_type: product
subjects: [ai_dev]
content_type: guide
summary: 2026 年 12 月 27 日的舆情事件列表第 7 条是“ShipPanda——检查编码 Agent 是否真的完成，并削减其 token 开销”，对应 GitHub 仓库 nitin33singh/shippanda。它用规则和运行记录核对编码智能体声称的“测试通过”，检查改动里的重复代码、泄露密钥和 lint 错误，并把任务保存成较小的 capsule，供会话重新开始时加载。以下根据仓库 README 介绍试用命令、检查内容、接入方式和当前限制。
tldr: ShipPanda 的判断来自规则和证据，结果分为 verified、contradicted、unverified，README 写明没有证据时不会给出通过。可先运行 npx shippanda verify、npx shippanda check 和 npx shippanda stats。shippanda run 会驱动 Claude Code，并要求设置 --budget。它面向 Claude Code，Codex CLI 会话为实验性支持，需要 Node.js 20 或更新版本。许可证 MIT，npm 当前版本 0.7.0。截至 2026-12-27，仓库有 4 个 star。README 中的节省幅度和示例输出是项目自己的说明，这次没有实测。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

编码智能体说“测试通过了”，这句话可能对应最后一次改代码之前跑过的测试，也可能只跑了一个文件。ShipPanda 要核对的是这类声明背后有没有运行记录。2026 年 12 月 27 日的站内舆情事件列表第 7 条是“ShipPanda——检查编码 Agent 是否真的‘完成’，并削减其 token 开销”，对应仓库 [nitin33singh/shippanda](https://github.com/nitin33singh/shippanda)。[1]

截至 2026-12-27，仓库有 4 个 star，许可证为 MIT，主要语言是 TypeScript，创建于 2026 年 12 月 12 日。[2] npm 上的包名是 shippanda，当前版本 0.7.0，要求 Node.js 20 或更新版本。[3] 当日全文转译选题没有包含这个仓库。站内已有的 FlowReplay、Mobaide 推荐稿针对的是另外两个项目。

## 它检查什么

README 把目标写成三件事：让智能体先复用仓库里已有的函数和库；用实际跑过的检查证明“完成”；用较小的任务胶囊代替很长的对话记录。[1]

判断结果有三种：verified、contradicted、unverified。README 写，每一项结果来自规则和证据，同一份日志总是得到同一答案；无法判断时会标明无法判断，不会在没有证据时给出通过。[1]

它列出的检查包括：[1]

- “测试通过”是否发生在最后一次代码修改之后，是否只跑了一个文件、做了过滤，或把失败藏在 `| tail` 后面。
- 验收标准是否有对应测试，以及该测试是否在最后一次修改之后通过。已有 Spec Kit、OpenSpec 或 Kiro 规格时，可以导入其中的标准。
- 智能体没跑、但 CI 会跑的检查。README 列出 GitHub Actions、GitLab、CircleCI、Bitbucket、Azure、Jenkins 等。
- 新增代码是否重复仓库里已有实现，即使名字全部改过。
- 写入的 API key、token、私钥和 URL 中的密码。检查结果不会把密钥原文打印回来。
- 项目已在使用的 lint 和类型检查，例如 ESLint、Ruff、tsc、mypy。
- `shippanda prove <test>` 会在任务开始前的代码和当前代码上运行指定测试，只有之前失败、现在通过才算证明修好了问题。

## 怎么试用

README 给出的起步命令不需要账号、配置或 API key，并写明数据留在本机：[1]

```sh
npx shippanda verify    # 核对智能体的“测试通过”是否属实
npx shippanda check     # 查看改动中的重复代码、泄露密钥或 lint 错误
npx shippanda stats     # 查看 token 和费用花在哪里
```

接入 Claude Code 时，README 给出插件安装：

```text
/plugin install shippanda --marketplace nitin33singh/shippanda
```

然后在仓库中运行：

```sh
npx shippanda init --auto-restart
```

`init` 会向 `CLAUDE.md`（或 `AGENTS.md`）加入少量说明，指向 ShipPanda 的检查。`--auto-restart` 打开 Claude Code 自行压缩会话的设置，让长会话从 capsule 重新开始。[1]

不使用插件时，可以全局安装后写入 hooks：

```sh
npm i -g shippanda
shippanda init --hooks --skill
```

把整项任务交给它时：

```sh
shippanda run "Rate-limit /login: 5 failures per 15 min per IP" --budget 5
```

README 写，`shippanda run` 使用 Claude Code 的无头模式（`claude -p`）和使用者自己的账号。`--budget` 必填，运行不会超过这个预算。每一轮从任务 capsule 开始，随后由 ShipPanda 自己运行项目的测试、类型检查、lint 和构建，再决定是否继续。[1] README 里的示例输出标明是示例。

合并前可以用 `npx shippanda pr --post` 在拉取请求上留下检查结果，也可以用 GitHub Action `nitin33singh/shippanda@v0`。`npx shippanda ship` 在泄露密钥、lint 错误、验收测试失败和被记录否定的声明上失败，对尚未证明的项目给出警告。[1]

## 任务胶囊

README 解释长会话变贵的原因：每一次调用都会重新发送整段对话。ShipPanda 的做法是保存任务，不保存整段记录。上下文变大时，智能体被要求把目标、下一步和决定写入仓库里的 capsule，ShipPanda 再补上它改过的文件。之后加载的是这份较短的任务说明。[1]

会话崩溃、终端关闭或碰到用量限制时，下一次会话会收到几行说明：哪些文件改了但没提交、哪项检查失败、哪些声明没有被证明。README 写，这些内容从本机旧会话日志读取，不调用模型。[1]

`npx shippanda stats` 会回放自己的会话，估算重新开始能省下多少，并计入保存任务、重新读文件和重建提示缓存的成本。[1] 具体能省多少取决于原会话长度，README 用约 1 千 token 的 capsule 对比约 16 万 token 的记录，这是项目的说明，不是这次测得的结果。

## 适合谁

适合在 Claude Code 里让编码智能体改仓库、又希望在合并前核对“测试通过”是否发生在最后一次修改之后的开发者。也适合想把长会话收成任务说明、并给自动续跑设置费用上限的人。Codex CLI 会话在 README 中标为实验性支持。[1]

## 限制

- 支持范围：面向 Claude Code；Codex CLI 为实验性。[1]
- 运行环境：Node.js 20 或更新版本。[1][3]
- `shippanda run` 依赖本机的 Claude Code 和使用者自己的账号与权限。README 写，ShipPanda 不会关闭这些权限检查。[1]
- 只有 `pr --post` 通过使用者自己的 `gh` 访问 GitHub，只有 `ship --audit` 查询漏洞数据库。[1]
- 仓库创建时间短，star 很少。
- 以上功能描述来自 README 和 npm 页面，这次没有在本机安装运行。

## 主要来源

资料核对至 2026-12-27（北京时间）。

1. [GitHub：nitin33singh/shippanda README](https://github.com/nitin33singh/shippanda)，2026-12-27 读取。
2. GitHub API：仓库 star 数、许可证与创建时间，2026-12-27 读取。
3. [npm：shippanda](https://www.npmjs.com/package/shippanda)，2026-12-27 读取，版本 0.7.0。

持续验证：Codex CLI 支持是否从实验性转为正式支持；后续版本的命令是否保持兼容。
