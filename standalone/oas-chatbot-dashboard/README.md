# OAS × Chatbot 对接看板

独立看板，部署到 Cloudflare Pages 项目 `oas-chatbot-dashboard`，初期使用 `*.pages.dev` 域名。

旧首页和 `/index.html` 在部署配置提供 `SHARE_PROJECT` 时以 302 跳转至对应 Pages 项目，不传查询参数、片段或来源。仅填写项目短名，不在仓库记录目标。配置缺失或无效时保留登录保护。内部概览使用 `/overview`，工作台使用 `/details`。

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

```sh
./standalone/oas-chatbot-dashboard/deploy.sh
```

脚本在临时目录加载独立 `wrangler.toml`，避免主站 Wrangler 配置覆盖项目绑定。预览可传入其他分支名：

```sh
./standalone/oas-chatbot-dashboard/deploy.sh preview
```

## 本地巡检与数据同步

仅在登录用户的 Mac 上按系统时区的双数整点运行，默认北京时间 00:00、02:00 … 22:00。Pages 提供概览、登录、静态资源、访问统计和历史查询。页面每分钟读取 D1 快照，不调用 OAS。无云端定时器、无远程触发接口。

- 首次准备独立数据库后，用 Wrangler 在此目录执行 `wrangler d1 execute HEALTH --remote --file monitor/schema.sql`。部署 Pages 用 `./deploy.sh`，不要把探测密钥配置到网站。
- 安装或更新时执行 `./monitor/install-mac.sh <本机密钥 JSON 路径> <长期可用的 Wrangler 绝对路径>`。本机文件包含 UAT_URL（实例根路径，含尾斜线）、UAT_LOGIN（账号与密码以冒号分隔）、MEM_KEY、TOOLS_KEY、TEMPLATE。安装器复制运行文件与私有配置到 `~/Library/Application Support/oas-hourly/` 并注册 LaunchAgent。
- 需用户已登录、电脑唤醒、网络可用且 Wrangler 授权有效。休眠时 launchd 可能在醒来后合并补跑。仅同步时间戳、来源、固定状态码和耗时。上传失败保留本地 pending 文件，下次重传。查看 runs.log、errors.log 或 `launchctl print gui/$(id -u)/com.tuaran.oas-hourly`。停止用 `launchctl bootout gui/$(id -u)/com.tuaran.oas-hourly`。
- D1 按启动毫秒时间戳去重，页面仅查最近 24 小时、7 天或 30 天本地记录。135 分钟无完整结果会提示。登录只用于查看，不会发起测试。
- 模型使用实例调试接口。沙箱用独立文件验证上传、执行、下载和销毁。网盘只读空间列表。本地持久卷未接入，显示未测。记忆用固定基准和无关问题，覆盖测试分别创建随机标记的自定义与事实记录，按原 ID 更新、召回后清理。检测到旧标记或首屏过满会暂停该类写入。服务延迟导致的残留需在控制台核对。各项实测会消耗对应配额。
- 验证用 `node check-data.mjs` 和 `node --test monitor/test.mjs monitor/*.test.mjs`。

## 访问控制

Pages 的生产、预览环境都要单独设置加密变量 `DASH_AUTH`，JSON 包含 `login`（账号与密码以冒号分隔）及 `key`（随机 32 字节的十六进制字符串）。首页复用服务巡检面板，可切换环境和轮次，展示状态条与取整耗时。概览不含来源、错误码、请求内容和实例地址。正式环境只检查入口资源。概览、详情、展示资源、巡检查询和访问上报均要求登录。缺少密钥时关闭访问。审计写入保留独立验签。会话最长 12 小时。更换密码时同时轮换签名密钥并清理旧版本。

登录和访问上报分别按来源地址限流，每 10 分钟最多 10 次登录尝试，每分钟最多 60 次访问上报。D1 仅保存限流窗口内的签名标识和计数，过期记录在后续请求时清理。同一出口下的用户共用额度。限流不能保证统计完全排除自动请求。

## 累计访问量

登录后的概览和详情页每次加载各计一次 PV。登录表单、自动刷新数据和本机巡检不计入。不同主机分别统计。UV 按浏览器随机 Cookie 跨日去重，有效期随访问续期一年。清除 Cookie 或更换浏览器会重新计数。历史 PV 全部保留，旧版每日轮换的访客标识无法跨日合并。部署脚本先幂等执行 `monitor/schema.sql`，再发布站点。

## 正式环境巡检

在独立看板目录运行 `./monitor/install-mac.sh --production /绝对路径/wrangler`。Mac 按北京时间（系统时区为上海）双数小时第 5 分钟启动 com.tuaran.oas-hourly-prod。专用目录为 `~/Library/Application Support/oas-hourly-prod/`，无需 UAT 凭证。在专用目录下创建权限为 600 的 runtime.json，base 和 custom 填两套 OpenClaw 的正式域名，不带协议或路径。芒果卡验签复用本机 ~/.config/oas-mango/callback.json，不复制路由或密钥到看板。仅 GET 平台入口、同源脚本及样式、网关健康与就绪接口和回调签名挑战，不发送消息。缺少配置时对应项未测。两线共用能力名称与统计口径，正式线尚未接入 Chatbot、模型、两库、沙箱和存储的专用探针，不复用测试凭证或写入正式数据。上传失败保留本地待传文件。

看板按环境查询同一个 D1 的 checks。默认 environment=uat 只查 local 和 mac，environment=production 只查 mac-prod。正式环境的控制台人工核验单独显示在专项测评和验证记录中，不写入 checks。10 项能力台账及 12 项 AgentScope 专项进度仍属于 UAT。停止正式任务可用 `launchctl bootout gui/$(id -u)/com.tuaran.oas-hourly-prod`。

UAT 安装时可在本机凭证 JSON 加入 `UAT_MODEL_KEY`。每轮使用该凭证直连 UAT GLM-5.3，只有回复匹配 UAT-OK 才通过。未配置时显示未测。原有 model 指标继续反映 Chatbot 实例的调试请求。不要将密钥写入仓库或命令参数。

## 专项测评

`lib/evaluation.mjs` 维护按日期复核的 12 项验收说明。部署时通过 `package-assets.mjs` 生成受保护的概览和详情页。概览只使用优先级、名称、进度和范围，方法、指标与实测依据仅写入受保护的详情 HTML。仓库公开，提交前仍须脱敏。专项进度与定时巡检相互独立，新增计划不自动注册任务。

### 芒果卡消息审计

登录工作台后进入「芒果卡智能体 → 消息审计」。仅统计已进入 OAS 队列的上行，按不含订阅者标识的审计编号去重。业务平台自己处理的关键词消息、被拒绝的无效请求和主动群发均不计入。

- 上行入队时开始计时。排队结束后进入处理阶段，意图判断包含在处理时间内。受理和终端送达均为从入队起算的累计时间，不能再与阶段时间相加。展示 5G 回执到达时间，不推断用户已读。
- 查询接口使用现有管理会话，读响应禁止缓存。仅接收实例签名的定长字段集合。每条记录按递增版本更新，延迟到达的旧快照不能覆盖新状态。入站请求限 32 KiB、40 条，签名时间容差 5 分钟。实例只向生产域名推送。生产 Pages 绑定 MANGO_AUDIT_PUBLIC_KEY 为 Ed25519 公钥的原始 32 字节 base64url 编码，签名私钥只保留在发件实例上。禁止将签名私钥或报文正文写入仓库。
- 列表每页 50 条，按入队时间与编号倒序。统计基于完整筛选范围，平均值只统计有耗时的样本。仅展示近 30 天，成功写入时清理超期行。无写入时不会执行物理清理。重建实例时先更新验证公钥，再核对待传数量和最新入队时间。
