# gpt.2aran.com · 跳转壳

落地页已迁到主站 `https://2aran.com/gpt`（`app/(site)/gpt/page.jsx`，数据在 `lib/page-data/gptRecharge.js`）。本目录只保留 Cloudflare Pages 项目 `gpt-2aran` 的跳转：

- `gpt.2aran.com/go` → 301 `https://2aran.com/gpt/go`（主站再 302 到推荐链接，推荐码在 `next.config.js` 的 `/gpt/go` 规则里改）。
- 其余路径 → 301 `https://2aran.com/gpt`。
- `index.html` 只是 `_redirects` 失效时的兜底跳转。

```sh
./standalone/gpt-recharge/deploy.sh
```

本机代理会掐断 wrangler 连接时，前缀 `HTTP_PROXY= HTTPS_PROXY=` 再运行。
