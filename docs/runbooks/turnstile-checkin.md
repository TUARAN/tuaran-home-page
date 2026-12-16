# Turnstile · 签到与邮箱 Auth

代码见 `lib/auth/turnstile.js`、`lib/auth/authCaptchaGate.js`、`app/(site)/components/TurnstileChallenge.jsx`。

## 邮箱注册 / 登录（静默可选）

- `/register`、`/login`：`TurnstileChallenge` 传 `silent`；不向访客展示加载失败或「可选人机」文案。
- 脚本或 `challenges.cloudflare.com` 不可达时：页面不报错，注册/登录按钮照常；Edge 限流 +（可选）无 token 降级 Supabase，见 `docs/specs/supabase-email-auth.md`。
- 站长自查：Cloudflare Turnstile 域名含生产域；Supabase Attack Protection 关强制 CAPTCHA；国内无法加载 widget 属预期，勿在公开页加红字提示。

## 签到页

`/checkin` 平常打开就签到，不展示人机验证。Turnstile 只在访问已经像在刷的时候才出现：同一 IP 在 5 分钟窗口内已有 3 次签到尝试，或同一账号在 24 小时计数窗口内已有 2 次尝试。这时接口返回 `TURNSTILE_REQUIRED`，验证框放在燃币余额下方、签到日历上方；通过后才发币。加载失败仍向用户提示（勿传 `silent`）。

硬限制不变：同一账号每天 5 次、同一 IP 每 5 分钟 20 次，超过返回 429。返回验证要求时不增加上述计数。未配置 sitekey 与 secret 时跳过验证。登录和注册不走这套阈值。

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