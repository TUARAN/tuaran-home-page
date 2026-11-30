# Turnstile · 签到页

签到页 `/checkin` 在首次发币前走 Cloudflare Turnstile。代码见 `lib/auth/turnstile.js`、`app/(site)/components/TurnstileChallenge.jsx`。

## Widget

- 名称：`2aran-checkin`
- 域名：`2aran.com`、`www.2aran.com`、`localhost`、`127.0.0.1`
- 模式：managed
- 创建（需 Wrangler ≥ 4.109 且 OAuth 含 `challenge-widgets.write`）：

```bash
npx wrangler@4.169.1 login
npx wrangler@4.169.1 turnstile widget list --json
npx wrangler@4.169.1 turnstile widget create "2aran-checkin" \
  --domain 2aran.com --domain www.2aran.com \
  --domain localhost --domain 127.0.0.1 \
  --mode managed --json
```

## Pages 环境变量（`tuaran` 公开站）

| 变量 | 说明 |
|------|------|
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | 前台 sitekey |
| `TURNSTILE_SECRET_KEY` | 服务端 siteverify |
| `TURNSTILE_HOSTNAMES` | 可选，默认可覆盖 2aran 与本地 |

```bash
printf '%s' '<secret>' | npx wrangler@4.169.1 pages secret put TURNSTILE_SECRET_KEY --project-name tuaran
printf '%s' '<sitekey>' | npx wrangler@4.169.1 pages secret put NEXT_PUBLIC_TURNSTILE_SITE_KEY --project-name tuaran
```

`NEXT_PUBLIC_*` 变更后需重新构建公开站。密钥勿提交仓库；本机用 `.env.local`（已 gitignore）。

## 轮换密钥

```bash
npx wrangler@4.169.1 turnstile widget rotate_secret <sitekey> --json
```

同步更新 Pages secret 与本地 `.env.local`。