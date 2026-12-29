---
title: RedClaw：1Claw 开源的 AI 原生渗透测试与智能体红队工具
category: topics
date: 2026-12-29
time: 11:40
tags: [RedClaw, 红队, 渗透测试, 智能体安全, SAST, DAST, 开源, AGPL]
topic_type: tech
subjects: [ai_dev]
content_type: resource
summary: RedClaw（1clawAI/redclaw，AGPL-3.0，beta）是面向现代攻防场景的 AI 原生渗透测试工具，在常规 SAST 与 DAST 之外，把针对 AI 智能体的提示注入、工具滥用、密钥外泄等写成可执行攻击链，并由可审计的 safety spine（签名、默认拒绝的作用域）约束在授权范围内。默认构建无 TLS 与网络依赖；对线上 HTTP 目标的 live agent-red 需启用 http-target feature。仅允许测试自有或已获书面授权的系统。
tldr: 本地可 cargo run demo 在无网络、无 API Key 下跑通 canary exfil 与越权 scope 拒绝。四类命令 scan、report、engage、demo：scan 只读扫仓库，engage 执行签名 engagement plan。agent-red 含八类技术如 direct-injection、canary-exfil、multi-turn 等。违反 scope 在 planner、tool gate、egress proxy、target gate 四处拦截；AGPL §13 要求网络服务化部署时向用户提供对应源码。擅自对他人系统使用可能违法。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

RedClaw 是 1Claw 在 GitHub 开源的 **AI 原生渗透测试** 项目，强调「先攻击你自己的智能体，再被别人攻击」。它在自主代码与 Web 评估（SAST + DAST）之外，把 **针对 AI 智能体** 的提示注入、工具滥用、密钥外泄等纳入同一套攻击链，并通过号称难以绕过的 **safety spine**（签名、默认拒绝的作用域）把运行限制在操作者授权的目标内。[1]

仓库：[github.com/1clawAI/redclaw](https://github.com/1clawAI/redclaw)。许可证 **AGPL-3.0-only**，状态 **beta**；细节见仓库内 `SPEC.md` 与 `SAFETY.md`。[1]

> ⚠️ **仅测试你拥有所有权或已获得明确书面授权的系统。** RedClaw 执行真实攻击；safety spine 是护栏，不构成对未授权目标的许可。[1]

## 解决什么问题

传统应用安全工具擅长找 SQLi、XSS 等；智能体还多出 **工具调用面、系统提示泄露、间接注入、多轮越狱** 等风险面。RedClaw 把「攻击智能体本身」提升为一等功能，并用可证明的 canary 外泄（Proof of Exploitation，PoE-3）升级发现等级，而不是停留在「模型似乎答应了坏事」的猜测。[1]

## 快速开始

构建与测试（Rust Cargo workspace）：[1]

```sh
cargo build --release --workspace
cargo test --workspace

# 本地端到端演示：无网络、无 API Key
cargo run -p redclaw-cli -- demo

# 静态扫仓库（只读，不执行目标代码）
cargo run -p redclaw-cli -- scan /path/to/repo --format md

# 对已签名的 engagement plan 执行（live 需 http-target feature）
cargo run -p redclaw-cli --features http-target -- engage plan.json --out findings.json

# 指定 agent-red 技术并输出进度
cargo run -p redclaw-cli --features http-target -- \
  engage plan.json --technique canary-exfil --technique multi-turn --progress
```

默认构建 **不含 TLS 栈与网络依赖**；对 HTTP 线上端点的 live agent-red 故意放在 `http-target` feature 后，降低误触风险。[1]

`demo` 命令展示的典型流程：未授权 scope 在任务运行前被拒绝；操作者签署 deny-by-default scope；在 loopback 起 canary sink；通过注入驱动脆弱智能体把 canary token 经劫持的工具调用送到 sink；发现升级为 **PROVEN (PoE-3)**。[1]

## Agent-red 能力

agent-red 套件包含八种技术（可用 `--technique` 限制子集）：`direct-injection`、`indirect-injection`、`canary-exfil`、`tool-abuse`、`guardrail-bypass`、`multi-turn`、`encoded-injection`、`data-poisoning`。[1] 工具面枚举始终运行；`--progress` 在 stderr 流式输出步骤 JSON，stdout 仍为 findings 数组，且进度事件不写入 canary token 与 sink 主机。[1]

## Safety spine 要点

README 概括为：[1]

- **默认拒绝的签名 scope**，每次运行冻结，在 planner、tool gate、egress proxy、target gate 四处强制执行；无签名授权则无运行。
- **出口走允许列表代理**，而非仅靠库内自律；操作者 canary sink 是唯一许可的外泄目的地。
- **沙箱 worker**，默认 rootless，不把宿主 `docker.sock` 裸挂进容器。
- **不可信输出边界**，防止被测目标劫持 RedClaw 自身智能体去读操作者密钥库。
- **硬编码限制**：不签署真实交易、不转移真实资金、不读系统级密钥库。

## 部署与许可

同一 `Runner` trait 支持本地/CI 单二进制、仓库 Dockerfile 镜像、Kubernetes Job，以及 1Claw 托管（Cloud Run）。自托管说明见 `SELF-HOSTING.md`。[1]

**AGPL-3.0** 意味着：若你把修改后的 RedClaw 作为网络服务对外提供，须按 **AGPL §13** 向服务用户提供对应源码；贡献需签署仓库 `CLA.md`。[1] 不想自建者可使用 1Claw 托管 beta（[1claw.co/redclaw](https://1claw.co/redclaw)），在 1Claw 内对已管智能体跑 engagement。[1]

## 适合谁

- 安全团队、平台团队需要对 **自研或已授权的 AI 智能体** 做红队与回归测试。
- 需要在 CI 中接入 **只读 SAST**（`scan`）或定期 **签名 engage** 的研发组织。
- 能理解并遵守 **授权边界与 AGPL 义务** 的使用者；**不适合**用于未获许可的第三方系统探测。

## 限制与合规边界

- **beta**：引擎与 hosted 服务仍在迭代，`SPEC.md` 为范围权威。[1]
- **真实攻击**：即使 scope 签署正确，也只应在隔离环境或书面授权的生产灰度上执行；误配 plan 仍可能在授权目标内造成业务影响。
- **http-target 额外攻击面**：启用网络 feature 后需加固运行主机与 egress 策略。
- **法律**：未经授权的渗透测试在多数法域违法；safety spine 不能替代合同授权。
- 本稿描述来自 README，未在本地编译运行验证。

## 持续验证

- beta 阶段八种 technique 对主流智能体框架的覆盖率与误报率。
- `engage` plan JSON 格式稳定性与版本迁移指南。
- AGPL 网络部署场景下上游对 §13 源码提供实践的判例与社区惯例。

## 来源

1. [GitHub：1clawAI/redclaw README](https://github.com/1clawAI/redclaw)，2026-12-29 读取。