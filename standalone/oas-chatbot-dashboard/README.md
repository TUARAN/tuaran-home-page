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

## 每小时巡检

Cloudflare Worker 独立于 Pages，每小时整点执行一次，无需本地电脑在线。Worker 只有 scheduled 入口。页面刷新只读历史，不会触发模型调用或写入记忆。保持现有 Pages 项目与独立 D1 绑定，避免把主站数据库接入看板。

- `monitor/probes.mjs` 检查应用、沙箱、两库和网络磁盘。模型走 UAT 的已登录调试接口。凭证失效时如实记录失败，不自动切换服务商。
- 沙箱用临时文件校验上传、执行和下载，在 finally 中释放。网盘只读空间列表，不写业务文件。本地持久卷没有挂载探针，显示未测。
- 召回检查依赖已有的测试基准。覆盖用例分别创建带随机标识的自定义、事实记忆，按新 ID 更新、召回后清理。发现上轮 OASPROBE 标记或首屏过满时暂停该类写入。若异步任务过晚完成，需在控制台核对记录和审计后清理。每小时会消耗模型、沙箱和记忆服务配额。
- `checks` 按触发毫秒时间戳去重。先写启动记录，成功收集后写结束时间与脱敏状态。中断与无记录分别展示。D1 保留逐轮记录，公开接口只读最近 24、168、720 小时。每分钟重读，超过 75 分钟没有完整结果时提示。
- 轮次来源区分本地首测和云端。浏览器不持有任何 UAT 凭证。不要将原始响应、用户内容、凭证、实例地址或资源标识写进公开报告。

### 验证和部署

在此目录执行。首次初始化独立数据库后，两个 Wrangler 配置须指向同一库。部署前通过 Worker secrets 设置 UAT_URL（实例根路径，带尾斜线）、UAT_LOGIN（账号和密码以冒号分隔）、MEM_KEY、TOOLS_KEY、TEMPLATE。凭证仅放在受保护的外部文件或密钥管理器中。更新 Worker 保留已有 secrets。

```sh
node check-data.mjs
node --test monitor/test.mjs monitor/ui.test.mjs
wrangler d1 execute HEALTH --remote --file monitor/schema.sql
wrangler deploy -c monitor/wrangler.toml
./deploy.sh preview
./deploy.sh
```

检查 `/api/history?hours=24` 返回的最新云端记录及完成时间。停用时清空 Worker 配置的 crons 后重新部署，历史查询仍然可用。静态 HTTP 服务仅适合预览历史快照，巡检接口需用 Wrangler Pages 环境。

## 访问控制

Pages 的生产、预览环境都要单独设置加密变量 `DASH_AUTH`，JSON 包含 `login`（账号与密码以冒号分隔）及 `key`（随机 32 字节的十六进制字符串）。登录前仅提供登录表单，所有静态资源和历史接口均经 Pages 中间件鉴权。缺少密钥时关闭访问。会话最长 12 小时，仅在当前主机有效。变更密码时同时轮换签名密钥并重新部署，清理仍可访问的旧版本。运行 `node --test monitor/auth.test.mjs` 校验会话和资源访问。
