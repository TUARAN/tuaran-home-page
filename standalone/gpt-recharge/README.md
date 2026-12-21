# gpt.2aran.com · ChatGPT 充值导流落地页

独立部署到 Cloudflare Pages 项目 `gpt-2aran`，不进主站构建。`public/` 是发布目录。

- `index.html`：落地页，含 title/description、WebPage 与 FAQPage 结构化数据。页面不自动跳转，按钮统一指向 `/go`。
- `_redirects`：`/go` 302 到推荐链接 `https://xiaoyaoshijie.com/r/E14D31`。换推荐码只改这一行。
- `_headers`、`robots.txt`：`/go` 不被收录。
- 页面上的价格按对方 `/api/catalog` 核对，改价后同步改 `index.html` 和 `sitemap.xml` 的日期。

## 发布

```sh
./standalone/gpt-recharge/deploy.sh
```

首次发布会创建 Pages 项目。之后在 Cloudflare 控制台 → Pages → `gpt-2aran` → Custom domains 绑定 `gpt.2aran.com`（2aran.com 在同一账号下时会自动建 CNAME）。

绑定后在 Google Search Console、Bing 站长平台、百度站长平台提交 `https://gpt.2aran.com/sitemap.xml`。

本机代理会掐断 wrangler 连接时，前缀 `HTTP_PROXY= HTTPS_PROXY=` 再运行。
