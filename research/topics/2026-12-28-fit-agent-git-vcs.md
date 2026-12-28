---
title: Fit：建立在 Git 之上、给多个编程智能体分工作区的版本控制工具
category: topics
date: 2026-12-28
time: 11:10
tags: [Fit, Git, 版本控制, 编程智能体, worktree, Rust, 开源工具]
topic_type: tech
subjects: [ai_dev]
content_type: resource
summary: Fit 是 akacolf 在 GitHub 发布的命令行工具，用 Rust 编写，MIT 许可证，定位为“建立在 git 之上、面向编程智能体的版本控制”。它给每个智能体分配独立工作区，工作区基于 git worktree；检查点保存为 refs/fit/ 下的普通 git 提交；智能体完成的工作以一个提交落到分支上，land --verify 会先在合并后的结果上运行测试。仓库仍是普通 git 仓库，远端、CI 和拉取请求照常使用。项目自称处于早期阶段，1.0 之前命令和 JSON 输出可能变化；截至 2026-12-28，最新版本为 v0.11.0。
tldr: 安装可用一行脚本，支持 macOS 和 glibc 2.35 及以上的 Linux，也可从源码用 Rust 1.89 或更新版本编译。基本流程是 fit spawn 建工作区，fit checkpoint 保存状态，fit undo 回退，fit land --verify 测试后落成一个提交，fit drop 删除工作区。多个智能体同时落地时，fit 会把它们的改动合在一起测试，失败时拆分找出问题改动。项目基准显示，20 个脚本智能体同时落地、测试套件休眠 1 秒时，Linux 上 fit land --verify 中位数 2.3 秒、测试 2 次。限制包括：不捕获子模块内的改动，不支持 partial clone 和 split index，git push --mirror 会把本地检查点推到远端，安装说明未列出 Windows。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

Fit 是一个建立在 git 之上、面向编程智能体的版本控制命令行工具。它的目标是让多个智能体在同一个仓库里工作而不互相干扰：每个智能体有自己的工作区，每个状态都能保存和恢复，完成的工作以一个干净的 git 提交落地，并且和此前落地的所有改动一起经过测试。底层仍是普通 git 仓库，远端、CI 和拉取请求的用法不变。[1]

仓库地址为 [github.com/akacolf/fit](https://github.com/akacolf/fit)，主要语言是 Rust，许可证为 MIT。仓库创建于 2026 年 12 月 27 日（北京时间），截至 2026-12-28 上午有 1 个 star，最新发布版本为 v0.11.0。README 在开头标明状态为早期（early），1.0 之前命令和 JSON 输出可能变化。[1][2]

## 解决什么问题

多个智能体同时改一个仓库时，常见的麻烦有三类：它们在同一个目录里改文件，彼此看到对方的半成品；各自的改动单独测试能通过，合在一起却失败；智能体误操作后，回退要处理暂存区、stash 和未跟踪文件。

Fit 对应的做法是：[1]

- **独立工作区。** `fit spawn <name>` 在 `../<repo>.fit/<name>` 创建隔离工作区。工作区是 git worktree。
- **完整检查点。** `fit checkpoint` 保存全部文件，包括未跟踪文件，可以附带智能体、模型、提示词和测试结果。检查点是 `refs/fit/` 下的普通 git 提交，使用私有索引，不会动到暂存区。
- **可逆回退。** `fit undo` 回到上一个状态，回退本身也可以撤销；未保存的工作会先被保存。
- **合并后测试再落地。** `fit land --verify "<命令>"` 在干净检出中对合并后的结果运行测试，通过才移动分支。

## 安装

README 给出的安装脚本适用于 macOS，以及 glibc 2.35 或更新版本的 Linux，例如 Ubuntu 22.04、Debian 12。机器上不必安装 git。[1]

```sh
curl -fsSL https://github.com/akacolf/fit/releases/latest/download/install.sh | sh
```

脚本会校验下载文件的 SHA-256，并把 `fit` 放到 `~/.local/bin`。用 `FIT_VERSION` 指定版本，用 `FIT_INSTALL_DIR` 指定目录。也可以从 [releases 页面](https://github.com/akacolf/fit/releases)下载二进制，或用 Rust 1.89 及以上版本和 C 编译器从源码安装：[1]

```sh
cargo install --git https://github.com/akacolf/fit
```

更新用 `fit update`，只检查是否有新版本用 `fit update --check`。fit 不会自行检查更新；0.3.0 及更早版本没有这个命令，需要重新运行安装脚本。[1]

## 基本用法

在至少有一个提交的 git 仓库中：[1]

```sh
fit spawn login --warm node_modules   # 新工作区位于 ../<repo>.fit/login
cd ../<repo>.fit/login

# ... 智能体修改文件 ...

fit checkpoint -m "form works" --verify "npm test"
fit undo                              # 回到上一个状态，可撤销
fit overlaps                          # 还有谁在改这些文件？
fit land -m "Add login form" --verify "npm test"   # 在分支上落成一个经过测试的提交
fit drop                              # 删除工作区，保留其历史
```

如果希望每次改动从建分支到合并拉取请求走完，可以先写入本机的 git 配置，再使用较短的命令：[1]

```sh
fit config fit.verify "npm test"
fit start login
# ... 在 ../<repo>.fit/login 中修改 ...
fit land -m "Add login form"
fit pr open login
fit pr merge login
```

这些设置保存在本机的 git 配置里，不写入仓库文件。README 解释，仓库里的文件可能被拉取进来的他人改动修改。[1]

## 多智能体协作相关的命令

| 命令 | 作用 |
| --- | --- |
| `fit claim "<任务>"` | 声明工作区负责的任务；已被其他工作区声明时失败，错误码为 `claimed` |
| `fit overlaps` | 找出修改了相同文件的工作区，以及其中真正会冲突的部分 |
| `fit sync` | 把新落地的工作带进工作区 |
| `fit conflicts` / `fit resolve` | 查看冲突文件的双方内容，或保留手工合并后的版本 |
| `fit why <file>:<line>` | 显示某一行背后的提交、智能体、模型、提示词和测试运行 |
| `fit check [<branch>]` | 测试分支现状；失败时找出引入问题的提交，加 `--revert` 可将其撤回 |
| `fit watch` | 持续保存所有工作区和主工作树，直到停止 |
| `fit save` | 保存当前工作树，包括主工作树 |

任务声明只在本机有效，fit 不强制执行；真正的冲突由 `fit overlaps` 发现。声明不会自动过期，因为 fit 无法区分长时间测试和已经停止的智能体。[1]

多个智能体同时落地时，fit 把它们的改动合在一次测试里运行。测试失败时，它拆分这一组，找出应负责的改动并拒绝它，其余改动照常落地。不需要额外运行服务器，等待中的命令会完成这些工作。[1]

每个智能体启动应用或数据库时，可以用 `fit.setup` 和 `fit.teardown` 配置工作区的准备与清理命令。fit 运行的命令会收到 `FIT_PORT`、`FIT_WORKSPACE` 和 `FIT_ROOT` 三个环境变量，端口范围为 20000 到 29999，便于并行测试避开端口冲突。[1]

README 还提供了一段可放进 `AGENTS.md` 或 `CLAUDE.md` 的说明，要求智能体用 fit 做版本控制，并写明开始任务前先 `fit claim`、每步之后 `fit checkpoint`、交付时 `fit land --verify`。如果智能体习惯输入 `fit stash` 或 `fit log --oneline`，命令会失败并提示应改用哪个 fit 命令，不会执行看起来相似的操作。[1]

## 项目给出的基准

README 开头的表格来自 fit 0.9.0，场景是 20 个智能体在同一时刻落地，测试套件耗时 1 秒，取五台 Linux 机器的中位数：[1]

| 方式 | 时间 | 测试次数 |
| --- | ---: | ---: |
| git：变基、测试，main 移动则重试 | 20.8 s | 210 |
| git：加锁逐个进行 | 20.7 s | 20 |
| Jujutsu：加锁逐个进行 | 21.6 s | 20 |
| `fit land --verify` | 2.3 s | 2 |

基准说明补充了几点：参与的“智能体”是脚本；测试套件只是休眠；GitHub 的合并队列等同样能合并测试改动的方案没有纳入测量。单个智能体时 fit 慢 0.1 到 0.2 秒，因为它为测试建立干净检出。失败的改动越多，优势越小；在 20 个改动中有 2 个失败的场景里，Linux 上 fit 为 13.0 秒，加锁逐个进行的 git 为 20.8 秒。[3]

## 适合谁

适合在同一个仓库里同时运行多个编程智能体，或者让一个智能体长时间无人值守工作的开发者。README 中一段由参与开发的 Claude 撰写的使用感受也给出了类似判断：多个智能体共享仓库，或一个智能体长时间无人监督时会选择 fit；单个智能体做一处小改动时，git 就能完成任务，fit 的优势主要在 `undo`。这段文字同时声明作者并非中立评审者。[1]

项目把自己和两个相关工具做了区分：Jujutsu 是成熟得多的 git 兼容版本控制系统，带自动快照和操作日志；GitButler 处理同一目录中的并行分支。fit 的范围更窄，是给多个智能体共享一个仓库用的小型命令行。[1]

## 限制与成熟度

- **早期阶段。** 命令和 JSON 输出在 1.0 前可能变化。项目历史很短，star 数很少。[1][2]
- **平台。** 安装说明只列出 macOS 和 glibc 2.35 及以上的 Linux，没有提到 Windows。[1]
- **子模块。** 子模块内部的改动不会被捕获，`land --verify` 也不会为测试拉取子模块。[1]
- **特殊仓库。** 使用 `git clone --filter` 的部分克隆会报 `partial_clone`，git 的 split index 会报 `split_index`，两种情况下 fit 都不做改动。[1]
- **忽略文件与密钥。** 被 git 忽略的文件不会进入检查点，`drop` 会删除它们。检查点和保存会包含所有未被忽略的文件，README 提醒把密钥加入忽略规则。保存和检查点从不删除，`.git` 会随之增大。[1]
- **推送。** 普通 `git push` 不会发送 `refs/fit/`，`git push --mirror` 会发送。[1]
- **钩子。** `land` 会运行 `pre-commit`、`prepare-commit-msg` 和 `commit-msg`；0.7.0 及更早版本从不运行它们。`checkpoint` 也不运行钩子。[1]
- **未测试的落地。** 不带测试的 `fit land` 和 `git commit` 仍会在未测试的情况下移动分支。[1]
- **代码托管。** GitHub 相关命令支持 GitHub 和 GitHub Enterprise；其他代码托管平台不支持 `pr` 等命令，`branch`、`push`、`pull` 可用于所有平台。[1]
- 以上描述来自 README 和基准说明，没有在本机安装运行。

## 持续验证

- 1.0 之前命令和 JSON 输出的兼容性变化。
- 是否增加 Windows 支持。
- 后续版本在真实智能体、真实测试套件下的表现。

## 来源

1. [GitHub：akacolf/fit README](https://github.com/akacolf/fit)，2026-12-28 读取。
2. GitHub 仓库信息与发布列表：star 数、许可证、创建时间和最新版本 v0.11.0，2026-12-28 读取。
3. [GitHub：akacolf/fit bench/README.md](https://github.com/akacolf/fit/blob/main/bench/README.md)，2026-12-28 读取。