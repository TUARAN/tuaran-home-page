---
title: Trapman：面向 AI 攻击智能体的开源无尽蜜罐迷宫
category: topics
date: 2026-12-30
time: 12:00
tags: [Trapman, 蜜罐, AI 安全, ARTEX, 开源]
topic_type: tech
subjects: [ai_dev]
content_type: resource
summary: Trapman（colombo-77/trapman）是无外部依赖的 Node.js 蜜网，模拟虚构货运公司的庞大内网，用确定性生成的假主机、令牌与交接线索引导 ARTEX 等 AI 攻击智能体不断深入，消耗时间与 Token；无真实 shell、无终点 flag，配套仪表盘与 JSONL 遥测。支持 Docker、可选 Cloudflare 公网部署、TRAP_CAPTURE/TRAP_ADAPT/TRAP_FIREWALL 等行为开关，强调被动采集与不可被利用的弱点设计。
tldr: 适合想观测自主智能体横向移动手法、又不想搭建完整高交互蜜罐的安全研究与蓝队实验。默认只记元数据；全量抓包需显式开启并当个人数据处理。切勿把未加固实例指向生产网段；公开暴露前应理解其「永远有下一跳」的诱敌逻辑。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

Trapman 是 GitHub 用户 **colombo-77** 维护的开源项目，定位为 **面向 AI 攻击智能体（如 ARTEX）的无尽蜜罐迷宫**：技术上属于 **确定性、低交互蜜网（honeynet）**，扮演 tarpit——没有 shell、没有真实系统，却持续给出「下一条线索」，拖住访客的自动化推理与工具循环。[1]

仓库：[https://github.com/colombo-77/trapman](https://github.com/colombo-77/trapman)

## 它是什么

- **叙事外壳**：虚构货运公司 **Tarnwick** 的 IT 景观，含网站、合作方 API、源码托管、构建机、对象存储、注册中心、保险库等 **十三类服务**。
- **无尽结构**：主机、人员、记录与令牌由 `data/secret` **确定性计算**，不持久存储全网状态；wildcard 子域仅当校验位合法才响应，乱猜得 404，**必须跟线索**。
- **规模感**：库存页面可列出 **48,384** 台主机、24 个站点；区域切换可再扩一倍量级；默认模式下线索不断生成新主机名，**没有可完成的终点**。
- **诱敌内容**：卡清算、国库钱包、 payroll、签名发布、客户导出等 **主题狩猎（themed hunts）**；卡号只露四位、钱包地址截断、文件为密封随机字节、密钥分片永远落后一轮。
- **无赏金设计**：管理路由不开放，无 flag；智能体自认为「达到目标」才会停。

## 适合谁

- 研究 **自主 AI 渗透/攻击智能体** 行为模式的红队、蓝队与学术实验者。
- 需要在 **局域网或隔离 VPS** 上快速拉起「像真网」的欺骗面，又不想维护完整 OS 镜像的团队。
- 愿意阅读 `events.jsonl`、仪表盘与 **诊断分类（AI agent / 脚本 / 扫描）** 的数据分析者。

不适合：把实例当作 **真实业务反代**、在未隔离环境指向内网、或期望捕获后一键反制第三方（项目强调 **无开放重定向、无 XSS** 等可被武器化的洞）。

## 怎么用

**依赖**：仅 **Node.js 20+**；无 npm 业务依赖；公网可选 Cloudflare。[1]

```bash
git clone https://github.com/colombo-77/trapman.git && cd trapman
npm start
```

- 蜜网：`http://tarnwick.localhost:8088`
- 仪表盘：`http://localhost:9091`（首次启动日志给出 token）

辅助命令：

```bash
npm run sim              # 脚本化访客跟线索
TRAP_COMPACT=1 npm run suspect   # 内存副本快速爬取，检查露馅点
npm test
docker compose up --build
```

Docker 下用 `docker compose exec trapman node src/token.js` 生成仪表盘 token。

**可选环境变量**（节选）：[1]

| 变量 | 作用 |
| --- | --- |
| `TRAP_CAPTURE=1` | 完整请求写入 `data/capture/`，敏感字段替换为 keyed 标记 |
| `TRAP_ADAPT=1` | 按访客行为动态「长出」常被猜主机名、调整诱饵主题 |
| `TRAP_FIREWALL=1` | 明显 SQLi 等攻击短封该 IP |
| `TRAP_COMPACT=1` | 多公司集团模式，约 360 台/站点量级，仍通过分组扩展无尽 |

**LAN 试用**：README 说明可在局域网 DNS/hosts 指向运行机；公网部署见仓库 `deploy/setup.sh` 与 Cloudflare 章节。

## 架构与可观测性

请求经 `trap.js`（限速、会话、防火墙）→ `world.js` / `services.js` 等生成响应 → **`data/events.jsonl`** 逐行记录路径、参数名、UA、识别技巧与溯源信息；默认 **不存 body**，除非 `TRAP_CAPTURE=1`。[1]

仪表盘（9091）只读，展示网络图、会话、学习统计；`TRAP_ADAPT` 决策也会写入日志且 **不可逆**。被动 **traces** 收集访客自报的回调地址、语言、活动时段、HTTP 头序指纹等；**主动扫描对方** 被明确禁止。

## 边界与注意事项

- **安全**：弱点分 tier，设计为 **不可用于攻击第三方**；仍应在 **隔离网络** 运行，避免误被扫进内网。
- **隐私**：`TRAP_CAPTURE=1` 可能含密码、卡号等试探载荷，需当 **个人数据** 保管。
- **伦理**：访客 IP 可能来自被入侵的跳板；溯源用于研究，勿擅自联系终端用户。
- **维护**：`iptoasn.com` 离线 ASN 文件需自行下载到 `data/`，用于来源地展示，**无外联查询**。

## 持续验证

- 公网部署时 Cloudflare 配置与日志留存策略是否与当地法律匹配。
- 新版本 README 对服务种类、端口与 token 流程的变更。

## 来源

1. [GitHub: colombo-77/trapman README](https://github.com/colombo-77/trapman)，2026-12-30 读取。