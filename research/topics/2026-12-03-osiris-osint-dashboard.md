---
title: OSIRIS 开源 OSINT 面板：二十几个公开数据源叠成一张图，解读层不能当证据
category: topics
date: 2026-12-03
time: 10:06
topic_type: product
subjects: [product_experience, web_cloud]
content_type: analysis
tags: [OSINT, OSIRIS, 开源, Palantir, 态势感知, 数据可视化, MIT]
summary: OSIRIS 把航班、船舶、卫星、地震、山火、天气、CVE、新闻、市场行情等二十多个公开数据源叠在一张 2D/3D 地球上，MIT 协议、可自托管、零账号。原始图层大体可靠，它自己加在上面的风险评分、事件点位和 AI 简报大量是启发式甚至硬编码，只能当线索，不能当证据。
tldr: 它本质是一块态势雷达屏：能看出某个区域这半小时发生了什么，看不出谁和谁有关系。GitHub 约 1.2 万星、2,503 个 fork、MIT 协议，2026 年 12 月 2 日仍在提交。作者匿名、代码四分之三由 AI 生成，同时发行 Solana 代币并要求读者信任它的情报输出，这个结构本身就值得警惕。国家风险分是手写表格，冲突点位是随机偏移摆点，网络攻击流有生成历史，2026 年 5 月一次性被提 48 条安全问题。
assistance: doubao
model: doubao
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

> **风险与合规提示：** 本文讨论的是公开可访问的开源面板与公开数据源，用于判断一款工具的能力边界，不提供针对任何具体目标的侦察、扫描或信息收集操作指引。文中提到的主动扫描、人员指纹查询在多数司法辖区需要目标授权，工具具备能力与使用者是否合法完全是两件事；涉及代币的部分不构成投资建议。

## 一、先给结论

一句话：**OSIRIS 是一块把二十几个公开数据源塞进同一张地图的态势雷达屏，不是一个情报分析系统。**

已经能站住的几个判断：

- 它的**数据层**基本可信：航班、船舶、卫星、地震、山火、气象、CVE、公开新闻都能追到一手源，用来快速判断"那个位置刚刚出了什么事"确实好用。
- 它的**解读层**基本不可信：国家风险分是代码里手写的数字表，冲突点位是预设点附近的随机偏移，网络攻击弧线曾经是把服务器列表克隆成最多 15 条线，AI 简报一度是模板文本。
- 它是同赛道主流开源项目里**唯一采用 MIT 协议**的，可以直接嵌进闭源产品而不必公开修改；这个商业价值是真实的，也是它和 AGPL 竞品拉开差距的地方。
- 作者匿名、资金结构里有自己发行的代币，而项目卖的是"情报可信度"。这两件事放在一起，是比代码 bug 更需要在意的一层风险。
- 对个人或媒体内部使用，最合理的姿势是：只用能溯源的图层，所有衍生指标自己复核一遍再引用；**自托管实例不要对公网开放**。

## 二、事实层

### 面板长什么样

打开 osirisai.live 是一个深色 3D 地球，顶部挂 ZULU 时间、图层数和实体计数（域名上显示 V5.0），左侧是图层管理，底部一排功能面板：

| 面板 | 作用 | 我的用法判断 |
| --- | --- | --- |
| RECON | 网络侦察工具箱 | [!risk]高风险[/!risk] 主动扫描能力，涉授权问题 |
| SPACE | 卫星轨道、ISS 直播流 | [!good]可用[/!good] CelesTrak 公开轨道数据 |
| MARKETS | 股指、黄金、原油、BTC/ETH | [!mute]次要[/!mute] 不如直接用行情源 |
| ALERTS | 24 小时新闻与事件计数 | [!warn]待核[/!warn] 计数口径不明 |
| DRAW / ROUTE / SEARCH | 圈选、航线、检索 | [!good]可用[/!good] 圈选能导出 GeoJSON |
| OIOI · ASSIST & FORECAST | AI 摘要与预测 | [!risk]高风险[/!risk] 底层模型已被厂商停用 |
| ARCGIS / TERRAIN / REMOTE | 底图与远程视角 | [!warn]待核[/!warn] 曾出过 SSRF 问题 |

### 技术栈与开源形态

- 前端 Next.js 16 + MapLibre GL + WebGL，几千个移动目标不卡顿。
- 后端是 Next.js API 路由聚合几十个公开源，官方文档列出 57 个 endpoint。
- MIT 协议，可自托管：`git clone` + `npm install` + `npm run dev`，或 `docker compose up -d`；另有 GHCR 预构建镜像 `ghcr.io/simplifaisoul/osiris:latest`，约 220MB，node:22-alpine 基础上非 root 运行。

### 数据源：大部分不需要 API Key

| 类别 | 来源 |
| --- | --- |
| 航班 | adsb.lol / OpenSky |
| 卫星 | CelesTrak TLE、N2YO |
| 船舶 | aisstream.io（AIS） |
| 山火 | NASA FIRMS |
| 地震 | USGS |
| 天气与灾害 | NASA EONET、NOAA SWPC、RainViewer |
| 漏洞 | NVD（CVE） |
| 新闻 | 公开 RSS、HLS、部分 Telegram 频道 |
| 制裁名单 | OpenSanctions（OFAC SDN） |
| 加密链上 | Blockstream、Blockscout |
| 公共摄像头 | 各地交通部门公开流 + bekijkhet.nu 目录 |

摄像头数量口径不一：README 仍写 1.7 万个，官方宣传口径是 4 万+。

### 热度数据（2026 年 12 月 3 日 10:06 抓取 GitHub API）

| 指标 | 数值 |
| --- | --- |
| Stars | 11,997（约 1.2 万） |
| Forks | 2,503 |
| Open issues + PR | 30 |
| License | MIT |
| 最近提交 | 2026-12-02 |

两个细节需要打折看：**fork 数里混了大量同名克隆仓库**（"Osiris HQ""Osiris Command"之类），不能当采用量读；**星数并不领先**同赛道开源项目——World Monitor 约 8.9 万星、God's Eye View / WorldView 约 6.4 万星，都远高于它的 1.2 万，但那两个用的是 AGPL-3.0，通过网络提供服务时需要公开源码。OSIRIS 的 MIT 让它在企业集成场景里反而更好谈。

### 作者与钱的来源

- GitHub 账号 `simplifaisoul`，2025 年 11 月注册，无姓名、公司、地点；关联 X 账号 `@soulsimplifai`。README 与官网都没有团队构成说明。
- 代码主要是 AI 生成的：2026 年 5 月 12—13 日两天内 36 个 commit 全部署名 Gemini CLI，版本号从 1.0 直接跳到 4.2；到 11 月，Gemini CLI 与 Claude 完全生成或共同署名的 commit 是 281/363，超过四分之三。
- 三条收入线：Solana 上的 `$OSIRIS` 代币（合约地址写在 repo 描述里，官网头部有专属按钮，流动性约 3.7 万美元、市值约 10 万美元、持币地址 500 出头、前 10 个钱包占 44%）；Patreon / Ko-fi / 周边（其中 "RedTeam Console" 档位作者自承"目前只是好看的界面"）；免费数据源的非商用条款——OpenSanctions 与 ip-api.com 的免费额度都限非商用。

### 争议清单

| 问题 | 实际情况 |
| --- | --- |
| 国家风险分 | `/api/country-risk` 里手写固定分值，如乌克兰 85、俄罗斯 72、以色列 78，没有任何公开统计方法论说明 78 与 72 的差别来自哪里 |
| 冲突事件坐标 | issue #360：事件不标在真实发生地，而是放在预设点附近加随机偏移 |
| 网络攻击流 | issue #347：把恶意软件 C2 服务器列表转成"攻击"，类型随机选、记录克隆成最多 15 条弧线，已在 PR #370 修复 |
| 荒诞 bug | 英文词里出现 "UA" 两个字母，就把巴布亚新几内亚的地震算成乌克兰风险上升 |
| "AI" 标签 | 内置 Gemini 2.0 Flash，该模型 2026 年 6 月已被 Google 停用；有测试发现 "AI Overview" 输出的是模板文本 |
| 安全审计史 | 2026 年 5 月一次性被提 48 条问题：`/api/arcgis` 的 SSRF、硬编码密钥、编造指标，以及 `AGENTS.md` 里针对 AI 代码审核员的 prompt 注入；作者还公开过提 issue 的安全研究员 IP。5 月 21 日批量关掉 45 条却没有提交代码，9 月审计发现 #362—364 是回归问题 |

### 隐私：每个面板都在拿你的查询去问第三方

OSIRIS 自己不建库，几乎每个面板都是实时向外部服务发起请求，官方 Data & Privacy 页列过清单，与代码基本对得上：

- 页面载入 3 秒后，IP 就发往 ipapi.co / freeipapi.com / ip-api.com，用来在地图上定位到访客附近；
- 查邮箱 → XposedOrNot；查域名/IP → Shodan InternetDB、RIPE、rdap.org、Google DNS、crt.sh；
- 新闻上下文 → 配置了 key 的话走 Google Gemini；
- 官网写 "no analytics"，但公开代码 `middleware.ts` 一直往 Umami 服务器发带访客 IP 的页面访问事件。

**自托管改变的是谁控制界面，不改变谁的查询被谁看见。** 对记者或调查者来说，查询行为本身就会暴露调查对象。

## 三、结构分析

### 为什么会长成这样：AI 把骨架搭得很快，语义层没人校验

把 commit 署名和产品问题放在一起看，因果很清楚。一个 AI agent 在两天里能把 Next.js 路由、地图渲染、几十个数据源聚合全部铺起来，也能顺手把站点的 SEO 定位改成"全球情报平台替代品"。但"这个数字为什么是 78""事件的点该落在哪里""这条弧线代表什么"属于语义层，需要有人对数据含义负责，而这一层在代码里几乎是空的：评分是常量，点位是随机偏移，攻击流量是复制粘贴。

所以它的界面越像 Palantir，界面与内容之间的落差就越大。这不是"周末玩具"那种贬义评价，而是解释它为什么好看但不可引用。

<figure class="research-inline-diagram">
<svg viewBox="0 0 720 300" role="img" aria-label="Palantir 与 OSIRIS 在数据接入、实体关联、决策流三层上的能力对照">
<rect x="24" y="24" width="150" height="60" rx="8" fill="#F1F3F5" stroke="#9AA4AF" stroke-width="0.5"/>
<text x="99" y="52" text-anchor="middle" font-size="13" fill="#333A42">数据接入</text>
<text x="99" y="70" text-anchor="middle" font-size="11" fill="#5F6873">谁的数据能进来</text>
<rect x="24" y="100" width="150" height="60" rx="8" fill="#F1F3F5" stroke="#9AA4AF" stroke-width="0.5"/>
<text x="99" y="128" text-anchor="middle" font-size="13" fill="#333A42">实体关联</text>
<text x="99" y="146" text-anchor="middle" font-size="11" fill="#5F6873">谁和谁有关系</text>
<rect x="24" y="176" width="150" height="60" rx="8" fill="#F1F3F5" stroke="#9AA4AF" stroke-width="0.5"/>
<text x="99" y="204" text-anchor="middle" font-size="13" fill="#333A42">决策流</text>
<text x="99" y="222" text-anchor="middle" font-size="11" fill="#5F6873">判断如何落地</text>
<rect x="220" y="24" width="230" height="60" rx="8" fill="#E3F1E6" stroke="#2E7D4F" stroke-width="0.5"/>
<text x="335" y="52" text-anchor="middle" font-size="12" fill="#1E5233">机构内部库 + 业务系统</text>
<text x="335" y="70" text-anchor="middle" font-size="11" fill="#2E7D4F">实体消解、交叉验证</text>
<rect x="220" y="100" width="230" height="60" rx="8" fill="#E3F1E6" stroke="#2E7D4F" stroke-width="0.5"/>
<text x="335" y="128" text-anchor="middle" font-size="12" fill="#1E5233">人—组织—事件关系图</text>
<text x="335" y="146" text-anchor="middle" font-size="11" fill="#2E7D4F">可回溯的推理链</text>
<rect x="220" y="176" width="230" height="60" rx="8" fill="#E3F1E6" stroke="#2E7D4F" stroke-width="0.5"/>
<text x="335" y="204" text-anchor="middle" font-size="12" fill="#1E5233">决策与执法工作流</text>
<text x="335" y="222" text-anchor="middle" font-size="11" fill="#2E7D4F">权限、审计、责任归属</text>
<text x="335" y="266" text-anchor="middle" font-size="12" fill="#1E5233">Palantir Gotham / Foundry</text>
<rect x="500" y="24" width="196" height="60" rx="8" fill="#F2EEE3" stroke="#8A7440" stroke-width="0.5"/>
<text x="598" y="52" text-anchor="middle" font-size="12" fill="#4A3F1F">二十几个公开源</text>
<text x="598" y="70" text-anchor="middle" font-size="11" fill="#6B5C2C">大部分无需 key</text>
<rect x="500" y="100" width="196" height="60" rx="8" fill="#FBEAEA" stroke="#A03A3A" stroke-width="0.5" stroke-dasharray="4 3"/>
<text x="598" y="128" text-anchor="middle" font-size="12" fill="#7A2222">硬编码评分 / 随机摆点</text>
<text x="598" y="146" text-anchor="middle" font-size="11" fill="#A03A3A">无可验证的关联模型</text>
<rect x="500" y="176" width="196" height="60" rx="8" fill="#FBEAEA" stroke="#A03A3A" stroke-width="0.5" stroke-dasharray="4 3"/>
<text x="598" y="204" text-anchor="middle" font-size="12" fill="#7A2222">止步于屏幕</text>
<text x="598" y="222" text-anchor="middle" font-size="11" fill="#A03A3A">无审计、无责任链</text>
<text x="598" y="266" text-anchor="middle" font-size="12" fill="#4A3F1F">OSIRIS</text>
</svg>
<figcaption>图 1：三层能力对照。OSIRIS 在第一层（公开数据接入）做得相当扎实，后两层几乎是空的；Palantir 的价值主要在后两层。虚线框表示该层只有外观、没有可用内核。</figcaption>
</figure>

### 商业模式决定了它必须先把热度做起来

代币、打赏、周边都需要流量，而流量来自"免费版 Palantir"这个标签。这条因果链让一些设计变得可以解释：图层越多越好、数字越惊悚越好、AI 字样越显眼越好。它也解释了一个矛盾——一个要读者信任其情报输出的产品，同时有直接的经济动机把热度炒高。

反过来看，MIT 协议又是它最有价值的部分。它允许企业把面板嵌进闭源产品、不用公开自己的修改；而同赛道的 AGPL 项目一旦通过网络对外提供服务，就要把源码开出来。想给内部团队做一块"公开源态势屏"的企业，OSIRIS 的许可条件是所有同类里最宽松的。

## 四、外部研判

### 它的正确定位

一块雷达屏。屏幕上出现什么值得看一眼，但每个点都要回到一手源再确认。同赛道工具的分工也不是替代关系：

| 工具 | 最擅长 |
| --- | --- |
| OSIRIS | 一个区域或一个主题的快速态势概览 |
| Maltego | 实体关联图 |
| SpiderFoot | 针对单一目标的被动信息收集 |
| Shodan | 找暴露在公网上的设备 |

### 使用边界

**可以放心用**

- 航班、卫星、地震、山火、天气、市场、摄像头这些能追溯到一手源的图层，做快速定位与报道背景很实用；
- 区域圈选导出 GeoJSON；
- 对**自己**的域名做 SSL / DNS / WHOIS 自查；
- OFAC 钱包反查。

**必须自己复核（不要直接引用）**

- 国家风险分、新闻"风险分"：手写数字，不当权威指标；
- 冲突事件地图上的点：坐标近似摆的，点不等于事件位置；
- AI 情报简报：只能当线索；
- 网络威胁攻击流：有编造历史；
- 摄像头 AI Analyze：依赖自己的 key，且模型被要求"不读车牌、不描述人物"，别指望它守规矩。

**不建议碰**

- 用 RECON 扫不属于自己的主机；
- 用 FINGERPRINT 类功能查人，尤其中欧、英国主体，涉及 GDPR 合法依据；
- 在代币上做投资决策：流动性极低、持仓高度集中、作者匿名且有推广动机；
- 把它当成可依赖的情报数据库接进他人业务系统：MIT 允许这样做，数据源许可和准确性不允许。

### 如果要在内网自建

```bash
git clone https://github.com/simplifaisoul/osiris
cd osiris
docker compose up -d   # 打开 http://localhost:3000
```

- 零 API key 也能跑，航班、卫星、山火、地震、天气、CVE、新闻都走公开源；
- RECON 面板要额外配 `SCANNER_URL` + `SCANNER_KEY`，否则返回 503；
- 想提高限速再填 `FIRMS_API_KEY`、`OPENSKY_CLIENT_ID/SECRET`、`N2YO_API_KEY`、`AIS_API_KEY`；
- 部署前建议先关掉 `/api/arcgis`（历史上是 SSRF 入口），并删掉页面里的代币与赞助入口；实例不要开放到公网，把 RECON 面板暴露在公网，等于替别人准备了一个打内网的跳板。

## 五、信息来源与持续验证

资料截至 2026 年 12 月 3 日 10:06（北京时间）。主要来源：

- 产品本体与官方数据源声明：<https://osiris-ai.online/home>
- 仓库、Docker 部署文档与许可：<https://github.com/simplifaisoul/osiris>
- 作者身份、commit 署名与审计历史梳理：<https://pasqualepillitteri.it/id/news/20731/osiris-ai-live-dasbor-osint-open-source>
- endpoint 数量与产品定位：<https://pasqualepillitteri.it/es/news/20724/osiris-ai-live-dashboard-osint-codigo-abierto>
- 代码级问题（issue #347、#360、#362—364、SSRF、硬编码评分）：<https://insidepc.tech/ai/ai-agents/osiris-osint-dashboard-obzor>
- "UA 误判"类 bug 与代币结构：<https://lib.ink/post/6989-alternativa-palantir-za-dva-dni-shho-naspravdi-xovajetsia-za-osint-dasbordami-na-kstalt-osiris-i-comu-vaibkoding-ne-stvoriuje-rozvidku>
- 独立评审关于"原始数据准、解读层假"的结论：<https://sherafy.com/osiris-ai-osint-review-safe-legit/>
- 同赛道项目星数与许可见解：<https://insidepc.tech/ua/ai-ua/ai-agents-ua/osiris-osint-dashboard-oglyad-ua>
- 星数、fork、issue 计数为本次直接调用 GitHub API 取得。

持续验证（会改变结论的缺项）：

- 星数与 fork 数仍在快速变化，引用时重新抓取；fork 数里同名克隆的占比没有可靠拆分方式。
- `/api/country-risk` 与冲突点位是否已被作者修正，需在引用前直接读一次源码，而不是采信二手评审。
- 摄像头总量 1.7 万与 4 万+ 两个口径没有统一说明。
- $OSIRIS 的流动性与持仓集中度随时变化，本文数字仅代表抓取当时。
