---
title: St-skills：83 个纯 Python 3.12 标准库离线智能体技能库资源整理
category: topics
date: 2026-12-31
time: 13:10
tags: [St-skills, Agent Skills, Python, 离线, 开源]
topic_type: tech
subjects: [ai_dev]
content_type: resource
summary: St-skills（GitHub Stason1985/st-skills）收录 83 个面向 AI 智能体的 SKILL.md 与配套离线 Python 3.12 脚本，宣称无需 API 密钥与联网即可运行核心工作流。整理其安装方式（npm 包 @szhmi/st-skills、skills add）、九大技能块、代表技能、遥测与商业许可边界，供需要本地化办公自动化的开发者核对。
tldr: 适合希望在 Cursor、Claude Code、Codex 等环境扩展技能、又希望敏感数据不出机房的团队。局限包括：脚本能力受标准库限制、README 以俄语为主且含付费 Pro 打包、部分工作流仍依赖本机 ffmpeg 等外部二进制（如 ffmpeg-recipe 技能需本机 ffmpeg）。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

**St-skills** 是托管在 GitHub 的 **Agent Skills** 合集：[https://github.com/Stason1985/st-skills](https://github.com/Stason1985/st-skills)。每个技能包含 `SKILL.md` 指令、可选 `SKILL.en.md` 英文说明，以及 `scripts/` 下用 **Python 3.12 标准库** 实现的离线脚本；项目声明 **不需要 API Key、不调用付费外部 API**。[1]

- 源码：[https://github.com/Stason1985/st-skills](https://github.com/Stason1985/st-skills)
- npm 安装器：`@szhmi/st-skills`（README 示例版本 `0.11.0`）
- 许可：**MIT**（见仓库 `LICENSE`）

## 它是什么

仓库用 `skills.json` 维护 **83** 个技能的清单，并按 **9 个块（pack）** 分组，覆盖营销与内容、销售 outreach、网站质量审计、数据分析、财务计算、运营规划、智能体基础设施、文档内容、安全与风控等场景。[1]

典型目录结构（README 归纳）：[1]

```text
skills/<name>/SKILL.md          # 智能体可读指令
skills/<name>/SKILL.en.md       # 英文说明（部分技能）
skills/<name>/scripts/          # Python 3.12 离线脚本
skills/<name>/examples/         # 示例
skills.json                     # 83 技能清单
packs.json                      # 10 个块与打包信息
bin/st-skills.mjs               # npm 安装器入口
```

智能体读取 `SKILL.md` 后，按说明调用本地脚本完成 SEO 审计、PDF 报告、日志解析、预算表、PII 脱敏等任务，数据默认留在本机。

## 适合谁

- 在 **Cursor / Claude Code / Codex CLI / Gemini CLI** 中已使用 `skills add` 协议，希望快速扩充「可执行」技能库的开发者与运营人员。
- 对 **合规或内网环境** 敏感、希望减少「智能体直接调云 API」的团队（脚本层离线；智能体本身仍可能联网，取决于宿主配置）。
- 需要 **可审计、可改源码** 的自动化：MIT 许可允许 fork 与二次分发（遵守许可证全文）。

不太适合：希望一键调用最新闭源大模型完成创意写作的场景（技能包侧重结构化离线处理）；不愿阅读俄语 README 且依赖英文文档的用户需自行对照 `SKILL.en.md`。

## 怎么安装与使用

**一键安装全部 83 技能（npm）：**[1]

```bash
npx -y @szhmi/st-skills@0.11.0
```

**按块或按名安装：**[1]

```bash
npx -y @szhmi/st-skills@0.11.0 pack docs
npx -y @szhmi/st-skills@0.11.0 add docx-writer
npx -y @szhmi/st-skills@0.11.0 list
npx -y @szhmi/st-skills@0.11.0 verify
```

默认写入 `~/.agents/skills/` 与 `~/.claude/skills/`（若存在 `~/.claude`）；可用 `--dir ./skills` 指定目录。[1]

**通过 skills 生态安装到 Cursor 等：**[1]

```bash
npx -y skills add Stason1985/st-skills
```

README 还列出 Claude Code 插件市场命令、以及 MCP HTTP 端点形态 `https://st-skills-mcp.spru.run/mcp/<skill>/mcp`（将单个技能暴露为 MCP 服务，属于可选集成路径）。[1]

## 代表技能（README 目录节选）

| 技能 id | 块 | 用途摘要 |
| --- | --- | --- |
| `seo-audit` | 网站质量 | 站内 SEO 检查（Free Starter 亦含部分技能） |
| `pdf-report-builder` | 文档 | 生成 PDF 报告（标注为 Free） |
| `docx-writer` / `office-doc-generator` | 文档 | Word / Office 文档生成 |
| `log-parser` / `pivot` | 数据 | 日志解析与透视分析 |
| `pii-redactor` / `secrets-scan` | 安全 | 隐私与密钥扫描 |
| `unit-economics-calculator` | 财务 | 单位经济测算 |
| `ffmpeg-recipe` / `video-studio` | 智能体基建 | 视频处理 recipe（通常依赖本机 ffmpeg） |
| `cold-email-writer` | 销售 | 冷邮件起草（离线模板/脚本辅助） |

完整 83 行表格见仓库 README；技能名与块归属以 `skills.json` 为准。[1]

## 限制与边界

- **Python 3.12 标准库约束**：复杂文档、xlsx、音视频等能力在脚本内自行实现或调用本机二进制，性能与兼容性需实测；不等同于完整 Office 自动化套件。
- **语言与文档**：主 README 为俄语；商业定价（Pro Pack 等）写在 README，与 MIT 开源代码并存——企业部署应区分「开源脚本」与「作者售卖的全量包 / 更新服务」。[1]
- **遥测**：安装器默认发送匿名遥测（安装 id、技能名、版本等），可用 `--no-telemetry` 或 `ST_SKILLS_TELEMETRY=0` 关闭。[1]
- **智能体宿主仍可能联网**：技能脚本离线，但 Claude/Cursor 对话仍可能把文件内容发给云端模型；敏感数据需配合本地模型或策略工具。
- **外部依赖**：个别技能名称含 ffmpeg、浏览器 QA 等，运行前阅读对应 `SKILL.md` 的前置条件。

## 持续验证

- npm `@szhmi/st-skills` 版本与 GitHub tag 是否一致。
- 各 `scripts/` 在 Python 3.12.x 上的单元测试或示例是否随仓库更新。
- MCP 端点可用性与是否与主仓库 MIT 许可一致。

## 来源

1. [GitHub: Stason1985/st-skills README](https://github.com/Stason1985/st-skills/blob/main/README.md)，2026-12-31 读取（含 raw 与页面）。