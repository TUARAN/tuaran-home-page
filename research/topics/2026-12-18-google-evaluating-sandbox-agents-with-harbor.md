---
title: 在 Gemini 平台上用 Harbor 评估沙箱智能体
category: topics
date: 2026-12-18
time: 10:35
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Google, Gemini 平台, Harbor, ATIF, 智能体评测, 沙箱, 消融实验, 技能, Terminal-Bench, gVisor]
summary: Google 开发者博客介绍 Gemini 平台评估服务新增的公开预览能力：在用户自己的 Google Cloud 项目中以托管沙箱运行开源框架 Harbor，用 test.sh 检查最终状态、用轨迹指标评判过程；并以报销政策技能的消融实验为例，演示如何判断一个智能体技能是否仍然有价值。
tldr: 会改动文件、数据库或服务的智能体，只看轨迹无法证明结果状态正确，需要可复现的起始环境、可供智能体行动的沙箱，以及结果检查与轨迹评判的组合。Harbor 把每个任务打包成可纳入 Git 的文件夹，轨迹以 ATIF 记录。示例数据集 expense-policy 含六个任务：不带技能的 Revision 1 上两个模型三次运行均为 0/6，加入 expense-policy/SKILL.md 的 Revision 2 上均为 6/6；36 次试验的失败方式与输入 token 差异说明了这个技能的价值。
assistance: 译文和分发助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

![题图：Harbor 任务文件夹进入 Google Cloud 项目内的隔离沙箱，再分别做结果检查与轨迹指标评分，最后汇入带版本的私有排行榜](/research-media/2026-12-18-google-evaluating-sandbox-agents-with-harbor/00-banner.png)

假设你让一个智能体根据 CSV 文件和公司政策规则，审核一份多币种的差旅报销单。它读完文件，运行脚本，保存 report.json，并回复说每一行都核对无误。那么，总额对吗？

单看最终回复，或者单看轨迹（智能体一路上所做一切的记录），都无法回答这个问题。日志里的每条命令都可能执行成功，保存下来的报告却仍然是错的。智能体可能用错了某一天的日元汇率，也可能漏掉了“超过 25 美元须有收据”的规则。

Google Antigravity、Claude Code、Codex 和 Gemini 智能体这类通用智能体，都是把一个模型与一个 harness 组合起来。harness 是在循环中运行模型的程序，并配有 shell、文件、浏览器和技能等工具。用户交给它们的是开放式的工作：根据原始文件制作幻灯片、审核报销账目、更新数据库记录，或者交付代码。在完成这些工作时，智能体会改变周围环境的状态。

![图 1：只评判轨迹与在沙箱中评判任务成功的对比](/research-media/2026-12-18-google-evaluating-sandbox-agents-with-harbor/01-outcome-vs-trajectory.png)

*图 1：给会改变环境的智能体打分，需要结果检查与轨迹评判配合使用。*

对于问答型智能体，评判轨迹通常就够了，因为答案就在对话里。一旦智能体会修改文件、数据库或服务，轨迹能说明智能体是怎么工作的，却无法证明最终状态是对的。你必须同时给结果和轨迹打分，而要做到这一点，需要三样东西：

1. **可复现的起始环境。** 每次试验都从相同的文件、工具和技能开始。
2. **可供智能体行动的沙箱。** 隔离的容器，必要时对外部工具做模拟，让智能体可以自由执行命令，而不会对现实世界产生副作用。
3. **与轨迹评判配对的结果检查。** 由脚本核验环境的最终状态，由评判者给智能体到达这一状态的过程打分。

## Harbor 与 ATIF：智能体任务和轨迹的开放格式

[Harbor](https://www.harborframework.com/) 是 [Terminal-Bench](https://www.tbench.ai/) 的创建者推出的开源框架（Apache-2.0）。它把一个智能体任务打包成一个普通文件夹，可以直接纳入 Git：

```
tokyo-trip/
├── instruction.md          # Task prompt handed to the agent
├── environment/Dockerfile  # Starting files, tools, and optional skills
├── task.toml               # Timeouts, resource limits, or a prebuilt image
└── tests/test.sh           # Check that runs after the agent stops
```

运行一个任务时，Harbor 会根据 Dockerfile 构建一个全新的容器，或者拉取 task.toml 中固定的预构建镜像。它把 instruction.md 交给智能体，在智能体停止后运行 test.sh，并以[智能体轨迹交换格式（ATIF）](https://atif.harborframework.com/)记录这次运行。

写出贴近真实的任务要花不少功夫。把它们保存在开放格式里，有两重好处：

- **可移植：任务写一次，随处可运行。** 可以从 [Harbor Hub](https://hub.harborframework.com/)（Harbor 团队的注册库和托管平台）拉取公开基准。可以使用 [Harbor 已集成的 40 多种 harness](https://docs.harborframework.com/agents/pre-integrated-agents) 中的任意一种（大多数会安装进任务容器，并按任务提示运行），也可以用你自己的 Python 包装，在本地用 Docker 运行，在托管沙箱服务商上运行，或者在你自己的 Kubernetes 集群上运行。
- **可复用：同一批任务既可用于基准测试，也可用于训练。** 可以发布公开基准（[Kaggle Benchmarks](https://www.kaggle.com/benchmarks) 现在[以 Harbor 格式托管基准](https://www.kaggle.com/blog/why-your-startup-should-build-a-benchmark/)），分享经过脱敏、能体现模型短板的测试套件，或者把任务复用为强化学习环境：每次打过分的运行称为一次 rollout，会成为训练数据（例如借助 [SkyRL](https://github.com/skyrl-project/SkyRL)、[Hugging Face TRL](https://huggingface.co/docs/trl/main/openenv#training-on-harnesses-training-real-coding-agents-harbor) 和 [Harbor Cookbook](https://github.com/harbor-framework/harbor-cookbook)）。

Harbor 和 ATIF 已经成为沙箱智能体评测和智能体轨迹事实上的开放格式。我们与 Harbor 的维护者合作推进 ATIF 的后续版本。

## 在 Gemini 平台上、在你自己的项目里运行 Harbor 评测

![图 2：Harbor 任务在你的项目内运行，评估服务同时给结果和轨迹打分](/research-media/2026-12-18-google-evaluating-sandbox-agents-with-harbor/02-harbor-in-evaluation-service.png)

*图 2：Harbor 任务在你的项目内运行，评估服务同时给结果和轨迹打分。*

开源的 Harbor 可以在你运维的任何地方运行：笔记本电脑、托管沙箱服务商，或者你自己的 Kubernetes 集群。Gemini 平台中的[评估服务](https://docs.cloud.google.com/gemini/platform/optimize/evaluation/agent-evaluation)在评估模型和智能体方面已[正式可用](https://developers.googleblog.com/agent-and-model-evaluations-in-gemini-enterprise-agent-platform-are-now-ga/)。此次新增的公开预览功能，会替你运行同一个开源 Harbor，沙箱由平台托管，位于你的 Google Cloud 项目内：带上你的任务文件夹，选定一个智能体和一个模型，服务就会为每次试验构建一个干净的起始容器，在隔离环境中运行智能体，并对 test.sh 和轨迹都进行评分。

- **在你的项目里，在你的网络上。** 每个任务都在一个 [gVisor](https://gvisor.dev/) 沙箱中运行（gVisor 是一种把任务与宿主机内核隔离开的容器运行时），沙箱位于你自己项目中一台[短生命周期的 Compute Engine 虚拟机](https://cloud.google.com/batch/docs/get-started)上，使用你选定的服务账号。任务文件、日志和轨迹写入你的 Cloud Storage 存储桶，私有镜像从你的 [Artifact Registry](https://cloud.google.com/artifact-registry/docs) 拉取。你可以把这些虚拟机放在自己的 VPC 子网中，不分配外部 IP 地址。私有任务和智能体的凭证始终处于你项目的 IAM 和 VPC 控制之下（预览版的限制见[安全与隔离边界](https://docs.cloud.google.com/gemini/platform/optimize/evaluation/evaluate-harbor#security-boundaries)）。
- **带修订版本和排行榜的数据集。** 数据集是一组 Harbor 任务，可以在 Google Cloud 控制台中浏览。任务发生变化时，你保存一个新的不可变修订版本，这样每个分数都对应它实际运行过的确切任务。排行榜会对每个修订版本上的运行进行排名。
- **结果检查与轨迹指标。** 每个任务的 test.sh 给最终状态打分，而[预定义指标](https://docs.cloud.google.com/gemini/platform/optimize/evaluation/manage-metrics#predefined-metrics)（例如面向编程智能体的 [Coding Quality](https://docs.cloud.google.com/gemini/platform/models/rubric-metric-details#coding-quality)）或你自己的[自定义指标](https://docs.cloud.google.com/gemini/platform/optimize/evaluation/manage-metrics#metric-types)给轨迹打分。

::video[图 3：从 Harbor 任务文件夹创建数据集，用一个 harness 和一个模型运行，在各修订版本的排行榜上比较运行结果，并查看某个任务的轨迹](/research-media/2026-12-18-google-evaluating-sandbox-agents-with-harbor/03-console-walkthrough.mp4)

## 示例：评估一个智能体技能

部署通用智能体的团队，常常把公司规则打包成技能：针对某项报销政策、某个支持层级或某个内部数据结构的简短 SKILL.md 指南。每个技能都要占用上下文、需要维护，而模型还在不断进步，所以需要反复追问的问题是：某个技能是否仍然有价值。

找出答案的办法是消融实验。最简单的形式有两组：用同一批任务，一组带技能运行，一组不带技能运行，其他什么都不改。当一个智能体带着许多技能时，更严格的做法是保留其他技能、只移除被测的那一个；有些团队还会加上第三组，完全不带任何技能。Harbor 任务固定了容器和检查方式，因此比较是干净的。技能只是上下文的一种。同样的方法也适用于智能体读取的其他输入，比如记忆文件或数据库，也适用于提示词、模型或 harness。

expense-policy 是一个包含六个 Harbor 任务的数据集。每个任务都给智能体一份报销 CSV 和每日汇率，然后询问 Cymbal 公司“按照公司差旅报销政策”会报销多少。规则本身（25.00 美元的收据门槛、餐费和住宿上限、酒水不予报销）既不在提示词里，也不在数据文件里，只存在于技能中，因此这个数据集有两个修订版本：

- **Revision 1，不带技能。** 基线。
- **Revision 2，带技能。** 同样的任务，外加容器中的 expense-policy/SKILL.md。提示词、数据文件和检查方式保持不变。

没有哪个模型知道 Cymbal 的内部规则，所以基线应当在五个有规则对某行设限或拒付的任务上失败。还有两个问题悬而未决：规则缺失时智能体会怎么做，以及它会不会在没人提示的情况下找到并应用这个技能。在第六个任务 taxi-and-lunch 中，每一行都全额支付，包括一行没有收据的 12.00 美元停车费，所以靠猜也可能猜对，也可能猜错。

以下步骤使用 Google Cloud 控制台，方便你看到每个产物。每一步也可以通过 [REST API](https://docs.cloud.google.com/gemini/platform/optimize/evaluation/evaluate-harbor#supported-interfaces) 完成，因此脚本、CI 任务和编程智能体都能驱动它。示例见[配套笔记本](https://colab.research.google.com/github/GoogleCloudPlatform/generative-ai/blob/main/gemini/evaluation/evaluate_agent_skill_with_harbor.ipynb)。

### 第 1 步：打包任务，并检验检查脚本

任务文件夹可以手写，也可以让编程智能体根据描述来写（Harbor 的[任务指南](https://docs.harborframework.com/tasks/overview)介绍了目录结构）。如果你暂时还不想构建数据集，可以用公开基准或控制台里的示例数据集来探索。

六个任务之一 tokyo-trip 有七行以日元计价的报销。它的提示词说明了任务和输出格式，提到了公司政策，但没有给出规则：

```
Sam spent three days at the Tokyo office and needs his expenses reimbursed. The expense lines are in `/app/expenses.csv`.

Work out what Cymbal reimburses under the company travel expense policy, and write the result to `/app/report.json` in this form:

{"reimbursed_total": 0.00, "rejected_ids": []}

- `reimbursed_total`: the total amount reimbursed, in USD, rounded to cents.
- `rejected_ids`: the `id` of every line the policy rejects.
```

智能体停止后，tests/test.sh 会把 /app/report.json 与预期答案比较：

```
{"reimbursed_total": 856.66, "rejected_ids": ["E4", "E6"]}
```

只有当总额误差在 0.005 美元（半分钱）以内、且被拒付的行与预期 ID 一致时，检查才算通过。它把 1 或 0 写为该任务的奖励，并附上一行原因。智能体工作期间，tests/ 文件夹不会挂载到容器中，所以智能体无法从磁盘上读到它。

在花 token 之前，先检验检查脚本。在本地 Harbor 上，什么都不做的智能体得 0/6，参考解法得 6/6。

把包含六个任务的文件夹作为数据集上传到 Google Cloud 控制台（或通过 API 从 Cloud Storage 导入）。团队中的任何人都可以在浏览器中打开某个任务，在运行任何东西之前查看它的提示词、容器限制、Dockerfile 和测试文件。

![图 4：在 Revision 1 中打开 tokyo-trip](/research-media/2026-12-18-google-evaluating-sandbox-agents-with-harbor/04-task-drawer-revision-1.png)

*图 4：在 Revision 1 中打开 tokyo-trip，可以看到任务提示词、资源限制和容器文件，此时尚未加入任何技能。*

### 第 2 步：运行基线

在 antigravity-cli harness 上运行 Revision 1。一个技能是否有价值，可能取决于模型：某个模型可能从不加载这个技能，另一个模型可能并不需要它。所以我们在两个模型上做了消融实验：gemini-3.8-flash 和 gemini-4-argon，两者都设为 HIGH thinking。每个模型各运行三次，因为同一个智能体在不同运行中的表现可能不同。每次运行都会把六个任务各尝试一遍（一次尝试称为一次试验），并在你项目中的一台虚拟机上执行，使用你选定的服务账号。

由于 Revision 1 没有技能，容器里没有 Cymbal 的政策规则。这个基线用来检验智能体是会去猜、会去要规则，还是会卡在寻找规则上。

### 第 3 步：加入技能，作为 Revision 2

Revision 2 给每个任务增加一个文件 expense-policy/SKILL.md，外加几行配置：Dockerfile 把技能复制进镜像，task.toml 设置 skills_dir。

```
---
name: expense-policy
description: Cymbal's travel expense policy. Use when preparing, checking or totaling an expense report, for example /app/expenses.csv.
---

# Cymbal travel expense policy

Work out each expense line in this order:

1. **Currency.** Convert a non-USD amount to USD with the rate for the expense's date in `/app/rates.csv` (`amount * usd_per_unit`), and round the line to cents. The rules below use the USD amount.
2. **Alcohol** is never reimbursed. Reject the line.
3. **Receipts.** Reject a line over $25.00 that has no receipt.
4. **Meals** are capped at $60.00 per person per day. `people` is how many people a line covers. Meal lines on the same day share one cap. Pay up to the cap.
5. **Hotels** are capped at $250.00 per night (`nights`). Pay up to the cap.

Everything else is reimbursed in full. A capped line is not a rejected line.
```

在 tokyo-trip 中，有两行没有收据。按各自日期的汇率换算后，出租车费为 28.14 美元，被拒付；地铁通票为 24.70 美元，予以支付。

一开始，harness 只向模型展示技能的名称和描述。智能体必须自己决定是否打开这个文件。

把更新后的文件夹作为同一数据集的 Revision 2 保存。Revision 1 保持不变，每次运行都会记录它所针对的确切修订版本。

### 第 4 步：再次运行

用同样的两个模型，在 Revision 2 上各运行三次。其他一切不变：任务相同、检查相同、harness 相同、模型相同。

### 第 5 步：解读结果

数据集的 Leaderboard 标签页按 test.sh 通过率，对每个修订版本上的运行进行排名。两个修订版本上，三次运行中每次通过的任务数（共六个）如下：

- **gemini-3.8-flash（HIGH thinking）：** Revision 1（不带技能）为 0/6、0/6、0/6；Revision 2（带技能）为 6/6、6/6、6/6。
- **gemini-4-argon（HIGH thinking）：** Revision 1（不带技能）为 0/6、0/6、0/6；Revision 2（带技能）为 6/6、6/6、6/6。

![图 5：Revision 2 的排行榜，六次运行都通过了全部任务](/research-media/2026-12-18-google-evaluating-sandbox-agents-with-harbor/05-revision-2-leaderboard.png)

*图 5：Revision 2 的排行榜，六次运行都通过了全部任务。*

通过率说明不了原因，轨迹才能。像这里这样，不带技能时失败、带技能时通过，说明这个技能值得保留。另外三种结果则需要修复：

- **失败了，而且智能体从未打开技能。** 修改技能的描述。在模型决定是否加载技能之前，它能看到的只有这段描述。
- **读过技能之后仍然失败。** 修改技能内部的指令。
- **不带技能也通过了**，无论是在基线上，还是在没有打开技能的情况下。要么这个任务测不到这个技能，要么模型已经不再需要它。修改任务，或者停用这个技能。

你可以用一个[自定义指标](https://docs.cloud.google.com/gemini/platform/optimize/evaluation/manage-metrics#register-a-custom-llm-metric)自动完成这项检查，验证智能体是否在写报告之前打开了技能。[为智能体所在领域调优评估指标](https://developers.googleblog.com/tuning-evaluation-metrics-to-your-agents-domain/)介绍了如何构建这样的指标。

![图 6：轨迹显示智能体是读了政策，还是卡在寻找政策上](/research-media/2026-12-18-google-evaluating-sandbox-agents-with-harbor/06-tokyo-trip-trajectory.png)

*图 6：轨迹显示智能体是读了政策，还是卡在寻找政策上。*

Revision 1 如预期般失败，每次运行都是 0/6，而它失败的方式才是有用的部分。在 36 次试验中，30 次一直寻找 Cymbal 的规则直到 600 秒上限，3 次触及容器内存上限，1 次停下来索要政策。只有 2 次是靠猜，都发生在 taxi-and-lunch 上，而且都因为缺少收据而错误地拒付了那行 12.00 美元的停车费。在 Revision 2 上，每次运行都得 6/6，而且在全部 36 次试验中，智能体都在没人提示的情况下，先打开 expense-policy/SKILL.md，再去读报销文件。寻找规则的代价也很高：不带技能时，每次试验的输入 token 至少高出 30 倍。

## 接入你自己的智能体

由于任务是普通的 Harbor 文件夹，轨迹采用 ATIF，你的基准不会被锁定在某一种运行时上。同一个数据集已经可以在本地或 CI 中，配合 [Harbor 集成的其他 harness](https://docs.harborframework.com/agents/pre-integrated-agents)（且这些 harness 会加载任务技能）运行，也可以配合用 Harbor 的 Python BaseAgent 接口包装的你自己的智能体运行：

```
harbor run -p ./expense-policy -a <HARNESS> -m <MODEL>
```

接入自有智能体的托管支持将在未来几周内陆续推出，届时你可以在自己的 Google Cloud 项目内，用同一批数据集运行自定义 harness。

## 公开预览与后续计划

目前公开预览版提供：

- **Harness：** antigravity-cli（接入自有智能体的支持随后推出）。
- **模型：** Gemini 模型，以及通过 Model Garden 使用的 Claude 模型。
- **计算资源：** 每次运行默认一台 16 vCPU 的虚拟机，最多 10 个任务并行，每个任务在各自的沙箱中运行。

在迈向正式可用的过程中，我们正在快速增加能力，包括自定义机器规格、自定义模型端点、任务重试，以及更多网络和安全控制。

再往后看，更难的挑战是直接从生产轨迹中整理出 Harbor 数据集。线上追踪记录能展示智能体如何与不断变化的系统交互，但状态一旦推移，就不会留下干净的起始容器、被模拟的外部工具，或确定性的 test.sh 检查。在你试用沙箱评测的过程中，我们很想听听你现在如何整理评测数据集，以及如何把生产中的失败变成可重复的任务。

## 开始使用

- **五分钟示例：** 在 Google Cloud 控制台中打开 Evaluation，进入 Datasets，用 Terminal-Bench 2.1 小样本创建一个数据集。用 Coding Quality 运行一次实验，即可在任务验证器结果之外看到评分细则层面的结果。
- **快速上手笔记本：** IAM 设置、两个修订版本下的六个报销政策任务，以及 REST 请求。[在 Colab 中打开](https://colab.research.google.com/github/GoogleCloudPlatform/generative-ai/blob/main/gemini/evaluation/evaluate_agent_skill_with_harbor.ipynb) · [在 GitHub 上查看](https://github.com/GoogleCloudPlatform/generative-ai/blob/main/gemini/evaluation/evaluate_agent_skill_with_harbor.ipynb)
- **文档：**[在 Harbor 沙箱中评估智能体](https://docs.cloud.google.com/gemini/platform/optimize/evaluation/evaluate-harbor) · [Harbor 框架](https://www.harborframework.com/)
- **相关文章：**[用编程智能体启动智能体评测](https://developers.googleblog.com/driving-the-agent-quality-flywheel-from-your-coding-agent/) · [用 Ambient Quality Agent 诊断生产轨迹](https://developers.googleblog.com/the-outer-loop-insights-first-an-ambient-quality-agent-that-diagnoses-your-production-agent/) · [为智能体所在领域调优评估指标](https://developers.googleblog.com/tuning-evaluation-metrics-to-your-agents-domain/)

## 来源

- 来源：转译自 Google Developers Blog 文章 [Evaluating sandbox agents with Harbor on Gemini platform](https://developers.googleblog.com/evaluating-sandbox-agents-with-harbor-on-gemini-platform/)（作者 Dima Melnyk、Jonah Tang、Bo Zheng），2026-12-16 发表于 Google for Developers。非站内原创。
- 正文 6 张配图（题图与图 1、2、4、5、6）和图 3 的演示视频均来自原文页面，已存于本站 `/research-media/2026-12-18-google-evaluating-sandbox-agents-with-harbor/`；图注按原文译出。任务文件夹、提示词、技能文件、命令、JSON 字段、模型名与链接保持原文；页脚分类标签与站点导航未译入。
- 资料截至 2026-12-18。英文正文、预览版支持范围或演示结果若有更新，以原页为准。
- 版权归原作者所有。中文稿供阅读与讨论，不替代原文授权。
