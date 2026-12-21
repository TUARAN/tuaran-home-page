# OAS × Chatbot 对接看板

独立看板，部署到 Cloudflare Pages 项目 `oas-chatbot-dashboard`，初期使用 `*.pages.dev` 域名。

## 目录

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

## 本地预览

```sh
python3 -m http.server 8788 --directory public
node standalone/oas-chatbot-dashboard/check-data.mjs
```

打开 `http://127.0.0.1:8788/`。`check-data.mjs` 会校验数据结构、状态取值、章节数量、`noindex` 配置和敏感标识脱敏结果。

## 部署

```sh
./standalone/oas-chatbot-dashboard/deploy.sh
```

脚本在临时目录加载独立 `wrangler.toml`，避免主站 Wrangler 配置覆盖项目绑定。预览可传入其他分支名：

```sh
./standalone/oas-chatbot-dashboard/deploy.sh preview
```

## 本地巡检与数据同步

仅在登录用户的 Mac 上按系统时区的双数整点运行，默认北京时间 00:00、02:00 … 22:00。Pages 只处理登录、静态资源和历史查询。页面每分钟读取 D1 快照，不调用 OAS。无云端定时器、无远程触发接口。

- 首次准备独立数据库后，用 Wrangler 在此目录执行 `wrangler d1 execute HEALTH --remote --file monitor/schema.sql`。部署 Pages 用 `./deploy.sh`，不要把探测密钥配置到网站。
- 安装或更新时执行 `./monitor/install-mac.sh <本机密钥 JSON 路径> <长期可用的 Wrangler 绝对路径>`。本机文件包含 UAT_URL（实例根路径，含尾斜线）、UAT_LOGIN（账号与密码以冒号分隔）、MEM_KEY、TOOLS_KEY、TEMPLATE。安装器复制运行文件与私有配置到 `~/Library/Application Support/oas-hourly/` 并注册 LaunchAgent。
- 需用户已登录、电脑唤醒、网络可用且 Wrangler 授权有效。休眠时 launchd 可能在醒来后合并补跑。仅同步时间戳、来源、固定状态码和耗时。上传失败保留本地 pending 文件，下次重传。查看 runs.log、errors.log 或 `launchctl print gui/$(id -u)/com.tuaran.oas-hourly`。停止用 `launchctl bootout gui/$(id -u)/com.tuaran.oas-hourly`。
- D1 按启动毫秒时间戳去重，页面仅查最近 24 小时、7 天或 30 天本地记录。135 分钟无完整结果会提示。登录只用于查看，不会发起测试。
- 模型使用实例调试接口。沙箱用独立文件验证上传、执行、下载和销毁。网盘只读空间列表。本地持久卷未接入，显示未测。记忆用固定基准和无关问题，覆盖测试分别创建随机标记的自定义与事实记录，按原 ID 更新、召回后清理。检测到旧标记或首屏过满会暂停该类写入。服务延迟导致的残留需在控制台核对。各项实测会消耗对应配额。
- 验证用 `node check-data.mjs` 和 `node --test monitor/test.mjs monitor/*.test.mjs`。

## 访问控制

Pages 的生产、预览环境都要单独设置加密变量 `DASH_AUTH`，JSON 包含 `login`（账号与密码以冒号分隔）及 `key`（随机 32 字节的十六进制字符串）。登录前仅提供登录表单，所有静态资源和历史接口均经 Pages 中间件鉴权。缺少密钥时关闭访问。会话最长 12 小时，仅在当前主机有效。变更密码时同时轮换签名密钥并重新部署，清理仍可访问的旧版本。运行 `node --test monitor/auth.test.mjs` 校验会话和资源访问。

## 每日访问量

登录后看板每次加载向同源 `POST /api/visit` 上报一次，页脚显示加载时的当日 PV、UV。按北京时间零点换日，按主机名隔离预览与生产数据。历史刷新、切换章节、登录页和 Mac 巡检不计入。UV 按每日随机 Cookie 识别浏览器，清除 Cookie 或更换浏览器会重新计数。D1 按天和浏览器累计次数，不记录 IP、账号或浏览器指纹。部署脚本会先幂等执行 monitor/schema.sql，已有巡检记录保留。

## 正式环境巡检

在独立看板目录运行 `./monitor/install-mac.sh --production /绝对路径/wrangler`。Mac 按北京时间（系统时区为上海）双数小时第 5 分钟启动 com.tuaran.oas-hourly-prod。专用目录为 `~/Library/Application Support/oas-hourly-prod/`，无需 UAT 凭证。仅 GET 正式平台首页和同源 /assets/ 下的主脚本、样式表，检查 HTTP、内容类型与响应内容。登录和业务调用不计入这三项。上传失败保留本地待传文件。

看板按环境查询同一个 D1 的 checks。默认 environment=uat 只查 local 和 mac，environment=production 只查 mac-prod。下方人工验收记录仍属于 UAT。停止正式任务可用 `launchctl bootout gui/$(id -u)/com.tuaran.oas-hourly-prod`。

UAT 安装时可在本机凭证 JSON 加入 `UAT_MODEL_KEY`。每轮使用该凭证直连 UAT GLM-5.3，只有回复匹配 UAT-OK 才通过。未配置时显示未测。原有 model 指标继续反映 Chatbot 实例的调试请求。不要将密钥写入仓库或命令参数。
