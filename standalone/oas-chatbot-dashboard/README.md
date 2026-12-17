# OAS × Chatbot 对接看板

独立静态站，部署到 Cloudflare Pages 项目 `oas-chatbot-dashboard`，初期使用 `*.pages.dev` 域名。

## 目录

- `public/data.js`：看板结构化数据，所有页面内容从该文件渲染。
- `public/app.js`：交互、筛选、章节展开与 ECharts 图表。
- `public/styles.css`：独立站样式，支持深色模式和移动端。
- `public/index.html`：页面骨架。
- `public/_headers`、`public/robots.txt`：禁止搜索引擎收录。
- `public/vendor/echarts.min.js`：复用主仓 `echarts` 依赖的浏览器构建。

## 更新数据

看板内容全部来自 `public/data.js` 的 `window.OAS_DASHBOARD_DATA`。更新时同步：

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
