# OAS × 智能消息联调智能体

看板作为独立 OpenClaw 实例的 HTTP 插件运行。入口为实例域名下的 `/api/dashboard/`。概览、详情、消息审计和自动测试共用原登录校验。旧站和分享地址仅保留跳转，原有数据库保留供回退。

## 目录

- `site/` 是概览源目录。概览及展示资源随详情打包进登录保护的 Functions，禁止直接发布该目录。
- `public/` 是原有详情页的源文件目录。部署脚本只将其白名单文件打包到临时 Functions 模块，禁止将该目录直接发布为静态站点。仓库公开，历史资料仍须在提交前脱敏。

- `public/data.js`：看板结构化数据，历史对接记录从该文件渲染。
- `public/app.js`：交互、筛选、章节展开与 ECharts 图表。
- `public/styles.css`：独立站样式，支持深色模式和移动端。
- `public/index.html`：页面骨架。
- `public/_headers`、`public/robots.txt`：禁止搜索引擎收录。
- `public/vendor/echarts.min.js`：复用主仓 `echarts` 依赖的浏览器构建。

## 更新数据

人工验收快照来自 `public/data.js` 的 `window.OAS_DASHBOARD_DATA`。更新时同步：

1. `meta.updatedAt` 与 `meta.lead`
2. `checklist` 中对应建设项的状态、证据、最后核对日期与下一步动作
3. `risks`、`services`、`versions`、`timeline`、`tests`、`chapters`

公开数据不得写入真实凭证、完整实例路径和未脱敏资源 ID。

## 本地验证

```sh
node --test standalone/oas-chatbot-dashboard/monitor/*.test.mjs standalone/oas-chatbot-dashboard/monitor/test.mjs
node standalone/oas-chatbot-dashboard/check-data.mjs
```

`check-data.mjs` 会校验数据结构、状态取值、章节数量、`noindex` 配置和敏感标识脱敏结果。

## 部署

1. 使用带 Node.js 24 的 OAS OpenClaw 实例，挂载持久盘到 `/data`。在仓库外私有目录运行打包，传入 `OAS_CORPUS_REPORT` 和 `OAS_CARD_PREVIEW` 的绝对路径，执行 `bash oas/build.sh /私有目录/看板.tgz`。产物包含内部素材，禁止提交。
2. 在实例创建权限 0700 的 `/data/dashboard`，私有配置 `config.json` 权限 0600。填写 `origin`（HTTPS 实例源，无尾斜杠）、`DASH_AUTH`、`REPORT_KEY`（随机 32 字节的十六进制串）、`MANGO_AUDIT_PUBLIC_KEY`、`MANGO_AUDIT_LOOKUP_KEY` 和 `MANGO_TRIAL`（包含 host、key 的 JSON 字符串）。审计私钥只留在消息实例。
3. 校验归档摘要，用 `tar --no-same-owner` 解到该目录下新的版本目录。核对文件归属和权限，在该实例用 `openclaw plugins install --link 版本目录绝对路径` 注册已审核的本地包。按工具提示确认来源。插件仅注册看板前缀，保留 OpenClaw 控制台。切版本保留旧目录供回退，实例重建后核对挂载和插件注册。
4. 在空库导入历史时，仅从受信任的本地 D1 数据导出运行 `node oas/snapshot.mjs 导出.sql 快照.json`。仅导出 checks、mango_doc_checks、mango_audit、mango_review、dashboard_visits，使用 --no-schema。私密传输后使用 `node oas/import.mjs /data/dashboard/history.sqlite 快照.json`。按表核对条数、审计版本和增量，勿向非空库重复导入。单实例写入，保持 SQLite 回滚日志模式。
5. 消息实例的上报地址使用看板前缀下的 `api/mango-audit`，能力探测使用相对该上报地址的 `../message-audit`。验证未登录资源 401、探测 303、签名写入 204、登录查询、预览和同步。核对队列清空后再切旧地址。旧入口使用 `oas/redirect.mjs`，在私有部署包中注入固定目标，不在仓库记录域名。旧页面返回 302，旧 API 和写请求返回 410。回退需同步恢复上报目标、旧部署并核对增量。

## 本地巡检与数据同步

仅在登录用户的 Mac 上按系统时区的双数整点运行，默认北京时间 00:00、02:00 … 22:00。OAS 从持久盘读取快照。巡检与飞书同步使用 `monitor/send-report.mjs` 提交签名摘要，独立的 `dashboard.json` 仅包含 origin、key（与 REPORT_KEY 一致）。失败保留待传文件，不回写旧库。

- 安装或更新时执行 `./monitor/install-mac.sh <本机密钥 JSON 路径> <dashboard.json 绝对路径>`。本机文件包含 UAT_URL（实例根路径，含尾斜线）、UAT_LOGIN（账号与密码以冒号分隔）、MEM_KEY、TOOLS_KEY、TEMPLATE。安装器复制运行文件与私有配置到 `~/Library/Application Support/oas-hourly/` 并注册 LaunchAgent。
- 需用户已登录、电脑唤醒、网络可用且 看板签名配置有效。休眠时 launchd 可能在醒来后合并补跑。仅同步时间戳、来源、固定状态码和耗时。上传失败保留本地 pending 文件，下次重传。查看 runs.log、errors.log 或 `launchctl print gui/$(id -u)/com.tuaran.oas-hourly`。停止用 `launchctl bootout gui/$(id -u)/com.tuaran.oas-hourly`。
- SQLite 按启动毫秒时间戳去重，页面仅查最近 24 小时、7 天或 30 天本地记录。135 分钟无完整结果会提示。登录只用于查看，不会发起测试。
- 模型使用实例调试接口。沙箱用独立文件验证上传、执行、下载和销毁。网盘只读空间列表。本地持久卷未接入，显示未测。记忆用固定基准和无关问题，覆盖测试分别创建随机标记的自定义与事实记录，按原 ID 更新、召回后清理。检测到旧标记或首屏过满会暂停该类写入。服务延迟导致的残留需在控制台核对。各项实测会消耗对应配额。
- 验证用 `node check-data.mjs` 和 `node --test monitor/test.mjs monitor/*.test.mjs`。

## 访问控制

私有配置 `DASH_AUTH` 的 `login` 为管理账号，可选的 `reader` 为独立的共享只读账号，两者均采用账号、冒号、密码的格式。两者不可相同。两类会话签名分开，删除或更换 reader 后旧的只读会话失效。共享账号仅能读取概览、联调详情和巡检数据。管理账号用于消息审计、用户查询、语料明细和自动测试。权限调整后需同时测试页面与接口，禁止把凭据提交到仓库。

实例私有配置中设置 JSON 字符串 `DASH_AUTH`，JSON 包含 `login`（账号与密码以冒号分隔）及 `key`（随机 32 字节的十六进制字符串）。首页复用服务巡检面板，可切换环境和轮次，展示状态条与取整耗时。概览不含来源、错误码、请求内容和实例地址。正式环境只检查入口资源。概览、详情、展示资源、巡检查询和访问上报均要求登录。缺少密钥时关闭访问。审计写入保留独立验签。会话最长 12 小时。更换密码时同时轮换签名密钥并清理旧版本。

登录和访问上报分别按来源地址限流，每 10 分钟最多 10 次登录尝试，每分钟最多 60 次访问上报。SQLite 仅保存限流窗口内的签名标识和计数，过期记录在后续请求时清理。同一出口下的用户共用额度。限流不能保证统计完全排除自动请求。

## 累计访问量

登录后的概览和详情页每次加载各计一次 PV。登录表单、自动刷新数据和本机巡检不计入。不同主机分别统计。UV 按浏览器随机 Cookie 跨日去重，有效期随访问续期一年。清除 Cookie 或更换浏览器会重新计数。历史 PV 全部保留，旧版每日轮换的访客标识无法跨日合并。部署脚本先幂等执行 `monitor/schema.sql`，再发布站点。

## 正式环境巡检

在独立看板目录运行 `./monitor/install-mac.sh --production /绝对路径/dashboard.json`。Mac 按北京时间（系统时区为上海）双数小时第 5 分钟启动 com.tuaran.oas-hourly-prod。专用目录为 `~/Library/Application Support/oas-hourly-prod/`，无需 UAT 凭证。在专用目录下创建权限为 600 的 runtime.json，base 和 custom 填两套 OpenClaw 的正式域名，不带协议或路径。芒果卡验签复用本机 ~/.config/oas-mango/callback.json，不复制路由或密钥到看板。仅 GET 平台入口、同源脚本及样式、网关健康与就绪接口和回调签名挑战，不发送消息。缺少配置时对应项未测。两线共用能力名称与统计口径，正式线尚未接入 Chatbot、模型、两库、沙箱和存储的专用探针，不复用测试凭证或写入正式数据。上传失败保留本地待传文件。

看板按环境查询同一个 SQLite 数据库 的 checks。默认 environment=uat 只查 local 和 mac，environment=production 只查 mac-prod。正式环境的控制台人工核验单独显示在专项测评和验证记录中，不写入 checks。10 项能力台账及 12 项 AgentScope 专项进度仍属于 UAT。停止正式任务可用 `launchctl bootout gui/$(id -u)/com.tuaran.oas-hourly-prod`。

UAT 安装时可在本机凭证 JSON 加入 `UAT_MODEL_KEY`。每轮使用该凭证直连 UAT GLM-5.3，只有回复匹配 UAT-OK 才通过。未配置时显示未测。原有 model 指标继续反映 Chatbot 实例的调试请求。不要将密钥写入仓库或命令参数。

## 专项测评

`lib/evaluation.mjs` 维护按日期复核的 12 项验收说明。部署时通过 `package-assets.mjs` 生成受保护的概览和详情页。概览只使用优先级、名称、进度和范围，方法、指标与实测依据仅写入受保护的详情 HTML。仓库公开，提交前仍须脱敏。专项进度与定时巡检相互独立，新增计划不自动注册任务。

### 芒果卡消息审计

登录工作台后进入「芒果卡智能体 → 消息审计」。仅统计已进入 OAS 队列的上行，按不含订阅者标识的审计编号去重。业务平台自己处理的关键词消息、被拒绝的无效请求和主动群发均不计入。

- 上行入队时开始计时。排队结束后进入处理阶段，意图判断包含在处理时间内。受理和终端送达均为从入队起算的累计时间，不能再与阶段时间相加。展示 5G 回执到达时间，不推断用户已读。
- 查询接口使用现有管理会话，读响应禁止缓存。仅接收实例签名的定长字段集合。每条记录按递增版本更新，延迟到达的旧快照不能覆盖新状态。入站请求限 32 KiB、40 条，签名时间容差 5 分钟。实例只向生产域名推送。生产实例配置 MANGO_AUDIT_PUBLIC_KEY 为 Ed25519 公钥的原始 32 字节 base64url 编码，签名私钥只保留在发件实例上。禁止将签名私钥或报文正文写入仓库。
- 列表每页 50 条，按入队时间与编号倒序。统计基于完整筛选范围，平均值只统计有耗时的样本。仅展示近 30 天，成功写入时清理超期行。无写入时不会执行物理清理。重建实例时先更新验证公钥，再核对待传数量和最新入队时间。

## 文档同步与迭代开发

看板只对管理员显示四份文档的计划和发布记录。Mac 保留文档正文、候选、验证证据和回滚点。手动与定时任务共用一个采集器，下一次抓取从实际启动算起两小时。手动抓取会立即生成计划，开发评估按原有两小时任务处理。

管理员从同步记录或文档发布表选择检查轮次。接口 `/api/doc-checks?run=毫秒时间戳` 按历史报告还原该轮差异与状态，开发建议和验收提示按当前来源规则生成。需求以来源、基线和快照归组，重复快照可回看首次记录。读取失败、未检查、无变化及已忽略的来源不计入新增需求。固定回归用例独立于检查轮次，浏览器中的验证结果不作为该轮的发布凭证。

在私有采集目录保留现有抓取脚本、调度、基线和密钥。按相对路径安装 `lib/doc-cycle.js`、`monitor/doc-{plan,record,queue,diff,tracking}.mjs`、`monitor/send-report.mjs`。在该目录运行 `node monitor/doc-record.mjs RUN` 处理本轮，RUN 为任务启动的毫秒时间戳。仅重建本地计划使用 `node monitor/doc-plan.mjs RUN`。评估任务用 `node monitor/doc-queue.mjs` 汇总 assessment-last 后的定时和手动记录，归并相同快照。旧轮次只留痕，只有 worker-run.json 当前轮可启动开发。每轮的 `plan.json` 记录各来源的差异、动作、验收条件和风险，按来源、基线及快照归并进度。读取失败或无基线时保留原数据。

- 对接需求和测评只跟踪改造和验收，沿用 working、testing、verified 或 rejected。验收不等于发布。
- 业务和玩法只有经评估确认的低风险措辞、同义词可按原流程自动更新。对 `node monitor/doc-record.mjs RUN biz` 依次追加 `working copy` 和 `testing copy`，玩法改用 play。遇业务规则、链接、权益、素材、增删或迁移，保留待确认。测试失败登记 `rejected check`，不可发布登记 `pending offline`。
- 隔离回归、线上核验通过后在 `runs/RUN/` 写入 `biz.verified.md` 和 `biz.release.json`（玩法用 play）。JSON 要有 started、kind、base、snapshot（本轮 version）、version（实际发布版本）、at（上线核验毫秒时间）、rollback（私有回滚点）、regression 和 online（均为 true）。再登记 `published copy`。登记命令只记结果，不执行部署。报告仅携带版本、快照、时间和证据摘要，不传回滚点或原文。上报失败时重试同一 RUN，不重复上线。签名上报成功才推进基线。
- 部署时保留线上已有的工程迭代分页与独立验收记录。文档发布从签名报告读取，旧记录缺少版本凭证时明确标出。

### 四文档审批与执行

OAS 启动时从 monitor/schema.sql 创建审批表。看板、静态资源、functions、lib、oas 和 schema 必须一起更新，保留线上数据库、分页与增量迭代记录。先验证只读账号被拒绝、管理员可查看、签名领取可用，再启用 Mac。旧报告缺少敏感值检查标记时走人工审批。

- 每轮保留原报告。来源、基线、快照共同标识一次变更。低风险关键词等待 30 分钟，中风险标点或空白调整等待 2 小时。读取失败暂停，高风险或修改后的建议需人工同意。审批和抓取使用独立时钟。
- Mac 私有采集目录保留原有采集服务。将 monitor 下 doc-job、doc-record、doc-worker、doc-dispatch、doc-diff、doc-plan、doc-queue、doc-tracking、send-report 模块及 lib/doc-cycle.js 和 bridge/doc-cutover.mjs 按目录复制到 cycle1533。单独每 30 秒从采集目录运行 node cycle1533/monitor/doc-dispatch.mjs。仅在 cycle1533/active 存在时领取，并向私有 trigger.url 发送空对象。移除开关可停领，已切换的版本仍须完成核验或回滚。票据、触发地址、原始差异及证据仅保存在私有目录。
- 执行任务通过 doc-job.mjs take 恢复原单。按 working、testing 上报，回归通过并有同轮证据才允许 deploying。业务和玩法仅切换经验证的数据候选。真实实例须准备原入口、候选入口、回归结果及独立的 verify-live.mjs 探针，验证健康、就绪、签名、预览和队列。任一缺失停止切换。候选核验失败恢复旧入口再验证，回滚失败单独告警。需求与测评按 verified 验收，不能标为已上线。
- 只有发布回执、切换结果、版本和快照匹配后才登记 published。上传失败重传原报告，禁止重复切换。归档保存建议、影响范围、决策方式、风险、阶段和版本，失败保留原基线。
