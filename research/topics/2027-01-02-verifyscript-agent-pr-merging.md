---
title: "VerifyScript 怎样每小时合并几十个智能体提交的 PR，同时保持主干正常"
category: topics
date: 2027-01-02
time: 10:23
author: TUARAN
tags: ["VerifyScript","CI","AI 智能体","GitHub Actions","代码合并"]
topic_type: tech
subjects: [ai_dev]
content_type: archive
summary: "VerifyScript 把智能体的大量代码修改先按相关问题分组合并，再进入允许失败的 next 分支测试；只有通过检查的提交才会推进到 main。"
tldr: "完整 CI 需要 20 分钟，逐个合并每小时只能处理 3 个 PR。分组合并后继续向前修复，模拟中每 10 个 PR 一组可持续处理每小时 50 个 PR。流量较低时，单独使用 next 更快。"
assistance: 生文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

圣诞节假期里，我做了一个 [VerifyScript](https://verifyscript.org)，想试试以智能体为主来开发软件会是什么样。它检查 JavaScript 和 TypeScript 中用 JSDoc 写下的约定，也就是代码注释里规定的输入和输出条件。它使用形式化验证，不运行代码，直接寻找会违反这些约定的输入。

[![VerifyScript](/research-media/2027-01-02-verifyscript-agent-pr-merging/verifyscript-logo.svg)](https://verifyscript.org)

验证工具如果在不该通过的时候说“验证通过”，比没有验证工具还糟糕。所以我的测试做得很全面，完整跑一轮持续集成检查（CI），即使同时开 12 个运行环境，也要 20 分钟。

这后来成了瓶颈。智能体每小时会提交几十个拉取请求（PR，也就是请求把一组修改合并进项目的提案）。通常的做法是让一个 PR 同步最新的 `main`，等检查跑完，再合并。按每轮 20 分钟算，一小时只能合并 3 个 PR，队伍越排越长。运行环境也堵了：任何一个未合并的 PR 只要有新推送，就会启动一轮使用十几个运行环境的检查，新任务要等一个多小时才能开始。

## 我的做法

```
草稿 PR ──► integration/<topic> ──► next ──► main
不跑 CI      CI、修复                CI、修复   仅快进合并
```

1. **把问题分批。** 我按涉及的代码部分给未关闭的问题分类，大约每 8 个一批，每批交给一个智能体。
2. **每个问题对应一个草稿 PR。** CI 不检查草稿，智能体只运行与自己改动有关的测试。
3. **把一批修改合成一组。** 智能体把自己的 PR 合并到一个 `integration/` 分支，再把这个分支作为一个 PR 提交。只跑一次 CI，就能检查整组修改，发现的问题由这个智能体修复。
4. **把整组修改合入 `next`。** CI 检查 `next` 的最新提交。如果失败，就由一个智能体往最新版本上推送修复。
5. **让 `main` 向前推进。** `next` 上每个通过 CI 的提交，都会成为新的 `main`。这里用的是快进合并，也就是让 `main` 直接指向已经测试过的后续提交。

整个过程只需要一个 GitHub Actions 工作流来自动化。不用回退代码，也不用二分查找出错的提交。

## 为什么这样可行

**`main` 只会移到已经通过检查的提交。** 如果每个 PR 都要和最新的 `main` 一起测试，每跑一轮 CI 就只能合并一个。让 `main` 直接前进到 `next` 上测试过的提交，一轮 CI 就能带入任意多个 PR，而 `main` 上依然不会出现未经测试的提交。这一点很重要，因为每个智能体都从 `main` 创建分支。如果起点的代码就是坏的，智能体这一整轮工作就白费了。

**`next` 允许检查失败。** 单独检查都没问题的 PR，放在一起仍可能互相冲突，总得找个地方让这些问题暴露出来。没有人从 `next` 创建分支，所以可以在这里暴露。这个思路和名字来自 Linux 内核的 [linux-next](https://lists.openwall.net/linux-kernel/2025/12/16/95)。

**出错后继续向前修。** 修复只需要针对失败的测试。回退则得先弄清楚，刚刚合入的十个 PR 里该撤掉哪一个，而一次失败的检查并不会告诉你答案。

**分组能在问题进入 `next` 之前拦住它们。** `next` 一旦失败，后面所有修改都会被堵住；某一组失败，只影响它自己。修改相关代码的 PR 最容易互相影响，所以这些 PR 放进同一组，由同一个智能体编写。遇到冲突时，冲突两边的代码都是它自己写的。我最初的做法是先让不同智能体分别写 PR，再把它们分组，效果比较差，因为负责分组的智能体得处理自己没写过的代码之间的冲突。

**分组还能节省 CI。** 八个 PR 合成一组，只需跑一次。一个个检查就要跑八次，而且每次推送还得再加一次。

## 模拟数据

改用这套方法之前，我模拟了它和其他几种方案。假设每轮 CI 需要 20 分钟，所有修改（包括修复）第一次跑 CI 时有一半会失败，两个同时编写的 PR 有 5% 的概率互相影响。

| 方法 | 每小时最多可持续处理的 PR 数 | 每小时 16 个 PR 时的平均等待时间（小时） | 每 20 分钟的 CI 运行次数 |
| --- | --- | --- | --- |
| 一次一个 PR 合入 `main` | 3 | 跟不上 | 1 |
| 使用 `next`，回退出错的 PR | 5 | 跟不上 | 2 次或更多 |
| 使用 `next`，失败期间不接收新 PR | 20 | 2.9 | 1 |
| 合并队列，并行运行 20 次 | 20 | 0.5 | 8 |
| 只用 `next`，向前修复 | 25 | 1.6 | 1 |
| **每 5 个一组，再进入 `next`** | **35** | **1.1** | **3** |
| **每 10 个一组，再进入 `next`** | **50** | **1.0** | **3** |

表中的等待时间，是从 PR 准备好到进入 `main` 的平均时长。

![不同负载下，从 PR 准备好到进入 main 的模拟等待时间。红色叉号表示该方法第一次无法跟上的负载。](/research-media/2027-01-02-verifyscript-agent-pr-merging/hours-behind.svg)

*不同负载下，从 PR 准备好到进入 main 的模拟等待时间。红色叉号表示该方法第一次无法跟上的负载。*

回退方案的结果让我很意外。我本来最喜欢这种方式，直到我算上找出该回退哪个修改的成本：要用二分法再跑三四轮 CI，而在此期间还会不断有新的 PR 合进来。Google 能大规模使用回退，是因为它专门为此建立了[定位问题提交的机制](https://hackthology.com/saferevert-when-can-breaking-changes-be-automatically-reverted.html)。

合并队列，也就是 [GitHub 的 merge queue](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue)，在每小时大约 20 个 PR 以内是最快的，但消耗的 CI 是好几倍。而且它要求仓库属于一个组织，我的仓库却在个人账户下。

分组会多跑一次 CI，所以一个 PR 最快也要等 40 分钟，原来最快是 20 分钟。每小时少于大约 12 个 PR 时，只用 `next` 更快。超过这个量，分组就更有优势：每小时 24 个 PR 时，只用 `next` 要等 8 小时，每 10 个一组只需等 1.3 小时。模拟中是按 PR 到达的先后顺序分组的，智能体如果把相关工作分在一起，应该会有更好的表现。

## 具体实现

给智能体定的规则写在 [CONTRIBUTING.md](https://github.com/bhouston/verifyscript/blob/main/CONTRIBUTING.md#how-a-change-reaches-main) 里：

1. 从 `main` 创建分支。
2. 以草稿形式向 `next` 提交 PR，绝不以 `main` 为目标分支。
3. CI 检查分组 PR 和标记为已就绪的 PR，不检查草稿。
4. 分组分支或 `next` 检查失败时，直接向该分支推送修复。不要回退，也不要把 `next` 合并进 PR 分支。

分组是推荐做法，并非强制要求。单个 PR 标记为已就绪后，也可以自己进入 `next`。智能体用下面的命令建立一组：

```bash
git checkout -b integration/array-contracts origin/main
for pr in 2377 2381 2390; do
  git fetch origin "pull/$pr/head"
  git merge --no-ff -m "Merge #$pr into integration/array-contracts" FETCH_HEAD
done
git push -u origin integration/array-contracts
gh pr create --base next --title "Group: array contracts" --body "Combines #2377, #2381 and #2390."
# once the group's checks are green
gh pr merge --merge
```

合并提交会把每个 PR 自己的提交原样带入 `next`，所以整组合入后，GitHub 会把那些单独的 PR 也标为已合并并关闭。

[CI 工作流](https://github.com/bhouston/verifyscript/blob/main/.github/workflows/ci.yml)需要改四个地方：

- 向 `next` 推送时运行，向 `main` 推送则不运行。新的推送会替换仍在等待的检查任务，因此 CI 始终只测试最新版本。
- 跳过草稿 PR。
- 检出 PR 自身的最新提交。GitHub 默认会先把 PR 合并到目标分支再测试，而这里的目标分支 `next` 本身可能就是失败的。
- 增加一个 `promote` 任务，用来推进 `main`：

```yaml
promote:
  if: github.event_name == 'push' && github.ref == 'refs/heads/next'
  needs: ci
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v7
      with:
        fetch-depth: 0
        ssh-key: ${{ secrets.PROMOTE_KEY }}
    - name: Fast-forward main to the tested commit
      run: |
        if git merge-base --is-ancestor "$GITHUB_SHA" origin/main; then
          exit 0
        fi
        git push origin "$GITHUB_SHA:refs/heads/main"
```

这里的推送没有使用 `--force`，所以只要不是快进，git 就会拒绝。`PROMOTE_KEY` 是一个部署密钥，`main` 上的规则会拒绝除此之外的所有推送。

## 你应该照搬吗？

如果每小时少于大约 12 个 PR，只用 `next` 和 `promote` 任务就行，不必分组。一个下午就能搭好，以后想加分组，也不用改动其他部分。

超过这个量，就加上分组。当 `main` 开始跟不上时，先把每组扩大，再考虑增加智能体。

## 来源

- 来源：转译自 Ben Houston 的 [How VerifyScript Merges Dozens of Agent PRs an Hour with a Green Main](https://ben3d.ca/blog/how-verifyscript-merges-dozens-of-agent-prs-an-hour)，发布于 2026-12-29。非站内原创。
- 原文正文中的 VerifyScript 标志和模拟结果图共 2 张，已收入站内 `public/research-media/2027-01-02-verifyscript-agent-pr-merging/`，并放在正文对应位置。文末相关文章缩略图未收录。
- 资料截至 2027-01-02。英文正文、图表或链接页面若有更新，以原页为准。
